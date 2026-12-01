# US25 — Complete Photo Management Feature

This is a focused source overlay for the existing SmartAlbum project. It is not a second application and does not include the whole `main` repository.

## Included US25 functionality

- Any signed-in standard user or admin can view the shared photo library, including photos uploaded by other accounts.
- Any signed-in user can upload one or multiple photos to an album they can access (existing `PhotoUpload` and upload API are retained from the base project).
- Add any existing photo from the shared library to one of the signed-in user's albums without removing its existing album memberships.
- Edit the title and caption/details of any photo in the shared library, regardless of which account originally uploaded it. Changes are synchronized across every album membership that points to the same stored image file.
- Remove any photo from an album owned by the signed-in user without deleting it from the shared library.
- Permanently delete any photo from the shared library, regardless of uploader. All album membership records for that stored file are removed and its file bytes are deleted.
- Every photo API operation requires a valid signed-in session. The server does not trust an owner ID supplied by the browser; photo-level authorization is intentionally shared across all authenticated accounts.
- Album administration remains separate: creating, renaming, and deleting albums remains governed by the existing admin/album-owner rules. Regular users do not gain permission to administer another user's albums.

## Important permission behavior

This version implements the requested shared-library policy: **all authenticated users can modify all photos**. This is not an owner-only permission model. A regular user can edit or permanently delete a photo originally uploaded by another user. Permanent deletion affects the shared photo everywhere it appears, so this is a broad destructive permission by design.

Albums themselves are still owner-scoped for browsing and administration. Users can manage any photo from the shared `All Photos` library and can add shared-library photos to their own albums. They can remove a photo from an album they own, but they cannot administer another user's album.

## Apply to the main project

Copy the contents of `US25/` into the repository root, preserving paths and allowing the listed files to be replaced. The feature uses the existing project files `PhotoUpload.tsx`, `photo-store.ts`, login/session code, and upload route; those are intentionally not duplicated here because US25 does not need to replace them.

The overlay includes an updated `photos.ts` because the shared photo-library query and album-removal helper must no longer filter by the uploader's ID. It also includes updated integration tests that reflect the shared-library authorization policy.

## Run tests

From `server/`:

```bash
npm test
```

The included tests verify that a standard signed-in user can list, view, edit, add to an album, remove from their album, and permanently delete photos originally uploaded by another account. They also verify that edits propagate to all album memberships for the same stored file, deletion removes every membership, and unauthenticated requests remain rejected.

From `frontend/` (after dependencies are installed):

```bash
npm run build
```

## Scope note: sharing

The official US25 row in `[STSWENG] Mastersheet(2).pdf` defines add-to-album, upload, delete, and edit. It does not specify a separate share-to-recipient workflow. The shared-library policy here means all signed-in accounts can access and modify the same photo library; it is not a private invite/link-sharing system.

## Delete behavior

`Remove from album` clears only the selected album membership and keeps the photo in the shared library. `Delete permanently` removes every membership record for the stored file and deletes the uploaded file bytes. Any signed-in user can perform either operation on photos in the shared library, subject to the album-owner rule for removing a membership from an album.

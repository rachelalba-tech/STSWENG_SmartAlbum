# STSWENG SMART ALBUM 

## Project Setup Guide

## Prerequisites

Before running the project, install the following:

- [Node.js (LTS)](https://nodejs.org/en/download)
- [Git](https://git-scm.com/downloads)
- [Visual Studio Code](https://code.visualstudio.com/) (recommended)

Verify that Node.js, npm, and Git are installed:

```bash
node -v
npm -v
git --version
```

## 1. Clone the Repository

Clone the repository from GitHub:

```bash
git clone https://github.com/rachell-code/STSWENG_SmartAlbum.git 
```

Navigate to the project directory:

```bash
cd STSWENG_SmartAlbum
```

## 2. Install Frontend Dependencies

Navigate to the frontend directory:

```bash
cd frontend
```

Install the dependencies:

```bash
npm install
```

## 3. Run the Frontend 

In the frontend terminal, run:

```bash
npm run dev
```

The frontend should start at:

http://localhost:5173/

## 4. Run the album API

The album list needs the API. In a second terminal, from the project root:

```bash
cd server
npm start
```

The API listens at http://localhost:3000. `npm run dev` proxies `/api` to it.

Sign in with demo administrator `test` / `tester123`. Users are loaded from
`server/data/users.json`; passwords are scrypt hashes, not plaintext. Sessions are HTTP-only
cookies, expire after 8 hours, and are revoked by logout or an API restart. Only administrators
create and label albums. All album/photo/collage access is scoped to the authenticated account.

Anyone can sign up for a regular account. Email addresses are used for sign-in, not verified.
The seed account is for demonstrations only: change its credentials before public deployment.
There is no user-management UI. Provision administrators manually with a unique `id`,
`username`, `role` (`admin` or `user`), a random 16-byte hexadecimal `salt`, and a 64-byte
hexadecimal `passwordHash` produced by Node's `scrypt(password, salt, 64)` defaults.
Existing plaintext user files must be migrated before starting this version; invalid files fail closed.

Local dev/preview use the loopback API proxy. For separate HTTPS hosts, build with `VITE_API_URL`
pointing to the API and allow third-party cookies; HTTPS is required for cross-site sessions.
The API allows the production and staging frontend origins and loopback HTTP origins. Prefer a same-origin
reverse proxy if the browser blocks third-party cookies. Forward `X-Forwarded-Proto: https` only
from a trusted proxy. Sessions and rate limits are process-local; use one API instance until a
shared session store is added. Album stores remain JSON files, not crash-atomic multi-file transactions.

On `main` pushes, CI triggers the Render staging deploy hooks after all tests pass. Before
approving the `production` job, check that both staging services are healthy at the tested
commit and that it is still the latest commit on `main`. A successful hook only submits the
deployment. Disable Render auto-deploy for these services so it cannot bypass CI or production
approval. Set `SMARTALBUM_DATA_DIR` to the backend's persistent disk mount. Migrate existing
albums, users, photos, collages, and uploads to that directory before switching. On an empty disk
the server copies the bundled album and user seeds once; it never overwrites existing stores.

## Photo management and sharing

Both regular users and administrators can manage their own photos. Administrators create and
label albums and use **Manage album access** on an owned album to grant or revoke access for
an existing username or email. Invited accounts see the album and its photos and can contribute
their own. An album link alone does not grant access. Revocation does not recall files already
downloaded; contributions remain in the album until someone detaches them.
Sign-up email addresses are not verified. Confirm the account with the recipient before granting
access to private photos.

| Action | Authenticated API | Effect |
|---|---|---|
| Upload | `POST /api/photos` or `POST /api/albums/:albumId/photos` | Save new image bytes to the library or directly to an owned album. |
| Add existing photos | `PATCH /api/albums/:albumId/photos` | Add owned library photos without moving them out of other albums. |
| Remove from album | `DELETE /api/albums/:albumId/photos/:photoId` | The album owner or the uploader (while they have access) can detach the membership. The uploader keeps the image. |
| Edit title or caption | `PATCH /api/photos/:photoId` | Update details in the library and all owned copies of the photo. |
| Permanently delete | `DELETE /api/photos/:photoId` | Remove the photo from the library and all owned albums; keep bytes only if another record still references them. |

## 5. Run checks

Use Node 22. In `frontend/`, run `npm test`, `npm run lint` and `npm run build`.
In `server/`, run `npm test`.

For the browser gate, install Python 3.12+ and Chrome, then run from the project root:

```bash
npm ci --prefix frontend
python -m pip install -r tests/requirements.txt
node --experimental-strip-types tests/run-browser.mjs
```

The harness starts its own disposable API and built frontend on loopback ports. It forces the
local API even if `.env` names a deployed server; no development server or seeded data is used.
It runs the headless Chrome suite and checks persisted image bytes. Temporary stores are removed
on exit. Selenium Manager downloads a matching driver when needed (network access required).

For a virtual environment, pass its Python executable as the first argument to the Node command,
or set `ROBOT_PYTHON`. `ROBOT_BROWSER=chrome` runs headed Chrome instead of headless Chrome.
Reports, screenshots and `api.log` are written to ignored `tests/results/`; CI uploads these
as `robot-browser-results` for seven days. Browser tests are destructive only to their temporary
data: do not point the suites at a deployed app or your regular development data.

Coverage includes album creation/details, JPG/PNG/GIF/WebP uploads, mixed-validity selection,
size rejection, queue removal, refresh persistence, saved order, copied-photo collages,
grid/single membership removal, album deletion preserving library files, and session/logout.
The checked-in fixtures and ZIP are retained; the WebP file is named `sample.WEBP`.

# STSWENG_PhotoAlbumManager

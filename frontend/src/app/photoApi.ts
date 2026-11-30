import { apiFetch, API_URL } from "./api.ts"

// DELETE /api/photos/:id
// Removes the photo from the library, every album it is in, and its stored file.
export async function deletePhoto(photoId: string): Promise<void> {
  const res = await apiFetch(`${API_URL}/api/photos/${encodeURIComponent(photoId)}`, { method: "DELETE" })
  if (res.status === 404) return // already gone, so deleting again changes nothing
  if (res.status === 405) throw new Error("This server doesn't support deleting photos yet")
  if (!res.ok) throw new Error(`Could not delete photo (${res.status})`)
}
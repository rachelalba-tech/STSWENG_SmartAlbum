import { applyGrading, isNeutral } from "./colorGrading.ts"
import type { ColorGrading } from "./colorGrading.ts"
import type { Crop } from "./CropEditor.tsx"

export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "")

export type User = { id: string; username: string; role: "admin" | "user"; name?: string }

export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, credentials: "include" })
  if (res.status === 401) window.dispatchEvent(new Event("session-expired"))
  return res
}

function parseUser(value: unknown): User | null {
  if (typeof value !== "object" || value === null) return null
  const user = value as Record<string, unknown>
  return typeof user.id === "string" && user.id !== "" && typeof user.username === "string" &&
    (user.role === "admin" || user.role === "user") ? { id: user.id, username: user.username, role: user.role, ...(typeof user.name === "string" && user.name !== "" ? { name: user.name } : {}) } : null
}

export async function login(username: string, password: string): Promise<User> {
  const res = await apiFetch(`${API_URL}/api/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }),
  })
  if (res.status === 401) throw new Error("Incorrect username or password")
  if (res.status === 429) throw new Error("Too many sign-in attempts. Wait one minute and try again.")
  if (!res.ok) throw new Error("Could not sign in")
  const user = parseUser(await res.json())
  if (!user) throw new Error("Could not sign in: unexpected response")
  return user
}

export async function signUp(name: string, email: string, password: string, role: "admin" | "user" = "user"): Promise<void> {
  const res = await apiFetch(`${API_URL}/api/signup`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, email, password, role }),
  })
  if (res.status === 409) throw new Error("An account with this email already exists. Sign in instead.")
  if (res.status === 429) throw new Error("Too many attempts. Wait one minute and try again.")
  if (res.status === 400) {
    let message = "Check your details and try again."
    try {
      const body: unknown = await res.json()
      const error = typeof body === "object" && body !== null ? (body as { error?: unknown }).error : undefined
      if (typeof error === "string" && error) message = error.charAt(0).toUpperCase() + error.slice(1) + "."
    } catch {
      // Keep the generic message when the server sends no JSON body.
    }
    throw new Error(message)
  }
  if (!res.ok) throw new Error("Could not create your account. Try again.")
}

export async function fetchSession(): Promise<User | null> {
  const res = await apiFetch(`${API_URL}/api/session`)
  if (res.status === 401) return null
  if (!res.ok) throw new Error("Could not check session")
  const user = parseUser(await res.json())
  if (!user) throw new Error("Could not check session")
  return user
}

export async function logout(): Promise<void> {
  const res = await apiFetch(`${API_URL}/api/logout`, { method: "POST" })
  if (!res.ok) throw new Error("Could not log out. Try again.")
}

export function resolvePhotoUrl(src: string): string {
  return src.startsWith("/api/uploads/") ? `${API_URL}${src}` : src
}

export type Album = {
  id: string
  title: string
  ownerId: string
  description?: string
  grading?: ColorGrading
}

export type Photo = {
  id: string
  src: string
  thumbnail: string
  title: string
  description: string
  date: string
  albumId: string
  albumIds?: string[]
  tags: string[]
  editable?: false
}

export type DuplicateGroup = { keeper: Photo; duplicates: Photo[] }

//console.log("API URL:", import.meta.env.VITE_API_URL);

function isAlbum(value: unknown): value is Album {
  if (typeof value !== "object" || value === null) return false
  const album = value as Record<string, unknown>
  return (
    typeof album.id === "string" &&
    album.id !== "" &&
    typeof album.title === "string" &&
    typeof album.ownerId === "string" &&
    (album.description === undefined || typeof album.description === "string")
  )
}

// Required: id, src and albumId
function parsePhoto(value: unknown): Photo | null {
  if (typeof value !== "object" || value === null) return null
  const p = value as Record<string, unknown>
  if (typeof p.id !== "string" || p.id === "") return null
  if (typeof p.src !== "string" || typeof p.albumId !== "string") return null
  const src = resolvePhotoUrl(p.src)
  return {
    id: p.id,
    src,
    thumbnail: typeof p.thumbnail === "string" ? resolvePhotoUrl(p.thumbnail) : src,
    title: typeof p.title === "string" ? p.title : "",
    description: typeof p.description === "string" ? p.description : "",
    date: typeof p.date === "string" ? p.date : "",
    albumId: p.albumId,
    ...(Array.isArray(p.albumIds) ? { albumIds: p.albumIds.filter((id): id is string => typeof id === "string" && id !== "") } : {}),
    tags: Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === "string") : [],
    ...(p.editable === false ? { editable: false } : {}),
  }
}

export async function fetchAlbums(): Promise<Album[]> {
  const res = await apiFetch(`${API_URL}/api/albums`)
  if (!res.ok) throw new Error("Could not load albums")
  const body: unknown = await res.json()
  if (!Array.isArray(body) || !body.every(isAlbum)) throw new Error("Could not load albums")
  return body
}

export async function fetchAlbum(id: string): Promise<Album> {
  const res = await apiFetch(`${API_URL}/api/albums/${encodeURIComponent(id)}`)
  if (res.status === 404) throw new Error("Album not found")
  if (!res.ok) throw new Error("Could not open album")
  const body: unknown = await res.json()
  if (!isAlbum(body)) throw new Error("Could not open album")
  return body
}

export async function albumMembers(albumId: string, method: "GET" | "POST" | "DELETE", username?: string): Promise<string[]> {
  const res = await apiFetch(`${API_URL}/api/albums/${encodeURIComponent(albumId)}/members`, {
    method, ...(username ? { headers: { "content-type": "application/json" }, body: JSON.stringify({ username }) } : {}),
  })
  if (res.status === 404 && method === "POST") throw new Error("Album or account not found")
  if (res.status === 409) throw new Error("This album already has 100 contributors")
  if (!res.ok) throw new Error("Could not update album access")
  const members: unknown = await res.json()
  if (!Array.isArray(members) || !members.every((item) => typeof item === "string")) throw new Error("Could not read album access")
  return members
}

// GET /api/photos            -> every photo of the user
// GET /api/photos?albumId=ID -> photos of one album
export async function fetchPhotos(albumId?: string): Promise<Photo[]> {
  const query = albumId ? `?albumId=${encodeURIComponent(albumId)}` : ""
  const res = await apiFetch(`${API_URL}/api/photos${query}`)
  if (!res.ok) throw new Error("Could not load photos")
  const body: unknown = await res.json()
  if (!Array.isArray(body)) throw new Error("Could not load photos")
  const photos = body.map(parsePhoto)
  if (photos.some((p) => p === null)) throw new Error("Could not load photos")
  return photos as Photo[]
}

function parseDuplicateGroup(value: unknown): DuplicateGroup | null {
  if (typeof value !== "object" || value === null) return null
  const group = value as Record<string, unknown>
  const keeper = parsePhoto(group.keeper)
  if (!keeper || !Array.isArray(group.duplicates) || group.duplicates.length === 0) return null
  const duplicates = group.duplicates.map(parsePhoto)
  if (duplicates.some((photo) => photo === null)) return null
  return { keeper, duplicates: duplicates as Photo[] }
}

async function duplicateError(res: Response): Promise<Error> {
  let message = "Could not update duplicates"
  try {
    const body: unknown = await res.json()
    if (typeof body === "object" && body !== null && typeof (body as { error?: unknown }).error === "string") {
      message = (body as { error: string }).error
    }
  } catch {
    // Some server errors have no JSON body.
  }
  return new Error(message)
}

export async function fetchDuplicateGroups(albumId?: string): Promise<DuplicateGroup[]> {
  const query = albumId ? `?albumId=${encodeURIComponent(albumId)}` : ""
  const res = await apiFetch(`${API_URL}/api/photos/duplicates${query}`)
  if (!res.ok) throw await duplicateError(res)
  const body: unknown = await res.json()
  if (!Array.isArray(body)) throw new Error("Unexpected duplicate response")
  const groups = body.map(parseDuplicateGroup)
  if (groups.some((group) => group === null)) throw new Error("Unexpected duplicate response")
  return groups as DuplicateGroup[]
}

export async function removeDuplicatePhoto(photoId: string, albumId?: string): Promise<void> {
  const query = albumId ? `?albumId=${encodeURIComponent(albumId)}` : ""
  const res = await apiFetch(`${API_URL}/api/photos/duplicates/${encodeURIComponent(photoId)}${query}`, { method: "DELETE" })
  if (!res.ok) throw await duplicateError(res)
}

export async function removeDuplicatePhotos(albumId: string | undefined, photoIds: string[]): Promise<void> {
  const res = await apiFetch(`${API_URL}/api/photos/duplicates/delete`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...(albumId ? { albumId } : {}), photoIds }),
  })
  if (!res.ok) throw await duplicateError(res)
}

// POST /api/photos (library only) or POST /api/albums/:id/photos
// Errors for image type, photo size, and failed upload 
export async function uploadPhoto(albumId: string, file: File): Promise<Photo> {
  const endpoint = albumId
    ? `${API_URL}/api/albums/${encodeURIComponent(albumId)}/photos`
    : `${API_URL}/api/photos`
  const res = await apiFetch(endpoint, {
    method: "POST",
    headers: { "content-type": file.type, "x-file-name": encodeURIComponent(file.name) },
    body: file,
  })
  if (res.status === 415) throw new Error("This image type is not supported")
  if (res.status === 413) throw new Error("This photo is too large")
  if (!res.ok) throw new Error(`Upload failed (${res.status})`)
  const created = parsePhoto(await res.json())
  if (!created) throw new Error("Upload failed: unexpected server response")
  return created
}

// DELETE /api/albums/:albumId/photos/:photoId
// The file stays in the library. Only the album link is cleared.
export async function removePhotoFromAlbum(albumId: string, photoId: string): Promise<void> {
  const res = await apiFetch(
    `${API_URL}/api/albums/${encodeURIComponent(albumId)}/photos/${encodeURIComponent(photoId)}`,
    { method: "DELETE" },
  )
  if (res.status === 404) throw new Error("That photo is not in this album")
  if (!res.ok) throw new Error("Could not remove photo")
}

export async function savePhotoDetails(photoId: string, title: string, description: string): Promise<Photo> {
  const response = await apiFetch(`${API_URL}/api/photos/${encodeURIComponent(photoId)}`, {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, description }),
  })
  if (response.status === 404) throw new Error("Photo not found")
  if (!response.ok) throw new Error("Could not save photo details")
  const saved = parsePhoto(await response.json())
  if (!saved) throw new Error("Could not read the saved photo details")
  return saved
}

export async function createAlbum(title: string, description = ""): Promise<Album> {
  return writeAlbum("", "POST", title, description)
}

export async function updateAlbum(id: string, title: string, description: string): Promise<Album> {
  return writeAlbum(`/${encodeURIComponent(id)}`, "PATCH", title, description)
}

export async function saveAlbumGrade(id: string, grading: ColorGrading): Promise<Album> {
  const res = await apiFetch(`${API_URL}/api/albums/${encodeURIComponent(id)}/grade`, {
    method: "PATCH", headers: { "content-type": "application/json" },
    body: JSON.stringify(isNeutral(grading) ? null : grading),
  })
  if (!res.ok) throw new Error("Could not save album color grading")
  const album: unknown = await res.json()
  if (!isAlbum(album)) throw new Error("Could not read saved album color grading")
  return album
}

async function writeAlbum(path: string, method: string, title: string, description: string): Promise<Album> {
  const res = await apiFetch(`${API_URL}/api/albums${path}`, {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify({ title, description }),
  })
  if (!res.ok) throw new Error(`Could not save album (${res.status})`)
  const album: unknown = await res.json()
  if (!isAlbum(album)) throw new Error("Could not save album: unexpected response")
  return album
}

export async function deleteAlbum(id: string): Promise<void> {
  const res = await apiFetch(`${API_URL}/api/albums/${encodeURIComponent(id)}`, { method: "DELETE" })
  if (!res.ok) throw new Error(`Could not delete album (${res.status})`)
}

export async function addPhotosToAlbum(id: string, photoIds: string[]): Promise<Photo[]> {
  return writePhotos(id, "", photoIds)
}

export async function reorderAlbumPhotos(id: string, photoIds: string[]): Promise<Photo[]> {
  return writePhotos(id, "/order", photoIds)
}

async function writePhotos(id: string, path: string, photoIds: string[]): Promise<Photo[]> {
  const res = await apiFetch(`${API_URL}/api/albums/${encodeURIComponent(id)}/photos${path}`, {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ photoIds }),
  })
  if (!res.ok) throw new Error(`Could not save album photos (${res.status})`)
  const body: unknown = await res.json()
  if (!Array.isArray(body)) throw new Error("Unexpected photo response")
  const photos = body.map(parsePhoto)
  if (photos.some((p) => !p)) throw new Error("Unexpected photo response")
  return photos as Photo[]
}

async function canSaveRotation(source: Blob): Promise<boolean> {
  if (source.type === "image/jpeg") {
    const signature = new Uint8Array(await source.slice(0, 2).arrayBuffer())
    return signature[0] === 0xff && signature[1] === 0xd8
  }
  if (source.type === "image/webp") {
    const header = new DataView(await source.slice(0, 21).arrayBuffer())
    // VP8X stores the animation flag in the first payload byte.
    return header.byteLength >= 21 && header.getUint32(0) === 0x52494646 && header.getUint32(8) === 0x57454250
      && (header.getUint32(12) !== 0x56503858 || (header.getUint8(20) & 2) === 0)
  }
  if (source.type !== "image/png") return false
  const png = new DataView(await source.arrayBuffer())
  if (png.byteLength < 8 || png.getUint32(0) !== 0x89504e47 || png.getUint32(4) !== 0x0d0a1a0a) return false
  // Animated PNG declares acTL before the first IDAT chunk.
  for (let offset = 8; offset + 12 <= png.byteLength;) {
    const type = png.getUint32(offset + 4)
    if (type === 0x6163544c) return false
    if (type === 0x49444154) return true
    offset += png.getUint32(offset) + 12
  }
  return false
}

type DecodedImage = {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

function decodeImageBlob(source: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(source).then((bitmap) => ({
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    }))
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(source)
    const img = new Image()
    img.onload = () => resolve({
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    })
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Could not decode the photo"))
    }
    img.src = url
  })
}

export async function rotateImageBlob(source: Blob, degrees: number): Promise<Blob> {
  const turns = (((Math.round(degrees / 90)) % 4) + 4) % 4
  if (turns === 0) return source
  if (!await canSaveRotation(source)) throw new Error("Only static JPEG, PNG, and WebP photos can be saved after rotating.")
  const decoded = await decodeImageBlob(source)
  try {
    const sideways = turns % 2 === 1
    const canvas = document.createElement("canvas")
    canvas.width = sideways ? decoded.height : decoded.width
    canvas.height = sideways ? decoded.width : decoded.height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Could not rotate the photo")
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((turns * Math.PI) / 2)
    ctx.drawImage(decoded.source, -decoded.width / 2, -decoded.height / 2)
    const preferredType = source.type
    const encode = (mime: string, quality?: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality))
    let blob = await encode(preferredType, preferredType === "image/png" ? undefined : 0.92)
    if (!blob && preferredType !== "image/png") blob = await encode("image/png")
    if (!blob) throw new Error("Could not rotate the photo")
    return blob
  } finally {
    decoded.close()
  }
}

export async function saveRotatedPhoto(photo: Photo, degrees: number): Promise<Photo> {
  return saveEditedPhoto(photo, (source) => rotateImageBlob(source, degrees), "rotated")
}

async function saveEditedPhoto(photo: Photo, transform: (source: Blob) => Promise<Blob>, action: string): Promise<Photo> {
  const original = await apiFetch(photo.src)
  if (original.status === 404) throw new Error("The photo changed. Reload before editing again.")
  if (!original.ok) throw new Error("Could not load the photo to edit it")
  const edited = await transform(await original.blob())
  const res = await apiFetch(`${API_URL}/api/photos/${encodeURIComponent(photo.id)}/image`, {
    method: "PUT",
    headers: {
      "content-type": edited.type || "image/png",
      "x-original-image": new URL(photo.src, window.location.href).pathname,
    },
    body: edited,
  })
  if (res.status === 413) throw new Error(`The ${action} photo is too large to save (10 MB limit)`)
  if (res.status === 409) throw new Error("The photo changed. Reload before editing again.")
  if (!res.ok) throw new Error(`Could not save the ${action} photo (${res.status})`)
  const saved = parsePhoto(await res.json())
  if (!saved) throw new Error(`Could not save the ${action} photo: unexpected response`)
  return saved
}

export async function gradeImageBlob(source: Blob, grading: ColorGrading): Promise<Blob> {
  if (isNeutral(grading)) return source
  if (!await canSaveRotation(source)) throw new Error("Only static JPEG, PNG, and WebP photos can be saved after color grading.")
  const decoded = await decodeImageBlob(source)
  try {
    const canvas = document.createElement("canvas")
    canvas.width = decoded.width
    canvas.height = decoded.height
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) throw new Error("Could not color grade the photo")
    ctx.drawImage(decoded.source, 0, 0)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    applyGrading(pixels.data, grading)
    ctx.putImageData(pixels, 0, 0)
    const preferredType = source.type
    const encode = (mime: string, quality?: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality))
    let blob = await encode(preferredType, preferredType === "image/png" ? undefined : 0.92)
    if (!blob && preferredType !== "image/png") blob = await encode("image/png")
    if (!blob) throw new Error("Could not color grade the photo")
    return blob
  } finally {
    decoded.close()
  }
}

// Same replace-image endpoint as rotation: the server swaps the file for every album copy and returns the photo.
export async function saveGradedPhoto(photo: Photo, grading: ColorGrading): Promise<Photo> {
  return saveEditedPhoto(photo, (source) => gradeImageBlob(source, grading), "color-graded")
}

export async function cropImageBlob(source: Blob, { left, right, top, bottom }: Crop): Promise<Blob> {
  if (![left, right, top, bottom].every((value) => Number.isFinite(value) && value >= 0) ||
      left + right >= 100 || top + bottom >= 100) throw new Error("Select a non-empty crop")
  if (!await canSaveRotation(source)) throw new Error("Only static JPEG, PNG, and WebP photos can be cropped.")
  const decoded = await decodeImageBlob(source)
  try {
    const x = Math.floor(decoded.width * left / 100)
    const y = Math.floor(decoded.height * top / 100)
    const canvas = document.createElement("canvas")
    canvas.width = Math.ceil(decoded.width * (100 - right) / 100) - x
    canvas.height = Math.ceil(decoded.height * (100 - bottom) / 100) - y
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Could not crop the photo")
    ctx.drawImage(decoded.source, x, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, source.type, 0.92))
    if (!blob) throw new Error("Could not crop the photo")
    return blob
  } finally {
    decoded.close()
  }
}

export async function saveCroppedPhoto(photo: Photo, crop: Crop): Promise<Photo> {
  return saveEditedPhoto(photo, (source) => cropImageBlob(source, crop), "cropped")
}

import type { Album } from "./albums.ts"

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
  position?: number
}

// What is kept on the server: the public photo plus who owns it and which file holds the bytes.
export type StoredPhoto = Photo & { ownerId: string; file: string; contribution?: true }

// Only real raster formats. SVG is deliberately excluded because it can carry scripts.
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
}

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024

export function listPhotosForUser(photos: StoredPhoto[], ownerId: string): Photo[] {
  const albumsByFile = new Map<string, string[]>()
  for (const p of photos) {
    if (p.ownerId !== ownerId || !p.albumId) continue
    const list = albumsByFile.get(p.file) ?? []
    if (!list.includes(p.albumId)) list.push(p.albumId)
    albumsByFile.set(p.file, list)
  }
  const files = new Set<string>()
  return photos
    .filter((p) => {
      if (p.ownerId !== ownerId || files.has(p.file)) return false
      files.add(p.file)
      return true
    })
    .map((p) => ({ ...toPublic(p), albumIds: albumsByFile.get(p.file) ?? [] }))
}

export function isAlbumPhoto(photo: StoredPhoto, album: Album): boolean {
  return photo.albumId === album.id && (photo.ownerId === album.ownerId || photo.contribution === true)
}

export function listAlbumPhotos(photos: StoredPhoto[], album: Album, viewerId: string) {
  return photos.filter((p) => isAlbumPhoto(p, album))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((p) => ({ ...toPublic(p), ...(p.ownerId === viewerId ? {} : { editable: false }) }))
}

export function toPublic({ ownerId: _ownerId, file: _file, contribution: _contribution, ...photo }: StoredPhoto): Photo {
  return photo
}

export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, "").trim()
  return (base || "Photo").slice(0, 200)
}

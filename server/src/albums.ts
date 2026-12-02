export type Album = {
  id: string
  title: string
  ownerId: string
  description?: string
  memberIds?: string[]
  grading?: AlbumGrading
}

export type AlbumGrading = Record<"brightness" | "contrast" | "saturation" | "temperature" | "tint", number>
export function isAlbumGrading(value: unknown): value is AlbumGrading {
  if (typeof value !== "object" || value === null || Array.isArray(value) || Object.keys(value).length !== 5) return false
  const input = value as Record<string, unknown>
  return ["brightness", "contrast", "saturation", "temperature", "tint"].every((key) => {
    const amount = input[key]
    return typeof amount === "number" && Number.isInteger(amount) && Math.abs(amount) <= 100
  })
}

export function parseAlbumInput(value: unknown): { title: string; description: string } | null {
  if (typeof value !== "object" || value === null) return null
  const input = value as Record<string, unknown>
  if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 200 ||
    (input.description !== undefined && (typeof input.description !== "string" || input.description.length > 2000))) return null
  return { title: input.title.trim(), description: (input.description as string | undefined)?.trim() ?? "" }
}

export function listAlbumsForUser(albums: Album[], ownerId: string): Album[] {
  return albums.filter((album) => album.ownerId === ownerId)
}

export function openAlbum(albums: Album[], ownerId: string, id: string): Album | undefined {
  return albums.find((album) => album.id === id && album.ownerId === ownerId)
}

export function canAccessAlbum(album: Album, userId: string): boolean {
  return album.ownerId === userId || album.memberIds?.includes(userId) === true
}

export function openSharedAlbum(albums: Album[], userId: string, id: string) {
  return albums.find((album) => album.id === id && canAccessAlbum(album, userId))
}

export function toPublicAlbum({ memberIds: _memberIds, ...album }: Album) {
  return album
}

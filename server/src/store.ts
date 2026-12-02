import { readFileSync, renameSync, writeFileSync } from "node:fs"
import { isAlbumGrading, type Album } from "./albums.ts"

function isAlbum(value: unknown): value is Album {
  if (typeof value !== "object" || value === null) return false
  const album = value as Record<string, unknown>
  return (
    typeof album.id === "string" &&
    album.id !== "" &&
    typeof album.title === "string" &&
    typeof album.ownerId === "string" &&
    (album.description === undefined || typeof album.description === "string") &&
    (album.memberIds === undefined || (Array.isArray(album.memberIds) &&
      album.memberIds.every((id) => typeof id === "string" && id !== "" && id !== album.ownerId) &&
      new Set(album.memberIds).size === album.memberIds.length)) &&
    (album.grading === undefined || isAlbumGrading(album.grading))
  )
}

export function loadAlbums(file: string): Album[] {
  const parsed: unknown = JSON.parse(readFileSync(file, "utf8"))
  if (!Array.isArray(parsed) || !parsed.every(isAlbum)) {
    throw new Error(`Invalid album file: ${file}`)
  }
  return parsed
}

export function saveAlbums(file: string, albums: Album[]): void {
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(albums, null, 2))
  renameSync(tmp, file)
}

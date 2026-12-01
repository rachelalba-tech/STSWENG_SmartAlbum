import assert from "node:assert/strict"
import { scryptSync } from "node:crypto"
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import type { Album } from "../src/albums.ts"
import { createAlbumServer } from "../src/http.ts"
import { savePhotos } from "../src/photo-store.ts"
import type { StoredPhoto } from "../src/photos.ts"

const albums: Album[] = [
  { id: "opening", title: "Opening ceremony", ownerId: "demo-user" },
  { id: "secret", title: "Not yours", ownerId: "other-user" },
]

function photo(id: string, albumId: string, ownerId = "demo-user"): StoredPhoto {
  return {
    id,
    src: `/api/uploads/${id}.jpg`,
    thumbnail: `/api/uploads/${id}.jpg`,
    title: id,
    description: "",
    date: "2026-10-31",
    albumId,
    tags: [],
    ownerId,
    file: `${id}.jpg`,
  }
}

test("removing a photo drops it from the album and leaves it in the library", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "photos-"))
  const uploadsDir = path.join(dir, "uploads")
  mkdirSync(uploadsDir)
  const photosFile = path.join(dir, "photos.json")
  const photos = [photo("keep", "opening"), photo("gone", "opening"), photo("other", "opening", "other-user")]
  for (const item of photos) writeFileSync(path.join(uploadsDir, item.file), "bytes")
  const storage = { photos, uploadsDir, save: (all: StoredPhoto[]) => savePhotos(photosFile, all) }
  const server = createAlbumServer({ albums, ownerId: "demo-user", photoStorage: storage })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (address === null || typeof address === "string") throw new Error("test server did not bind a port")
  const base = `http://127.0.0.1:${address.port}`

  try {
    const removed = await fetch(`${base}/api/albums/opening/photos/gone`, { method: "DELETE" })
    assert.equal(removed.status, 204)

    const inAlbum = await fetch(`${base}/api/photos?albumId=opening`)
    const albumIds = (await inAlbum.json()).map((p: { id: string }) => p.id)
    assert.deepEqual(albumIds, ["keep", "other"])

    const library = await fetch(`${base}/api/photos`)
    const libraryIds = (await library.json()).map((p: { id: string }) => p.id)
    assert.deepEqual(libraryIds, ["keep", "gone", "other"])

    const file = await fetch(`${base}/api/uploads/gone.jpg`)
    assert.equal(file.status, 200)
    assert.equal(existsSync(path.join(uploadsDir, "gone.jpg")), true)
    assert.equal(JSON.parse(readFileSync(photosFile, "utf8"))[1].albumId, "")

    const again = await fetch(`${base}/api/albums/opening/photos/gone`, { method: "DELETE" })
    assert.equal(again.status, 404)
    const removedOther = await fetch(`${base}/api/albums/opening/photos/other`, { method: "DELETE" })
    assert.equal(removedOther.status, 204)
    const missingAlbum = await fetch(`${base}/api/albums/secret/photos/keep`, { method: "DELETE" })
    assert.equal(missingAlbum.status, 404)
    assert.equal(photos.find((p) => p.id === "keep")?.albumId, "opening")
    assert.equal(photos.find((p) => p.id === "other")?.albumId, "")
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    rmSync(dir, { recursive: true, force: true })
  }
})


test("US25: any standard signed-in user can edit and permanently delete photos across the shared library", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "photos-us25-"))
  const uploadsDir = path.join(dir, "uploads"); mkdirSync(uploadsDir)
  const photosFile = path.join(dir, "photos.json")
  const userSalt = "b".repeat(32)
  const users = [{ id: "regular-user", username: "member", role: "user" as const, salt: userSalt, passwordHash: scryptSync("member-pass", userSalt, 64).toString("hex") }]
  const own = photo("own", "member-album", "regular-user")
  const foreign = photo("foreign", "foreign-album", "another-user")
  const foreignMembership = { ...foreign, id: "foreign-copy", albumId: "another-album" }
  const photos = [own, foreign, foreignMembership]
  for (const item of photos) writeFileSync(path.join(uploadsDir, item.file), Buffer.from(item.id))
  const server = createAlbumServer({
    albums: [{ id: "member-album", title: "Member album", ownerId: "regular-user" }, { id: "foreign-album", title: "Another user album", ownerId: "another-user" }, { id: "another-album", title: "Another membership", ownerId: "another-user" }],
    ownerId: "unused-demo-owner", users, photoStorage: { photos, uploadsDir, save: all => savePhotos(photosFile, all) },
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind")
  const base = `http://127.0.0.1:${address.port}`
  try {
    const login = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "member", password: "member-pass" }) })
    assert.equal(login.status, 200)
    const cookie = login.headers.get("set-cookie")!.split(";")[0]
    const headers = { cookie, "content-type": "application/json" }
    const updated = await fetch(`${base}/api/photos/own`, { method: "PATCH", headers, body: JSON.stringify({ title: "Edited by member", description: "My caption" }) })
    assert.equal(updated.status, 200)
    assert.equal((await updated.json() as { title: string }).title, "Edited by member")
    assert.equal(JSON.parse(readFileSync(photosFile, "utf8"))[0].description, "My caption")

    const allPhotos = await fetch(`${base}/api/photos`, { headers })
    assert.deepEqual((await allPhotos.json() as { id: string }[]).map(p => p.id), ["own", "foreign"])

    const foreignUpdated = await fetch(`${base}/api/photos/foreign`, { method: "PATCH", headers, body: JSON.stringify({ title: "Edited by another user", description: "Shared library edit" }) })
    assert.equal(foreignUpdated.status, 200)
    assert.equal((await foreignUpdated.json() as { title: string }).title, "Edited by another user")
    assert.equal(photos.find(p => p.id === "foreign-copy")?.title, "Edited by another user")

    const deleted = await fetch(`${base}/api/photos/foreign`, { method: "DELETE", headers })
    assert.equal(deleted.status, 204)
    assert.equal(existsSync(path.join(uploadsDir, "foreign.jpg")), false)
    assert.deepEqual(JSON.parse(readFileSync(photosFile, "utf8")).map((p: StoredPhoto) => p.id), ["own"])

    const ownDeleted = await fetch(`${base}/api/photos/own`, { method: "DELETE", headers })
    assert.equal(ownDeleted.status, 204)
    assert.equal(existsSync(path.join(uploadsDir, "own.jpg")), false)
    assert.deepEqual(JSON.parse(readFileSync(photosFile, "utf8")), [])
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    rmSync(dir, { recursive: true, force: true })
  }
})

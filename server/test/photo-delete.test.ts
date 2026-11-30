import assert from "node:assert/strict"
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { createAlbumServer } from "../src/http.ts"
import { saveAlbums } from "../src/store.ts"
import { loadPhotos, savePhotos } from "../src/photo-store.ts"
import { loadCollages, saveCollages } from "../src/collage-store.ts"
import type { StoredCollage } from "../src/collages.ts"
import type { Album } from "../src/albums.ts"
import type { StoredPhoto } from "../src/photos.ts"

async function fixture(run: (f: {
  base: string; albums: Album[]; photos: StoredPhoto[]; photosFile: string; uploads: string
  collagesFile: string; failPhotos: (value: boolean) => void
}) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "photo-delete-"))
  const uploads = join(dir, "uploads")
  mkdirSync(uploads)
  const albumsFile = join(dir, "albums.json")
  const photosFile = join(dir, "photos.json")
  const collagesFile = join(dir, "collages.json")
  const albums: Album[] = [{ id: "a", title: "A", ownerId: "demo-user" }, { id: "foreign", title: "Private", ownerId: "other" }]
  const photos: StoredPhoto[] = ["one", "two", "private"].map((id) => ({
    id, src: `/api/uploads/${id}.png`, thumbnail: `/api/uploads/${id}.png`, file: `${id}.png`, title: id,
    description: "", date: "2026-11-30", albumId: id === "two" ? "" : "a", ownerId: id === "private" ? "other" : "demo-user", tags: [],
  }))
  const collages: StoredCollage[] = [{
    id: "c", albumId: "a", name: "Saved", templateId: "grid", photoIds: ["one"],
    ownerId: "demo-user", createdAt: "now", updatedAt: "now",
  }]
  for (const p of photos) writeFileSync(join(uploads, p.file), `${p.id} bytes`)
  saveAlbums(albumsFile, albums)
  savePhotos(photosFile, photos)
  saveCollages(collagesFile, collages)
  let failPhotoWrites = false
  const server = createAlbumServer({
    albums, ownerId: "demo-user", saveAlbums: (all) => saveAlbums(albumsFile, all),
    photoStorage: {
      photos, uploadsDir: uploads, save: (all) => {
        if (failPhotoWrites) throw new Error("simulated photo disk failure")
        savePhotos(photosFile, all)
      },
    },
    collageStorage: { collages, save: (all) => saveCollages(collagesFile, all) },
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("no test port")
  try {
    await run({
      base: `http://127.0.0.1:${address.port}`, albums, photos, photosFile, uploads, collagesFile,
      failPhotos: (v) => { failPhotoWrites = v },
    })
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  }
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
const del = (base: string, id: string) => fetch(`${base}/api/photos/${id}`, { method: "DELETE" })

test("deleting a library photo removes every album membership, its persisted records and its bytes", async () => {
  await fixture(async ({ base, photos, photosFile, uploads, collagesFile }) => {
    // Share "one" into a second album so two records reference the same file.
    const second = await (await fetch(`${base}/api/albums`, json("POST", { title: "Second" }))).json()
    const added = await (await fetch(`${base}/api/albums/${second.id}/photos`, json("PATCH", { photoIds: ["one"] }))).json()
    assert.equal(photos.filter((p) => p.file === "one.png").length, 2)
    const copyId = added[0].id as string

    assert.equal((await del(base, "one")).status, 204)

    assert.equal(photos.some((p) => p.file === "one.png"), false)
    const persisted = loadPhotos(photosFile)
    assert.equal(persisted.some((p) => p.id === "one" || p.id === copyId || p.file === "one.png"), false)
    assert.equal(existsSync(join(uploads, "one.png")), false)
    assert.equal((await fetch(`${base}/api/uploads/one.png`)).status, 404)
    assert.deepEqual((await (await fetch(`${base}/api/photos`)).json()).map((p: { id: string }) => p.id), ["two"])
    assert.deepEqual((await (await fetch(`${base}/api/photos?albumId=${second.id}`)).json()), [])

    // Other photos, including other owners', are untouched.
    assert.equal(readFileSync(join(uploads, "two.png"), "utf8"), "two bytes")
    assert.equal(readFileSync(join(uploads, "private.png"), "utf8"), "private bytes")
    assert.equal(persisted.some((p) => p.id === "private"), true)

    // Saved collages are kept; the UI shows their missing photo slots.
    assert.equal(loadCollages(collagesFile).some((c) => c.id === "c"), true)
  })
})

test("deleting a library-only photo removes it and its file", async () => {
  await fixture(async ({ base, photos, photosFile, uploads }) => {
    assert.equal((await del(base, "two")).status, 204)
    assert.equal(photos.some((p) => p.id === "two"), false)
    assert.equal(loadPhotos(photosFile).some((p) => p.id === "two"), false)
    assert.equal(existsSync(join(uploads, "two.png")), false)
    assert.equal(photos.some((p) => p.id === "one"), true)
    assert.equal(existsSync(join(uploads, "one.png")), true)
  })
})

test("delete rejects foreign, missing, repeated and malformed ids without changing anything", async () => {
  await fixture(async ({ base, albums, photos, photosFile, uploads }) => {
    const snapshot = JSON.stringify({ albums, photos })
    assert.equal((await del(base, "private")).status, 404)
    assert.equal((await del(base, "missing")).status, 404)
    assert.equal((await del(base, "duplicates")).status, 404)
    assert.equal((await del(base, "%E0%A4%A")).status, 400)
    assert.equal(JSON.stringify({ albums, photos }), snapshot)
    assert.equal(loadPhotos(photosFile).length, 3)
    assert.equal(readFileSync(join(uploads, "private.png"), "utf8"), "private bytes")

    assert.equal((await del(base, "one")).status, 204)
    assert.equal((await del(base, "one")).status, 404)
    assert.equal(loadPhotos(photosFile).some((p) => p.id === "one"), false)
  })
})

test("delete does not take over the album detach or duplicate routes", async () => {
  await fixture(async ({ base, photos, uploads }) => {
    // Detaching from an album still only clears the album link and keeps the file.
    assert.equal((await fetch(`${base}/api/albums/a/photos/one`, { method: "DELETE" })).status, 204)
    assert.equal(photos.find((p) => p.id === "one")?.albumId, "")
    assert.equal(existsSync(join(uploads, "one.png")), true)
    // Only DELETE is routed on a photo id; other methods still fall through.
    assert.equal((await fetch(`${base}/api/photos/two`, { method: "POST" })).status, 405)
    assert.equal(photos.some((p) => p.id === "two"), true)
  })
})

test("delete rejects an ambiguous owned photo ID without removing either file", async () => {
  await fixture(async ({ base, photos, uploads }) => {
    photos[1].id = "one"
    assert.equal((await del(base, "one")).status, 409)
    assert.equal(photos.length, 3)
    assert.equal(existsSync(join(uploads, "one.png")), true)
    assert.equal(existsSync(join(uploads, "two.png")), true)
  })
})

test("a failed save rolls the delete back and keeps the stored bytes", async () => {
  await fixture(async ({ base, albums, photos, photosFile, uploads, failPhotos }) => {
    const before = JSON.stringify({ albums, photos })
    const persistedBefore = JSON.stringify(loadPhotos(photosFile))
    failPhotos(true)
    assert.equal((await del(base, "one")).status, 500)
    failPhotos(false)
    assert.equal(JSON.stringify({ albums, photos }), before)
    assert.equal(JSON.stringify(loadPhotos(photosFile)), persistedBefore)
    assert.equal(readFileSync(join(uploads, "one.png"), "utf8"), "one bytes")
    assert.equal((await fetch(`${base}/api/uploads/one.png`)).status, 200)

    // The same photo can be deleted once saving works again.
    assert.equal((await del(base, "one")).status, 204)
    assert.equal(existsSync(join(uploads, "one.png")), false)
  })
})

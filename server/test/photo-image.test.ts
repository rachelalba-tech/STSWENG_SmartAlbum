import assert from "node:assert/strict"
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { createAlbumServer } from "../src/http.ts"
import { loadPhotos, savePhotos } from "../src/photo-store.ts"
import type { Album } from "../src/albums.ts"
import type { StoredPhoto } from "../src/photos.ts"

async function fixture(run: (f: {
  base: string; photos: StoredPhoto[]; photosFile: string; uploads: string; failPhotos: (value: boolean) => void
}) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "photo-image-"))
  const uploads = join(dir, "uploads")
  mkdirSync(uploads)
  const photosFile = join(dir, "photos.json")
  const albums: Album[] = [
    { id: "a", title: "A", ownerId: "demo-user" },
    { id: "b", title: "B", ownerId: "demo-user" },
  ]
  const record = (id: string, file: string, albumId: string, ownerId = "demo-user"): StoredPhoto => ({
    id, src: `/api/uploads/${file}`, thumbnail: `/api/uploads/${file}`, file, title: id,
    description: "", date: "2026-11-30", albumId, ownerId, tags: [],
  })
  // "one" and "copy" are two album memberships that share one stored file.
  const photos = [
    record("one", "one.png", "a"), record("copy", "one.png", "b"),
    record("two", "two.png", "a"), record("private", "private.png", "a", "other"),
  ]
  for (const file of ["one.png", "two.png", "private.png"]) writeFileSync(join(uploads, file), `${file} bytes`)
  savePhotos(photosFile, photos)
  let failPhotoWrites = false
  const server = createAlbumServer({
    albums, ownerId: "demo-user",
    photoStorage: {
      photos, uploadsDir: uploads, save: (all) => {
        if (failPhotoWrites) throw new Error("simulated photo disk failure")
        savePhotos(photosFile, all)
      },
    },
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("no test port")
  try {
    await run({ base: `http://127.0.0.1:${address.port}`, photos, photosFile, uploads, failPhotos: (v) => { failPhotoWrites = v } })
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  }
}

const put = (base: string, id: string, body: Uint8Array, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/photos/${id}/image`, {
    method: "PUT",
    headers: { "content-type": "image/png", "x-original-image": "/api/uploads/one.png", ...headers },
    body,
  })

test("replacing an image swaps the file for every album copy, persists it and removes the old bytes", async () => {
  await fixture(async ({ base, photos, photosFile, uploads }) => {
    const graded = new Uint8Array([137, 80, 78, 71, 1, 2, 3])
    const res = await put(base, "one", graded)
    assert.equal(res.status, 200)
    const saved = await res.json() as { id: string; src: string; thumbnail: string }
    assert.equal(saved.id, "one")
    assert.notEqual(saved.src, "/api/uploads/one.png")
    assert.match(saved.src, /^\/api\/uploads\/[A-Za-z0-9-]+\.png$/)
    assert.equal(saved.thumbnail, saved.src)

    // Both memberships follow the new file; unrelated and foreign photos are untouched.
    assert.equal(photos.find((p) => p.id === "copy")?.src, saved.src)
    assert.equal(photos.find((p) => p.id === "two")?.src, "/api/uploads/two.png")
    assert.equal(photos.find((p) => p.id === "private")?.src, "/api/uploads/private.png")
    const persisted = loadPhotos(photosFile)
    assert.equal(persisted.find((p) => p.id === "one")?.src, saved.src)
    assert.equal(persisted.find((p) => p.id === "copy")?.src, saved.src)

    assert.equal(existsSync(join(uploads, "one.png")), false)
    assert.equal((await fetch(`${base}/api/uploads/one.png`)).status, 404)
    const served = await fetch(`${base}${saved.src}`)
    assert.equal(served.status, 200)
    assert.deepEqual(new Uint8Array(await served.arrayBuffer()), graded)
  })
})

test("replacing an image rejects stale, foreign, missing, empty and non-image requests without changing anything", async () => {
  await fixture(async ({ base, photos, uploads }) => {
    const snapshot = JSON.stringify(photos)
    const body = new Uint8Array([137, 80, 78, 71])
    assert.equal((await put(base, "one", body, { "x-original-image": "/api/uploads/stale.png" })).status, 409)
    assert.equal((await fetch(`${base}/api/photos/one/image`, { method: "PUT", headers: { "content-type": "image/png" }, body })).status, 409)
    assert.equal((await put(base, "private", body, { "x-original-image": "/api/uploads/private.png" })).status, 404)
    assert.equal((await put(base, "missing", body)).status, 404)
    assert.equal((await put(base, "one", body, { "content-type": "text/plain" })).status, 415)
    assert.equal((await put(base, "one", new Uint8Array(0))).status, 400)
    assert.equal((await put(base, "%E0%A4%A", body)).status, 400)

    assert.equal(JSON.stringify(photos), snapshot)
    assert.equal(readFileSync(join(uploads, "one.png"), "utf8"), "one.png bytes")
    assert.deepEqual(readdirSync(uploads).sort(), ["one.png", "private.png", "two.png"])
  })
})

test("a failed save rolls the replacement back and removes the new file", async () => {
  await fixture(async ({ base, photos, photosFile, uploads, failPhotos }) => {
    const before = JSON.stringify(photos)
    const persistedBefore = JSON.stringify(loadPhotos(photosFile))
    const originalError = console.error
    console.error = () => {}
    failPhotos(true)
    try {
      assert.equal((await put(base, "one", new Uint8Array([137, 80, 78, 71]))).status, 500)
    } finally {
      console.error = originalError
      failPhotos(false)
    }

    assert.equal(JSON.stringify(photos), before)
    assert.equal(JSON.stringify(loadPhotos(photosFile)), persistedBefore)
    assert.deepEqual(readdirSync(uploads).sort(), ["one.png", "private.png", "two.png"])
    assert.equal((await fetch(`${base}/api/uploads/one.png`)).status, 200)

    // The same edit succeeds once saving works again.
    assert.equal((await put(base, "one", new Uint8Array([137, 80, 78, 71]))).status, 200)
  })
})
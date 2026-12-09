import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { createAlbumServer } from "../src/http.ts"
import { defaultExistingUsersToAdmin, loadUsers, saveUsers } from "../src/user-store.ts"
import { hashPassword, type User } from "../src/users.ts"

async function fixture(run: (f: {
  base: string; users: User[]; usersFile: string; failSaves: (value: boolean) => void
}) => Promise<void>, { configured = true }: { configured?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "signup-"))
  const usersFile = join(dir, "users.json")
  const users: User[] = [{ id: "admin-1", username: "admin", role: "admin", ...await hashPassword("admin-password") }]
  saveUsers(usersFile, users)
  let failing = false
  const server = createAlbumServer({
    albums: [], ownerId: "demo-user", users,
    ...(configured ? { saveUsers: (all: User[]) => {
      if (failing) throw new Error("simulated user disk failure")
      saveUsers(usersFile, all)
    } } : {}),
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("no test port")
  try {
    await run({ base: `http://127.0.0.1:${address.port}`, users, usersFile, failSaves: (v) => { failing = v } })
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  }
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
const signUp = (base: string, body: unknown) => fetch(`${base}/api/signup`, json(body))
const login = (base: string, username: string, password: string) => fetch(`${base}/api/login`, json({ username, password }))
const valid = { name: "Ann Reyes", email: "ann@example.com", password: "correct horse" }

test("sign up creates an account that can log in with the chosen email and password", async () => {
  await fixture(async ({ base, users, usersFile }) => {
    // Sign up is reachable without a session, even though the rest of the API requires one.
    assert.equal((await fetch(`${base}/api/albums`)).status, 401)
    const res = await signUp(base, { ...valid, name: "  Ann Reyes  ", email: "  Ann@Example.com " })
    assert.equal(res.status, 201)
    const created = await res.json() as Record<string, unknown>
    assert.equal(created.name, "Ann Reyes")
    assert.equal(created.username, "ann@example.com")
    assert.equal(created.role, "user")
    assert.equal("passwordHash" in created || "salt" in created || "password" in created, false)

    // Stored with a salted hash, never the password, and persisted to disk.
    assert.equal(users.length, 2)
    const persisted = loadUsers(usersFile)
    const stored = persisted.find((u) => u.email === "ann@example.com")
    assert.ok(stored)
    assert.equal(stored.name, "Ann Reyes")
    assert.equal(readFileSync(usersFile, "utf8").includes(valid.password), false)

    // AC1: log in with the chosen email, however it is capitalised.
    for (const typed of ["ann@example.com", "Ann@Example.com", " ann@example.com "]) {
      const ok = await login(base, typed, valid.password)
      assert.equal(ok.status, 200, typed)
      assert.equal((await ok.json() as { name?: string }).name, "Ann Reyes")
    }
    assert.equal((await login(base, "ann@example.com", "wrong password")).status, 401)

    const cookie = (await login(base, "ann@example.com", valid.password)).headers.get("set-cookie") ?? ""
    const session = await fetch(`${base}/api/session`, { headers: { cookie: cookie.split(";")[0] } })
    assert.equal(session.status, 200)
    assert.equal((await session.json() as { id: string }).id, stored.id)

    // Existing accounts still log in as before.
    assert.equal((await login(base, "admin", "admin-password")).status, 200)
  })
})

test("sign up refuses an email that already has an account and changes nothing", async () => {
  await fixture(async ({ base, users, usersFile }) => {
    assert.equal((await signUp(base, valid)).status, 201)
    const before = readFileSync(usersFile, "utf8")

    for (const email of ["ann@example.com", "ANN@EXAMPLE.COM", "  Ann@Example.com  "]) {
      const dup = await signUp(base, { ...valid, name: "Someone Else", email, password: "another password" })
      assert.equal(dup.status, 409, email)
      assert.match((await dup.json() as { error: string }).error, /already exists/i)
    }
    assert.equal(users.length, 2)
    assert.equal(readFileSync(usersFile, "utf8"), before)
    // The original credentials were not replaced.
    assert.equal((await login(base, "ann@example.com", valid.password)).status, 200)
    assert.equal((await login(base, "ann@example.com", "another password")).status, 401)
  })
})

test("the longest accepted signup email can also sign in", async () => {
  await fixture(async ({ base }) => {
    const email = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`
    assert.equal(email.length, 254)
    assert.equal((await signUp(base, { ...valid, email })).status, 201)
    assert.equal((await login(base, email, valid.password)).status, 200)
  })
})

test("two simultaneous sign ups with the same email create exactly one account", async () => {
  await fixture(async ({ base, users }) => {
    const statuses = (await Promise.all([signUp(base, valid), signUp(base, valid)])).map((r) => r.status).sort()
    assert.deepEqual(statuses, [201, 409])
    assert.equal(users.filter((u) => u.email === "ann@example.com").length, 1)
  })
})

test("sign up validates its input", async () => {
  await fixture(async ({ base, users }) => {
    const bad: unknown[] = [
      { ...valid, name: "   " }, { ...valid, name: undefined }, { ...valid, name: "x".repeat(101) },
      { ...valid, email: "not-an-email" }, { ...valid, email: "a b@example.com" }, { ...valid, email: undefined },
      { ...valid, email: `${"a".repeat(250)}@example.com` },
      { ...valid, password: "short" }, { ...valid, password: undefined }, { ...valid, password: 12345678 },
      { ...valid, password: "p".repeat(1025) }, { ...valid, role: "owner" }, { ...valid, role: 123 }, [], "text", null,
    ]
    for (const body of bad) assert.equal((await signUp(base, body)).status, 400, JSON.stringify(body)?.slice(0, 60))

    const wrongType = await fetch(`${base}/api/signup`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })
    assert.equal(wrongType.status, 415)
    const invalidJson = await fetch(`${base}/api/signup`, { method: "POST", headers: { "content-type": "application/json" }, body: "{" })
    assert.equal(invalidJson.status, 400)
    assert.equal(users.length, 1)
  })
})

test("a failed save rolls the new account back so the email can be used again", async () => {
  await fixture(async ({ base, users, usersFile, failSaves }) => {
    const before = readFileSync(usersFile, "utf8")
    const originalError = console.error
    console.error = () => {}
    failSaves(true)
    try {
      assert.equal((await signUp(base, valid)).status, 500)
    } finally {
      console.error = originalError
      failSaves(false)
    }
    assert.equal(users.length, 1)
    assert.equal(readFileSync(usersFile, "utf8"), before)
    assert.equal((await login(base, "ann@example.com", valid.password)).status, 401)
    assert.equal((await signUp(base, valid)).status, 201)
  })
})

test("sign up supports choosing admin or user and defaults pre-existing users to admin", async () => {
  await fixture(async ({ base, users, usersFile }) => {
    const adminRes = await signUp(base, { ...valid, email: "boss@example.com", role: "admin" })
    assert.equal(adminRes.status, 201)
    assert.equal((await adminRes.json() as { role: string }).role, "admin")

    const userRes = await signUp(base, { ...valid, email: "guest@example.com", role: "user" })
    assert.equal(userRes.status, 201)
    assert.equal((await userRes.json() as { role: string }).role, "user")

    // Simulate a pre-existing user record created before account-type selection existed.
    const legacy: User = { id: "legacy-1", username: "legacy@example.com", email: "legacy@example.com", role: "user", ...await hashPassword("legacy-pass") }
    users.push(legacy)
    saveUsers(usersFile, users)

    const loaded = loadUsers(usersFile)
    assert.equal(defaultExistingUsersToAdmin(loaded), true)
    assert.equal(loaded.find((u) => u.id === "legacy-1")?.role, "admin")
    assert.equal(loaded.find((u) => u.email === "guest@example.com")?.role, "user")
    assert.equal(loaded.find((u) => u.email === "boss@example.com")?.role, "admin")
    assert.equal(defaultExistingUsersToAdmin(loaded), false)
  })
})

test("sign up reports when the server has no user storage", async () => {
  await fixture(async ({ base, users }) => {
    assert.equal((await signUp(base, valid)).status, 501)
    assert.equal(users.length, 1)
  }, { configured: false })
})

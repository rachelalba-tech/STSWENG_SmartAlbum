import { readFileSync, renameSync, writeFileSync } from "node:fs"
import type { User } from "./users.ts"

function isUser(value: unknown): value is User {
  if (typeof value !== "object" || value === null) return false
  const user = value as Record<string, unknown>
  return (
    typeof user.id === "string" &&
    user.id !== "" &&
    typeof user.username === "string" &&
    user.username !== "" &&
    (user.role === "admin" || user.role === "user") &&
    (user.roleAssigned === undefined || typeof user.roleAssigned === "boolean") &&
    typeof user.salt === "string" && /^[a-f0-9]{32}$/.test(user.salt) &&
    typeof user.passwordHash === "string" && /^[a-f0-9]{128}$/.test(user.passwordHash) &&
    (user.name === undefined || typeof user.name === "string") &&
    (user.email === undefined || (typeof user.email === "string" && user.email !== ""))
  )
}

export function loadUsers(file: string): User[] {
  const parsed: unknown = JSON.parse(readFileSync(file, "utf8"))
  const emails = Array.isArray(parsed) ? parsed.filter(isUser).flatMap((u) => u.email ? [u.email] : []) : []
  if (!Array.isArray(parsed) || !parsed.every(isUser) ||
    new Set(parsed.map((u) => u.id)).size !== parsed.length ||
    new Set(parsed.map((u) => u.username)).size !== parsed.length ||
    new Set(emails).size !== emails.length) {
    throw new Error(`Invalid user file: ${file}`)
  }
  return parsed
}

export function defaultExistingUsersToAdmin(users: User[]): boolean {
  let changed = false
  for (const user of users) {
    if (user.roleAssigned !== true) {
      user.role = "admin"
      user.roleAssigned = true
      changed = true
    }
  }
  return changed
}

// Write to a temp file and rename it into place, so a crash mid-write can never leave a half-written users.json.
export function saveUsers(file: string, users: User[]): void {
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(users, null, 2))
  renameSync(tmp, file)
}
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"

export type User = {
  id: string
  // For accounts made through sign up this is the (lowercased) email, so people log in with their email.
  username: string
  role: "admin" | "user"
  roleAssigned?: boolean
  salt: string
  passwordHash: string
  name?: string
  email?: string
}
export type PublicUser = Pick<User, "id" | "username" | "role" | "name">
const deriveKey = promisify(scrypt)

export const MAX_NAME_LENGTH = 100
export const MAX_EMAIL_LENGTH = 254
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 1024
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type SignupInput = { name: string; email: string; password: string; role: "admin" | "user" }

export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, username: user.username, role: user.role, ...(user.name ? { name: user.name } : {}) }
}

export async function authenticateUser(users: User[], username: string, password: string): Promise<PublicUser | undefined> {
  const email = normalizeEmail(username)
  const user = users.find((candidate) => candidate.username === username || (candidate.email !== undefined && candidate.email === email))
  // Unknown usernames do the same expensive work, without disclosing account existence.
  const key = await deriveKey(password, user?.salt ?? "00000000000000000000000000000000", 64) as Buffer
  const expected = Buffer.from(user?.passwordHash ?? "0".repeat(128), "hex")
  if (!timingSafeEqual(key, expected) || !user) return undefined
  return toPublicUser(user)
}

export async function hashPassword(password: string): Promise<{ salt: string; passwordHash: string }> {
  const salt = randomBytes(16).toString("hex")
  const key = await deriveKey(password, salt, 64) as Buffer
  return { salt, passwordHash: key.toString("hex") }
}

export function parseSignupInput(value: unknown): { input: SignupInput } | { error: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { error: "expected a JSON object" }
  const body = value as Record<string, unknown>

  const name = typeof body.name === "string" ? body.name.trim() : ""
  if (name === "") return { error: "name is required" }
  if (name.length > MAX_NAME_LENGTH) return { error: `name must be at most ${MAX_NAME_LENGTH} characters` }

  const email = typeof body.email === "string" ? normalizeEmail(body.email) : ""
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) return { error: "enter a valid email address" }

  if (typeof body.password !== "string" || body.password.length < MIN_PASSWORD_LENGTH) {
    return { error: `password must be at least ${MIN_PASSWORD_LENGTH} characters` }
  }
  if (body.password.length > MAX_PASSWORD_LENGTH) return { error: `password must be at most ${MAX_PASSWORD_LENGTH} characters` }

  const role = body.role === undefined ? "user" : body.role
  if (role !== "admin" && role !== "user") return { error: "account type must be admin or user" }

  return { input: { name, email, password: body.password, role } }
}

// Existing accounts are matched case-insensitively on email, including older accounts whose username is an email.
export function emailTaken(users: User[], email: string): boolean {
  return users.some((user) => user.email === email || user.username.toLowerCase() === email)
}
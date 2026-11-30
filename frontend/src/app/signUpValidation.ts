export type SignupFields = { name: string; email: string; password: string }
export type SignupErrors = Partial<Record<keyof SignupFields, string>>

export const MAX_NAME_LENGTH = 100
export const MAX_EMAIL_LENGTH = 254
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 1024

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateSignup({ name, email, password }: SignupFields): SignupErrors {
  const errors: SignupErrors = {}
  const trimmedName = name.trim()
  if (trimmedName === "") errors.name = "Enter your name."
  else if (trimmedName.length > MAX_NAME_LENGTH) errors.name = `Use ${MAX_NAME_LENGTH} characters or fewer.`

  const trimmedEmail = email.trim()
  if (trimmedEmail === "") errors.email = "Enter your email address."
  else if (trimmedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(trimmedEmail)) errors.email = "Enter a valid email address."

  if (password === "") errors.password = "Enter a password."
  else if (password.length < MIN_PASSWORD_LENGTH) errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  else if (password.length > MAX_PASSWORD_LENGTH) errors.password = `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`
  return errors
}
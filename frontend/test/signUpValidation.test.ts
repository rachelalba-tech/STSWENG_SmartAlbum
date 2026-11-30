import { describe, expect, it } from "vitest"
import { isSignUpHash } from "../src/app/route.ts"
import { validateSignup } from "../src/app/signUpValidation.ts"

const valid = { name: "Ann Reyes", email: "ann@example.com", password: "correct horse" }

describe("sign up validation", () => {
  it("accepts a name, email and password", () => {
    expect(validateSignup(valid)).toEqual({})
    expect(validateSignup({ ...valid, name: "  Ann  ", email: "  ann@example.com " })).toEqual({})
  })

  it("requires a name", () => {
    expect(validateSignup({ ...valid, name: "   " }).name).toBeDefined()
    expect(validateSignup({ ...valid, name: "x".repeat(101) }).name).toBeDefined()
    expect(validateSignup({ ...valid, name: "x".repeat(100) }).name).toBeUndefined()
  })

  it("requires a valid email", () => {
    for (const email of ["", "ann", "ann@", "@example.com", "ann@example", "a nn@example.com", `${"a".repeat(250)}@example.com`]) {
      expect(validateSignup({ ...valid, email }).email, email).toBeDefined()
    }
  })

  it("requires a password of at least 8 characters", () => {
    expect(validateSignup({ ...valid, password: "" }).password).toBeDefined()
    expect(validateSignup({ ...valid, password: "1234567" }).password).toBeDefined()
    expect(validateSignup({ ...valid, password: "12345678" }).password).toBeUndefined()
    expect(validateSignup({ ...valid, password: "p".repeat(1025) }).password).toBeDefined()
  })

  it("reports every problem at once", () => {
    expect(Object.keys(validateSignup({ name: "", email: "", password: "" })).sort()).toEqual(["email", "name", "password"])
  })
})

describe("sign up route", () => {
  it("matches only the sign up hash", () => {
    expect(isSignUpHash("#/signup")).toBe(true)
    expect(isSignUpHash("#/")).toBe(false)
    expect(isSignUpHash("#/signup/extra")).toBe(false)
    expect(isSignUpHash("")).toBe(false)
  })
})
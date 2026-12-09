import { useState, type FormEvent } from "react"
import { Images, UserPlus } from "lucide-react"
import "../styles/styles.css"
import { signUp } from "./api.ts"
import { validateSignup } from "./signUpValidation.ts"

type SignUpPageProps = {
  onSignedUp: (email: string) => void
  register?: (name: string, email: string, password: string, role: "admin" | "user") => Promise<void>
}

export function SignUpPage({ onSignedUp, register = signUp }: SignUpPageProps) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<"user" | "admin">("user")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const [problem] = Object.values(validateSignup({ name, email, password }))
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await register(name.trim(), email.trim(), password, role)
      onSignedUp(email.trim().toLowerCase())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create your account")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-shell" aria-labelledby="signup-title">
        <div className="login-showcase">
          <div className="login-logo-placeholder" aria-label="Logo placeholder">
            <Images size={34} aria-hidden="true" />
          </div>
          <div>
            <p className="login-product-label">Photo management, simplified</p>
            <h1>Smart Photo Album</h1>
            <p className="login-product-copy">
              Keep every event memory organized, accessible, and ready to share.
            </p>
          </div>
        </div>

        <div className="login-panel">
          <div className="login-panel-content">
            <h2 id="signup-title">Create your account</h2>
            <p className="login-intro">Enter your details to get started. Passwords need at least 8 characters.</p>

            <form className="login-form" onSubmit={handleSubmit}>
              <label htmlFor="signup-name">Name</label>
              <input
                id="signup-name"
                name="name"
                autoComplete="name"
                maxLength={100}
                disabled={submitting}
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />

              <label htmlFor="signup-email">Email</label>
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                disabled={submitting}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />

              <label htmlFor="signup-password">Password</label>
              <input
                id="signup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={1024}
                disabled={submitting}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />

              <fieldset className="login-role" disabled={submitting}>
                <legend>Account type</legend>
                <div className="login-role-options">
                  <label className={`login-role-option${role === "user" ? " is-selected" : ""}`}>
                    <input
                      type="radio"
                      name="role"
                      value="user"
                      checked={role === "user"}
                      onChange={() => setRole("user")}
                    />
                    <span>User</span>
                  </label>
                  <label className={`login-role-option${role === "admin" ? " is-selected" : ""}`}>
                    <input
                      type="radio"
                      name="role"
                      value="admin"
                      checked={role === "admin"}
                      onChange={() => setRole("admin")}
                    />
                    <span>Admin</span>
                  </label>
                </div>
              </fieldset>

              {error && <p className="login-error" role="alert">{error}</p>}

              <button type="submit" disabled={submitting}>
                <UserPlus size={17} aria-hidden="true" />
                {submitting ? "Creating account…" : "Sign up"}
              </button>
            </form>

            <p className="login-switch">Already have an account? <a href="#/">Sign in</a></p>
          </div>
        </div>
      </section>
    </main>
  )
}
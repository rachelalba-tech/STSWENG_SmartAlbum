import { useState } from "react"
import { albumMembers } from "./api.ts"

export function AlbumSharing({ albumId }: { albumId: string }) {
  const [members, setMembers] = useState<string[] | null>(null)
  const [username, setUsername] = useState("")
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function change(method: "GET" | "POST" | "DELETE", target?: string) {
    setPending(true)
    setError("")
    try {
      setMembers(await albumMembers(albumId, method, target))
      if (method === "POST") setUsername("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update album access")
    } finally {
      setPending(false)
    }
  }

  return <section className="album-access" aria-label="Album access">
    <button type="button" className="am-btn" aria-expanded={open} disabled={pending} onClick={() => {
      setOpen(!open)
      if (!open) void change("GET")
    }}>Manage album access</button>
    {open && <div className="album-access-panel">
      <p>Invited accounts can see this album and add their own photos. Each uploader keeps ownership of their originals.</p>
      <p>Sign-up emails are not verified. Confirm the account with the person before granting access to private photos.</p>
      <form onSubmit={(event) => {
        event.preventDefault()
        if (!pending && username.trim()) void change("POST", username.trim())
      }}>
        <label>Username or email <input required value={username} maxLength={254} disabled={pending}
          onChange={(event) => setUsername(event.target.value)} /></label>
        <button disabled={!members || pending || !username.trim()}>Grant access</button>
      </form>
      {pending && <p role="status">Updating album access…</p>}
      {error && <p role="alert">{error} {!members && <button type="button" onClick={() => void change("GET")} disabled={pending}>Retry</button>}</p>}
      {members?.length === 0 && <p>No contributors yet.</p>}
      {members && members.length > 0 && <ul className="album-access-list">{members.map((member) => <li key={member}>
        <span>{member}</span>{" "}<button type="button" className="am-btn am-btn--danger" disabled={pending} aria-label={`Revoke access for ${member}`}
          onClick={() => void change("DELETE", member)}>Revoke access</button>
      </li>)}</ul>}
    </div>}
  </section>
}

import { useState, type FormEvent } from "react"
import type { Photo } from "./api.ts"

export function PhotoDetailsEditor({ photo, onSave, onCancel }: {
  photo: Photo
  onSave: (photo: Photo, title: string, description: string) => Promise<void>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(photo.title)
  const [caption, setCaption] = useState(photo.description)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !title.trim()) return
    setBusy(true)
    setError(null)
    try {
      await onSave(photo, title.trim(), caption)
      onCancel()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save photo details")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="photo-details-form" onSubmit={submit} aria-label="Edit photo details">
      <label>Photo title<input autoFocus value={title} maxLength={200} required disabled={busy} onChange={(event) => setTitle(event.target.value)} /></label>
      <label>Caption<textarea value={caption} maxLength={2000} disabled={busy} onChange={(event) => setCaption(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="submit" disabled={busy || !title.trim()}>Save details</button>{" "}
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

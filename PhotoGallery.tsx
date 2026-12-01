import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Grid3X3, Maximize2 } from "lucide-react"
import "../styles/PhotoGallery.css"
import type { Photo } from "./api.ts"

type GalleryView = "grid" | "single"
type PhotoGalleryProps = {
  photos: Photo[]
  title?: string
  subtitle?: string
  emptyTitle?: string
  emptyDescription?: string
  onRemove?: (photoId: string) => void | Promise<void>
  onEdit?: (photoId: string, changes: { title: string; description: string }) => Promise<void>
  onDelete?: (photoId: string) => void | Promise<void>
  busy?: boolean
}

export function PhotoGallery({
  photos, title = "All photos", subtitle = `${photos.length} uploaded photo${photos.length === 1 ? "" : "s"}`,
  emptyTitle = "No photos yet", emptyDescription = "Upload photos to an album and they will appear here.",
  onRemove, onEdit, onDelete, busy = false,
}: PhotoGalleryProps) {
  const [view, setView] = useState<GalleryView>("grid")
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [editing, setEditing] = useState<Photo | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [editDescription, setEditDescription] = useState("")
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const safeIndex = Math.min(selectedIndex, Math.max(photos.length - 1, 0))

  useEffect(() => {
    if (view !== "single") return
    const moveWithKeyboard = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName))) return
      if (event.key === "ArrowLeft") setSelectedIndex((current) => Math.max(current - 1, 0))
      if (event.key === "ArrowRight") setSelectedIndex((current) => Math.min(current + 1, photos.length - 1))
    }
    window.addEventListener("keydown", moveWithKeyboard)
    return () => window.removeEventListener("keydown", moveWithKeyboard)
  }, [photos.length, view])

  const openPhoto = (index: number) => { setSelectedIndex(index); setView("single") }
  const selected = photos[safeIndex]
  const beginEdit = (photo: Photo) => { setEditing(photo); setEditTitle(photo.title); setEditDescription(photo.description); setError(null) }
  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing || !onEdit || working) return
    if (!editTitle.trim() || editTitle.trim().length > 200 || editDescription.length > 2000) {
      setError("Title is required (up to 200 characters); caption must be 2,000 characters or fewer."); return
    }
    setWorking(true); setError(null)
    try { await onEdit(editing.id, { title: editTitle.trim(), description: editDescription }); setEditing(null) }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save photo") }
    finally { setWorking(false) }
  }
  const remove = async (id: string, action?: (photoId: string) => void | Promise<void>) => {
    if (!action || working) return
    const photo = photos.find((p) => p.id === id)
    const label = photo?.title || "this photo"
    if (!window.confirm(`Are you sure you want to ${action === onDelete ? "permanently delete" : "remove"} ${label}?`)) return
    setWorking(true); setError(null)
    try { await action(id) } catch (err) { setError(err instanceof Error ? err.message : "Could not update photo") }
    finally { setWorking(false) }
  }

  return (
    <section className="pg" aria-labelledby="photos-heading">
      <div className="pg-header"><div><h2 id="photos-heading">{title}</h2><p className="pg-subtitle">{subtitle}</p></div>
        {photos.length > 0 && <div className="pg-view-toggle" aria-label="Photo view">
          <button type="button" className={`pg-view-button${view === "grid" ? " is-active" : ""}`} aria-pressed={view === "grid"} onClick={() => setView("grid")}><Grid3X3 size={17} aria-hidden="true" />Grid</button>
          <button type="button" className={`pg-view-button${view === "single" ? " is-active" : ""}`} aria-pressed={view === "single"} onClick={() => setView("single")}><Maximize2 size={17} aria-hidden="true" />Single</button>
        </div>}
      </div>
      {error && <p role="alert">{error}</p>}
      {photos.length === 0 ? <div className="pg-empty"><Grid3X3 size={32} aria-hidden="true" /><h3>{emptyTitle}</h3><p>{emptyDescription}</p><a href="#/upload">Upload photos</a></div>
      : view === "grid" ? <ul className="pg-grid">{photos.map((photo, index) => <li key={photo.id}>
        <button type="button" className="pg-tile" onClick={() => openPhoto(index)} aria-label={`Open ${photo.title || `photo ${index + 1}`}`}><img src={photo.thumbnail} alt={photo.title || `Photo ${index + 1}`} loading="lazy" /><span>{photo.title || `Photo ${index + 1}`}</span></button>
        {photo.description && <p>{photo.description}</p>}
        <div className="pg-photo-actions">{onEdit && <button type="button" disabled={busy || working} onClick={() => beginEdit(photo)}>Edit details</button>}
          {onRemove && <button type="button" disabled={busy || working} onClick={() => void remove(photo.id, onRemove)}>Remove from album</button>}
          {onDelete && <button type="button" disabled={busy || working} onClick={() => void remove(photo.id, onDelete)}>Delete permanently</button>}</div>
      </li>)}</ul>
      : <div className="pg-single" aria-live="polite"><div className="pg-stage">
        <button type="button" className="pg-arrow" aria-label="Previous photo" disabled={safeIndex === 0} onClick={() => setSelectedIndex(safeIndex - 1)}><ChevronLeft size={26} aria-hidden="true" /></button>
        <figure className="pg-figure"><img src={selected.src} alt={selected.title || `Photo ${safeIndex + 1}`} /><figcaption><strong>{selected.title || `Photo ${safeIndex + 1}`}</strong><span>{safeIndex + 1} of {photos.length}</span></figcaption></figure>
        <button type="button" className="pg-arrow" aria-label="Next photo" disabled={safeIndex === photos.length - 1} onClick={() => setSelectedIndex(safeIndex + 1)}><ChevronRight size={26} aria-hidden="true" /></button>
      </div><p className="pg-keyboard-hint">Use the arrow keys to browse photos</p>{selected.description && <p>{selected.description}</p>}
      <div className="pg-photo-actions">{onEdit && <button type="button" disabled={busy || working} onClick={() => beginEdit(selected)}>Edit details</button>}
        {onRemove && <button type="button" disabled={busy || working} onClick={() => void remove(selected.id, onRemove)}>Remove from album</button>}
        {onDelete && <button type="button" disabled={busy || working} onClick={() => void remove(selected.id, onDelete)}>Delete permanently</button>}</div></div>}
      {editing && <div className="pg-edit-backdrop" role="presentation"><form className="pg-edit-dialog" aria-label="Edit photo details" onSubmit={saveEdit}>
        <h3>Edit photo details</h3><label>Title<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={200} required disabled={working} /></label>
        <label>Caption<textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} maxLength={2000} rows={4} disabled={working} /></label>
        {error && <p role="alert">{error}</p>}<div><button type="submit" disabled={working || !editTitle.trim()}>{working ? "Saving…" : "Save changes"}</button><button type="button" disabled={working} onClick={() => setEditing(null)}>Cancel</button></div>
      </form></div>}
    </section>
  )
}

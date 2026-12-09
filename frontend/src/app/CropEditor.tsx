import { useState } from "react"
import type { Photo } from "./api.ts"

const CROP_EDGES = ["left", "top", "right", "bottom"] as const
export type Crop = Record<typeof CROP_EDGES[number], number>

export function CropEditor({ photo, onSave, onClose }: {
  photo: Photo
  onSave: (photo: Photo, crop: Crop) => Promise<void>
  onClose: () => void
}) {
  const [crop, setCrop] = useState<Crop>({ left: 0, top: 0, right: 0, bottom: 0 })
  const [saving, setSaving] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const changed = CROP_EDGES.some((edge) => crop[edge] > 0)

  return (
    <form className="crop-editor" aria-label="Crop photo" onSubmit={async (event) => {
      event.preventDefault()
      if (saving || !ready || !changed) return
      setSaving(true)
      setError("")
      try { await onSave(photo, crop); onClose() }
      catch (err) { setError(err instanceof Error ? err.message : "Could not crop the photo") }
      finally { setSaving(false) }
    }}>
      <div className="crop-preview">
        <img src={photo.src} alt={photo.title || "Photo to crop"}
          onLoad={() => setReady(true)} onError={() => { setReady(false); setError("Could not load the crop preview") }} />
        <span aria-hidden="true" style={{ inset: `${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%` }} />
      </div>
      <fieldset disabled={saving || !ready}>
        <legend>Trim from each edge</legend>
        {CROP_EDGES.map((edge, i) => <label key={edge}>
          Trim {edge} <input type="range" min={0} max={99 - crop[CROP_EDGES[(i + 2) % 4]]} value={crop[edge]}
            onChange={(event) => setCrop({ ...crop, [edge]: Number(event.target.value) })} /> {crop[edge]}%
        </label>)}
      </fieldset>
      <p>Saving replaces the image in your library and other albums and removes embedded metadata.</p>
      {error && <p role="alert">{error}</p>}
      <div className="crop-editor-actions">
        <button disabled={saving || !ready || !changed}>{saving ? "Cropping…" : "Save crop"}</button>
        <button type="button" disabled={saving} onClick={onClose}>Cancel crop</button>
      </div>
    </form>
  )
}

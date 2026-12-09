import { useEffect, useState } from "react"
import { Check, ChevronLeft, ChevronRight, Grid3X3, Maximize2, RotateCcw, RotateCw, SlidersHorizontal, Trash2, Undo2 } from "lucide-react"
import "../styles/styles.css"
import { addPhotosToAlbum, type Album, type Photo } from "./api.ts"
import { analyzePhoto, type PhotoQuality } from "./photoQuality.ts"
import { ColorGradingPanel } from "./ColorGradingPanel.tsx"
import { PhotoDetailsEditor } from "./PhotoDetailsEditor.tsx"
import { CropEditor, type Crop } from "./CropEditor.tsx"
import { NEUTRAL_GRADING, gradingMatrixValues, isNeutral } from "./colorGrading.ts"
import type { ColorGrading, GradingKey } from "./colorGrading.ts"

type GalleryView = "grid" | "single" | "recommendations"
type PhotoAnalysis = { quality?: PhotoQuality; error?: string }

type PhotoGalleryProps = {
  photos: Photo[]
  albums?: Album[]
  title?: string
  subtitle?: string
  emptyTitle?: string
  emptyDescription?: string
  albumFilter?: string
  onRemove?: (photoId: string) => void
  onDelete?: (photoId: string) => Promise<void>
  onSaveRotation?: (photo: Photo, degrees: number) => Promise<void>
  onSaveGrading?: (photo: Photo, grading: ColorGrading) => Promise<void>
  onSaveDetails?: (photo: Photo, title: string, description: string) => Promise<void>
  onCrop?: (photo: Photo, crop: Crop) => Promise<void>
  busy?: boolean
  canModerate?: boolean
}

function describeRotation(netDegrees: number): string {
  if (netDegrees === 90) return "Rotated 90° clockwise"
  if (netDegrees === 180) return "Rotated 180°"
  if (netDegrees === 270) return "Rotated 90° counter-clockwise"
  return ""
}

export function PhotoGallery({
  photos,
  albums,
  title = "All photos",
  subtitle = `${photos.length} uploaded photo${photos.length === 1 ? "" : "s"}`,
  emptyTitle = "No photos yet",
  emptyDescription = "Upload photos and they will appear here.",
  albumFilter,
  onRemove,
  onDelete,
  onSaveRotation,
  onSaveGrading,
  onSaveDetails,
  onCrop,
  busy = false,
  canModerate = false,
}: PhotoGalleryProps) {
  const [view, setView] = useState<GalleryView>("grid")
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [editingDetailsId, setEditingDetailsId] = useState<string | null>(null)
  const [cropPhotoId, setCropPhotoId] = useState<string | null>(null)
  const [rotations, setRotations] = useState<Record<string, number>>({})
  const [savingRotation, setSavingRotation] = useState(false)
  const [rotationError, setRotationError] = useState<string | null>(null)
  const [rotationSavedId, setRotationSavedId] = useState<string | null>(null)
  const [gradingOpen, setGradingOpen] = useState(false)
  const [gradings, setGradings] = useState<Record<string, ColorGrading>>({})
  const [savingGrading, setSavingGrading] = useState(false)
  const [gradingError, setGradingError] = useState<string | null>(null)
  const [gradingSavedId, setGradingSavedId] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<Record<string, PhotoAnalysis>>({})
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [retryingPhotoId, setRetryingPhotoId] = useState<string | null>(null)
  const [selectedAlbumId, setSelectedAlbumId] = useState("")
  const [addingPhotoId, setAddingPhotoId] = useState<string | null>(null)
  const [addedToByPhoto, setAddedToByPhoto] = useState<Record<string, string[]>>({})
  const [addError, setAddError] = useState<string | null>(null)
  const [addStatus, setAddStatus] = useState<{ message: string; albumId: string } | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteErrors, setDeleteErrors] = useState<Record<string, string>>({})
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null)
  const selectedSet = new Set(selectedIds)
  const toDelete = photos.filter((photo) => selectedSet.has(photo.id)).map((photo) => photo.id)
  const safeIndex = Math.min(selectedIndex, Math.max(photos.length - 1, 0))
  const cropping = cropPhotoId !== null && cropPhotoId === photos[safeIndex]?.id

  const goToIndex = (index: number) => {
    setEditingDetailsId(null)
    setCropPhotoId(null)
    setRotationError(null)
    setRotationSavedId(null)
    setGradingError(null)
    setGradingSavedId(null)
    setSelectedIndex(index)
  }

  useEffect(() => {
    if (view !== "single" || savingRotation || savingGrading || editingDetailsId || cropping) return

    const moveWithKeyboard = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName))) return
      if (event.key === "ArrowLeft") {
        setRotationError(null)
        setRotationSavedId(null)
        setGradingError(null)
        setGradingSavedId(null)
        setSelectedIndex((current) => Math.max(current - 1, 0))
      }
      if (event.key === "ArrowRight") {
        setRotationError(null)
        setRotationSavedId(null)
        setGradingError(null)
        setGradingSavedId(null)
        setSelectedIndex((current) => Math.min(current + 1, photos.length - 1))
      }
    }

    window.addEventListener("keydown", moveWithKeyboard)
    return () => window.removeEventListener("keydown", moveWithKeyboard)
  }, [photos.length, savingRotation, savingGrading, editingDetailsId, cropping, view])

  const openPhoto = (index: number) => {
    goToIndex(index)
    setView("single")
  }

  async function runRecommendations() {
    setAnalysisLoading(true)
    setAnalysis({})
    const results: Array<[string, PhotoAnalysis]> = []
    for (const photo of photos) {
      try {
        results.push([photo.id, { quality: await analyzePhoto(photo) }])
      } catch (error) {
        results.push([photo.id, { error: error instanceof Error ? error.message : "Could not analyze this photo" }])
      }
    }
    setAnalysis(Object.fromEntries(results))
    setAnalysisLoading(false)
  }

  async function retryAnalysis(photo: Photo) {
    setRetryingPhotoId(photo.id)
    try {
      const quality = await analyzePhoto(photo)
      setAnalysis((current) => ({ ...current, [photo.id]: { quality } }))
    } catch (error) {
      setAnalysis((current) => ({
        ...current,
        [photo.id]: { error: error instanceof Error ? error.message : "Could not analyze this photo" },
      }))
    } finally {
      setRetryingPhotoId(null)
    }
  }

  async function addPhoto(photo: Photo) {
    const album = (albums ?? []).find((item) => item.id === selectedAlbumId)
    if (!album) return
    setAddingPhotoId(photo.id)
    setAddError(null)
    setAddStatus(null)
    try {
      await addPhotosToAlbum(album.id, [photo.id])
      setAddedToByPhoto((current) => ({ ...current, [photo.id]: [...(current[photo.id] ?? []), album.id] }))
      setAddStatus({ message: `Added ${photo.title || "photo"} to ${album.title}.`, albumId: album.id })
    } catch (error) {
      setAddError(error instanceof Error ? error.message : "Could not add photo to album. Try again.")
    } finally {
      setAddingPhotoId(null)
    }
  }

  const toggleSelected = (id: string) => {
    setConfirmingDelete(false)
    setSelectedIds((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))
  }

  async function deleteSelected() {
    if (!onDelete || deleting || toDelete.length === 0) return
    const batch = [...toDelete]
    setDeleting(true)
    setConfirmingDelete(false)
    setDeleteNotice(null)
    setDeleteErrors({})
    const failed: Record<string, string> = Object.create(null)
    let next = 0
    const lane = async () => {
      while (next < batch.length) {
        const id = batch[next++]
        try {
          await onDelete(id)
        } catch (err) {
          failed[id] = err instanceof Error ? err.message : "Delete failed"
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, batch.length) }, lane))
    const failedCount = Object.keys(failed).length
    const deletedCount = batch.length - failedCount
    // Failed photos stay selected so they can be retried, never dropped.
    setSelectedIds(batch.filter((id) => failed[id] !== undefined))
    setDeleteErrors(failed)
    setDeleteNotice(
      failedCount === 0
        ? `Deleted ${deletedCount} photo${deletedCount !== 1 ? "s" : ""}.`
        : `Deleted ${deletedCount} of ${batch.length}. ${failedCount} failed and can be retried.`,
    )
    setDeleting(false)
  }

  const selected = photos[safeIndex]
  const angle = selected ? (rotations[selected.id] ?? 0) : 0
  const netDegrees = ((((angle / 90) % 4) + 4) % 4) * 90
  const sideways = netDegrees === 90 || netDegrees === 270
  const hasPendingRotation = netDegrees !== 0
  const grading = selected ? (gradings[selected.id] ?? NEUTRAL_GRADING) : NEUTRAL_GRADING
  const hasPendingGrading = !isNeutral(grading)

  const rotateSelected = (delta: 90 | -90) => {
    if (!selected || busy || savingRotation || hasPendingGrading || savingGrading) return
    setRotationError(null)
    setRotationSavedId(null)
    setRotations((current) => ({ ...current, [selected.id]: (current[selected.id] ?? 0) + delta }))
  }

  const handleRevertRotation = () => {
    if (!selected || savingRotation) return
    setRotationError(null)
    setRotationSavedId(null)
    setRotations((current) => {
      const next = { ...current }
      delete next[selected.id]
      return next
    })
  }

  const handleSaveRotation = async () => {
    if (!onSaveRotation || !selected || !hasPendingRotation || busy || savingRotation) return
    const target = selected
    setSavingRotation(true)
    setRotationError(null)
    setRotationSavedId(null)
    try {
      await onSaveRotation(target, netDegrees)
      setRotations((current) => {
        const next = { ...current }
        delete next[target.id]
        return next
      })
      setRotationSavedId(target.id)
    } catch (err) {
      setRotationError(err instanceof Error ? err.message : "Could not save the rotated photo.")
    } finally {
      setSavingRotation(false)
    }
  }
  const changeGrading = (key: GradingKey, value: number) => {
    if (!selected || busy || savingGrading || savingRotation || hasPendingRotation) return
    setGradingError(null)
    setGradingSavedId(null)
    setGradings((current) => ({ ...current, [selected.id]: { ...(current[selected.id] ?? NEUTRAL_GRADING), [key]: value } }))
  }

  const handleRevertGrading = () => {
    if (!selected || savingGrading) return
    setGradingError(null)
    setGradingSavedId(null)
    setGradings((current) => {
      const next = { ...current }
      delete next[selected.id]
      return next
    })
  }

  const handleSaveGrading = async () => {
    if (!onSaveGrading || !selected || !hasPendingGrading || busy || savingGrading || savingRotation || hasPendingRotation) return
    const target = selected
    setSavingGrading(true)
    setGradingError(null)
    setGradingSavedId(null)
    try {
      await onSaveGrading(target, grading)
      setGradings((current) => {
        const next = { ...current }
        delete next[target.id]
        return next
      })
      setGradingSavedId(target.id)
    } catch (err) {
      setGradingError(err instanceof Error ? err.message : "Could not save the color grading.")
    } finally {
      setSavingGrading(false)
    }
  }

  const selectedAlbumNames = selected && albums !== undefined
    ? (() => {
        const ids = new Set(selected.albumIds ?? (selected.albumId ? [selected.albumId] : []))
        for (const id of addedToByPhoto[selected.id] ?? []) ids.add(id)
        return [...ids]
          .map((id) => albums.find((album) => album.id === id)?.title)
          .filter((name): name is string => Boolean(name))
      })()
    : []
  const recommended = photos
    .flatMap((photo) => {
      const quality = analysis[photo.id]?.quality
      return quality?.recommended ? [{ photo, quality }] : []
    })
    .sort((a, b) => b.quality.score - a.quality.score)
  const failedAnalysis = photos.filter((photo) => analysis[photo.id]?.error)
  const notRecommendedCount = photos.filter((photo) => analysis[photo.id]?.quality && !analysis[photo.id].quality?.recommended).length

  return (
    <section className="pg" aria-labelledby="photos-heading">
      <div className="pg-header">
        <div>
          <h2 id="photos-heading">{title}</h2>
          <p className="pg-subtitle">{subtitle}</p>
        </div>

        {photos.length > 0 && (
          <div className="pg-view-toggle" aria-label="Photo view">
            <button
              type="button"
              className={`pg-view-button${view === "grid" ? " is-active" : ""}`}
              aria-pressed={view === "grid"}
              disabled={savingRotation || savingGrading || cropping}
              onClick={() => setView("grid")}
            >
              <Grid3X3 size={17} aria-hidden="true" />
              Grid
            </button>
            <button
              type="button"
              className={`pg-view-button${view === "single" ? " is-active" : ""}`}
              aria-pressed={view === "single"}
              disabled={savingRotation || savingGrading}
              onClick={() => setView("single")}
            >
              <Maximize2 size={17} aria-hidden="true" />
              Single
            </button>
            {albums !== undefined && (
              <button
                type="button"
                className={`pg-view-button${view === "recommendations" ? " is-active" : ""}`}
                aria-pressed={view === "recommendations"}
                disabled={analysisLoading || savingRotation || savingGrading || cropping}
                onClick={() => {
                  setView("recommendations")
                  void runRecommendations()
                }}
              >
                Recommend best photos
              </button>
            )}
          </div>
        )}
      </div>

      {deleteNotice && <p role="status" className="pg-delete-status">{deleteNotice}</p>}

      {photos.length === 0 ? (
        <div className="pg-empty">
          <Grid3X3 size={32} aria-hidden="true" />
          <h3>{emptyTitle}</h3>
          <p>{emptyDescription}</p>
          <a href="#/upload">Upload photos</a>
        </div>
      ) : view === "recommendations" ? (
        <div className="pg-recommendations" aria-labelledby="pg-recommendations-heading">
          <div className="pg-recommendations-header">
            <div>
              <h3 id="pg-recommendations-heading">Recommended photos</h3>
              <p>Recommendations use image resolution, lighting, and sharpness as signals. They are heuristic suggestions—review each photo before adding it to an album.</p>
            </div>
            <button type="button" className="pg-retry-analysis" disabled={analysisLoading} onClick={() => void runRecommendations()}>
              {analysisLoading ? "Checking photos…" : "Retry quality check"}
            </button>
          </div>
          {analysisLoading && <p role="status">Checking photo quality…</p>}
          {!analysisLoading && recommended.length === 0 && (
            <p role="status" className="pg-no-recommendations">
              No confident recommendations. Photos that are blurry, poorly exposed, too small, or could not be assessed are not recommended.
            </p>
          )}
          {!analysisLoading && recommended.length > 0 && (
            <>
              <div className="pg-add-target">
                <label htmlFor="pg-target-album">Add recommended photos to</label>
                <select id="pg-target-album" value={selectedAlbumId} onChange={(event) => setSelectedAlbumId(event.target.value)}>
                  <option value="">Choose an existing album</option>
                  {(albums ?? []).map((album) => <option key={album.id} value={album.id}>{album.title}</option>)}
                </select>
              </div>
              {(albums ?? []).length === 0 && <p>No existing albums are available. Create an album before adding photos.</p>}
              {addError && <p role="alert" className="pg-add-error">{addError}</p>}
              {addStatus && (
                <p role="status" className="pg-add-status">
                  {addStatus.message} <a href={`#/albums/${encodeURIComponent(addStatus.albumId)}`}>View album</a>
                </p>
              )}
              <ul className="pg-grid pg-recommended-grid">
                {recommended.map(({ photo, quality }) => (
                  <li key={photo.id}>
                    <article className="pg-recommended-card">
                      <img src={photo.thumbnail} alt={photo.title || "Recommended photo"} loading="lazy" />
                      <div className="pg-recommended-info">
                        <strong>{photo.title || "Untitled photo"}</strong>
                        <span>Visual quality {quality.score}/100 · clear details · balanced exposure</span>
                        <button
                          type="button"
                          disabled={!selectedAlbumId || addingPhotoId !== null || addedToByPhoto[photo.id]?.includes(selectedAlbumId)}
                          onClick={() => void addPhoto(photo)}
                        >
                          {addingPhotoId === photo.id ? "Adding…" : addedToByPhoto[photo.id]?.includes(selectedAlbumId) ? "Added" : "Add to album"}
                        </button>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!analysisLoading && notRecommendedCount > 0 && (
            <p className="pg-filtered-count">{notRecommendedCount} photo{notRecommendedCount === 1 ? "" : "s"} did not meet the quality threshold.</p>
          )}
          {!analysisLoading && failedAnalysis.length > 0 && (
            <section className="pg-analysis-errors" aria-label="Photos that could not be assessed">
              <h4>Could not assess {failedAnalysis.length} photo{failedAnalysis.length === 1 ? "" : "s"}</h4>
              <ul>
                {failedAnalysis.map((photo) => (
                  <li key={photo.id}>
                    <span>{photo.title || "Untitled photo"}: {analysis[photo.id].error}</span>
                    <button type="button" disabled={retryingPhotoId !== null} onClick={() => void retryAnalysis(photo)}>
                      {retryingPhotoId === photo.id ? "Retrying…" : "Retry"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : view === "grid" ? (
        <>
        {onDelete && (
          <div className="pg-delete-bar" role="group" aria-label="Delete photos">
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setConfirmingDelete(false)
                setSelectedIds(toDelete.length === photos.length ? [] : photos.map((photo) => photo.id))
              }}
            >
              {toDelete.length === photos.length ? "Clear selection" : "Select all"}
            </button>
            {(toDelete.length > 0 || deleting) && !confirmingDelete && (
              <button type="button" className="pg-delete-btn" disabled={deleting || busy} onClick={() => setConfirmingDelete(true)}>
                <Trash2 size={15} aria-hidden="true" />
                {deleting ? "Deleting…" : `Delete ${toDelete.length} photo${toDelete.length !== 1 ? "s" : ""}`}
              </button>
            )}
            {confirmingDelete && (
              <>
                <span>
                  Delete {toDelete.length} photo{toDelete.length !== 1 ? "s" : ""} from your library? They also leave any albums. This can't be undone.
                </span>
                <button type="button" className="pg-delete-btn pg-delete-btn--danger" disabled={deleting || busy} onClick={() => void deleteSelected()}>
                  Confirm delete
                </button>
                <button type="button" className="pg-delete-btn" onClick={() => setConfirmingDelete(false)}>Cancel</button>
              </>
            )}
          </div>
        )}
        <ul className="pg-grid">
          {photos.map((photo, index) => (
            <li key={photo.id}>
              {onDelete && (
                <input
                  type="checkbox"
                  className="pg-select"
                  aria-label={`Select ${photo.title || `photo ${index + 1}`}`}
                  checked={selectedSet.has(photo.id)}
                  disabled={deleting}
                  onChange={() => toggleSelected(photo.id)}
                />
              )}
              <button
                type="button"
                className="pg-tile"
                onClick={() => openPhoto(index)}
                aria-label={`Open ${photo.title || `photo ${index + 1}`}`}
              >
                <img
                  src={photo.thumbnail}
                  style={{ filter: albumFilter }}
                  alt={photo.title || `Photo ${index + 1}`}
                  loading="lazy"
                />
                <span>{photo.title || `Photo ${index + 1}`}</span>
              </button>
              {photo.description && <p className="pg-caption">{photo.description}</p>}
              {deleteErrors[photo.id] && <span className="pg-delete-error">Failed: {deleteErrors[photo.id]}</span>}
              {onRemove && (canModerate || photo.editable !== false) && <button disabled={busy} onClick={() => onRemove(photo.id)}>Remove {photo.title || "photo"} from album</button>}
            </li>
          ))}
        </ul>
        </>
      ) : (
        <div className="pg-single" aria-live="polite">
          {/* Live preview: the same color matrix that is applied to the pixels when saving. */}
          <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
            <filter id="pg-grade-filter" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={gradingMatrixValues(grading)} />
            </filter>
          </svg>
          <div className="pg-single-meta">
            <strong className="pg-single-title">{selected.title || `Photo ${safeIndex + 1}`}</strong>
            {albums !== undefined && (
              <span className="pg-single-album">
                {selectedAlbumNames.length === 0
                  ? "No album"
                  : selectedAlbumNames.length === 1
                    ? `Album: ${selectedAlbumNames[0]}`
                    : `Albums: ${selectedAlbumNames.join(", ")}`}
              </span>
            )}
          </div>
          {selected.description && <p className="pg-caption">{selected.description}</p>}
          {onCrop && selected.editable !== false && cropping ? (
            <CropEditor key={selected.src} photo={selected} onSave={onCrop} onClose={() => setCropPhotoId(null)} />
          ) : <>
          {onCrop && selected.editable !== false && <button type="button" disabled={busy || savingRotation || savingGrading || hasPendingRotation || hasPendingGrading}
            onClick={() => { setEditingDetailsId(null); setCropPhotoId(selected.id) }}>Crop photo</button>}
          {onSaveDetails && selected.editable !== false && (editingDetailsId === selected.id ? (
            <PhotoDetailsEditor
              key={selected.id} photo={selected} onSave={onSaveDetails}
              onCancel={() => setEditingDetailsId((id) => id === selected.id ? null : id)}
            />
          ) : (
            <button type="button" disabled={busy} onClick={() => setEditingDetailsId(selected.id)}>Edit photo details</button>
          ))}
          <div className="pg-stage">
            {selected.editable !== false && <div className="pg-rotate-tools" role="group" aria-label="Rotate photo">
              <button
                type="button"
                className="pg-rotate pg-rotate--ccw"
                aria-label="Rotate counter-clockwise"
                title="Rotate counter-clockwise (90°)"
                disabled={savingRotation || busy || hasPendingGrading || savingGrading}
                onClick={() => rotateSelected(-90)}
              >
                <RotateCcw size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="pg-rotate pg-rotate--cw"
                aria-label="Rotate clockwise"
                title="Rotate clockwise (90°)"
                disabled={savingRotation || busy || hasPendingGrading || savingGrading}
                onClick={() => rotateSelected(90)}
              >
                <RotateCw size={18} aria-hidden="true" />
              </button>
            </div>}

            <button
              type="button"
              className="pg-arrow"
              aria-label="Previous photo"
              disabled={safeIndex === 0 || savingRotation || savingGrading}
              onClick={() => goToIndex(safeIndex - 1)}
            >
              <ChevronLeft size={26} aria-hidden="true" />
            </button>

            <figure className="pg-figure">
              <div className="pg-frame">
                <img
                  key={selected.src}
                  className={`pg-photo${sideways ? " is-sideways" : ""}`}
                  src={selected.src}
                  alt={selected.title || `Photo ${safeIndex + 1}`}
                  style={{
                    transform: `translate(-50%, -50%) rotate(${angle}deg)`,
                    filter: [hasPendingGrading ? "url(#pg-grade-filter)" : "", albumFilter].filter(Boolean).join(" ") || undefined,
                  }}
                />
              </div>

              {hasPendingRotation && (
                <div className="pg-rotate-actions" role="group" aria-label="Rotation changes">
                  <span className="pg-rotate-label">{describeRotation(netDegrees)}</span>
                  {onSaveRotation && (
                    <button
                      type="button"
                      className="pg-rotate-btn pg-rotate-btn--primary"
                      disabled={savingRotation || busy}
                      onClick={() => void handleSaveRotation()}
                    >
                      <Check size={15} aria-hidden="true" />
                      {savingRotation ? "Saving…" : "Save changes"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="pg-rotate-btn pg-rotate-btn--revert"
                    disabled={savingRotation}
                    onClick={handleRevertRotation}
                  >
                    <Undo2 size={15} aria-hidden="true" />
                    Revert
                  </button>
                </div>
              )}
              {hasPendingRotation && onSaveRotation && <p className="pg-keyboard-hint">Saving replaces the image and removes embedded metadata.</p>}

              {rotationError && (
                <p role="alert" className="pg-rotate-error">
                  {rotationError}
                </p>
              )}

              {rotationSavedId === selected.id && !hasPendingRotation && !rotationError && (
                <p role="status" className="pg-rotate-status">
                  Rotation saved
                </p>
              )}

              <figcaption>
                <span>
                  {safeIndex + 1} of {photos.length}
                </span>
              </figcaption>
            </figure>

            <button
              type="button"
              className="pg-arrow"
              aria-label="Next photo"
              disabled={safeIndex === photos.length - 1 || savingRotation || savingGrading}
              onClick={() => goToIndex(safeIndex + 1)}
            >
              <ChevronRight size={26} aria-hidden="true" />
            </button>
          </div>
          <p className="pg-keyboard-hint">Use the arrow keys to browse photos</p>
          {onSaveGrading && selected.editable !== false && (
            <>
              <button
                type="button"
                aria-expanded={gradingOpen}
                aria-controls="pg-grade-panel"
                disabled={savingGrading}
                onClick={() => setGradingOpen((open) => !open)}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                Color grading
              </button>
              {gradingOpen && (
                <ColorGradingPanel
                  id="pg-grade-panel"
                  grading={grading}
                  disabled={busy || hasPendingRotation}
                  disabledReason={hasPendingRotation ? "Save or revert the rotation before grading this photo." : undefined}
                  saving={savingGrading}
                  error={gradingError}
                  saved={gradingSavedId === selected.id}
                  onChange={changeGrading}
                  onRevert={handleRevertGrading}
                  onSave={() => void handleSaveGrading()}
                />
              )}
            </>
          )}
          {onRemove && (canModerate || selected.editable !== false) && <button disabled={busy || savingRotation || savingGrading} onClick={() => onRemove(selected.id)}>Remove {selected.title || "photo"} from album</button>}
          </>}
        </div>
      )}
    </section>
  )
}

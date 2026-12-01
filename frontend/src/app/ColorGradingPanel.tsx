import { Check, Undo2 } from "lucide-react"
import "../styles/styles.css"
import { GRADING_CONTROLS, GRADING_MAX, GRADING_MIN, isNeutral } from "./colorGrading.ts"
import type { ColorGrading, GradingKey } from "./colorGrading.ts"

type ColorGradingPanelProps = {
  id?: string
  grading: ColorGrading
  disabled?: boolean
  disabledReason?: string
  saving?: boolean
  error?: string | null
  saved?: boolean
  pending?: boolean
  album?: boolean
  onChange: (key: GradingKey, value: number) => void
  onRevert: () => void
  onSave: () => void
}

export function ColorGradingPanel({
  id,
  grading,
  disabled = false,
  disabledReason,
  saving = false,
  error = null,
  saved = false,
  pending = !isNeutral(grading),
  album = false,
  onChange,
  onRevert,
  onSave,
}: ColorGradingPanelProps) {
  const locked = disabled || saving

  return (
    <div id={id} className="cg" role="group" aria-label="Color grading">
      <h3 className="cg-title">Color grading</h3>
      {disabledReason && <p className="cg-note">{disabledReason}</p>}

      {GRADING_CONTROLS.map(({ key, label }) => {
        const inputId = `${id ?? "cg"}-${key}`
        return (
          <div className="cg-row" key={key}>
            <label htmlFor={inputId}>{label}</label>
            <input
              id={inputId}
              type="range"
              min={GRADING_MIN}
              max={GRADING_MAX}
              step={1}
              value={grading[key]}
              disabled={locked}
              onChange={(event) => onChange(key, Number(event.target.value))}
            />
            <output htmlFor={inputId}>{grading[key] > 0 ? `+${grading[key]}` : grading[key]}</output>
          </div>
        )
      })}

      {pending && (
        <div className="cg-actions">
          <button type="button" className="cg-btn cg-btn--primary" disabled={locked} onClick={onSave}>
            <Check size={15} aria-hidden="true" />
            {saving ? "Saving…" : "Save changes"}
          </button>
          <button type="button" className="cg-btn" disabled={saving} onClick={onRevert}>
            <Undo2 size={15} aria-hidden="true" />
            Revert
          </button>
        </div>
      )}
      {pending && <p className="cg-note">{album ? "This look applies only to this album. Original photos are unchanged." : "Saving replaces the image and removes embedded metadata."}</p>}

      {error && <p role="alert" className="cg-error">{error}</p>}
      {saved && !pending && !error && <p role="status" className="cg-status">Color grading saved</p>}
    </div>
  )
}

import { useId } from "react"
import { gradingMatrixValues, isNeutral, type ColorGrading } from "./colorGrading.ts"

export function useGradingFilter(grading?: ColorGrading) {
  const id = useId()
  if (!grading || isNeutral(grading)) return {}
  return {
    filter: `url("#${id}")`,
    definition: <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
      <filter id={id} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={gradingMatrixValues(grading)} />
      </filter>
    </svg>,
  }
}

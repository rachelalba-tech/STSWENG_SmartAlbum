 export type ColorGrading = {
  brightness: number
  contrast: number
  saturation: number
  temperature: number
  tint: number
}

export type GradingKey = keyof ColorGrading

export const GRADING_MIN = -100
export const GRADING_MAX = 100

export const NEUTRAL_GRADING: ColorGrading = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
}

export const GRADING_CONTROLS: { key: GradingKey; label: string }[] = [
  { key: "brightness", label: "Brightness" },
  { key: "contrast", label: "Contrast" },
  { key: "saturation", label: "Saturation" },
  { key: "temperature", label: "Temperature" },
  { key: "tint", label: "Tint" },
]

// Rec. 709 luma weights, used for saturation.
const LUMA = [0.2126, 0.7152, 0.0722] as const

const normalize = (value: number) =>
  Number.isFinite(value) ? Math.max(GRADING_MIN, Math.min(GRADING_MAX, value)) / GRADING_MAX : 0

export function isNeutral(grading: ColorGrading): boolean {
  return (Object.keys(NEUTRAL_GRADING) as GradingKey[]).every((key) => normalize(grading[key]) === 0)
}

type Matrix3 = number[][]

function multiply(a: Matrix3, b: Matrix3): Matrix3 {
  return a.map((row) => [0, 1, 2].map((col) => row[0] * b[0][col] + row[1] * b[1][col] + row[2] * b[2][col]))
}

/**
 * Row-major 4x5 matrix (R, G, B, A rows; R, G, B, A, offset columns) in 0..1 channel space.
 * Order of operations: temperature/tint, then saturation, then contrast around mid-grey, then brightness.
 */
export function gradingMatrix(grading: ColorGrading): number[] {
  const brightness = normalize(grading.brightness)
  const contrast = normalize(grading.contrast)
  const saturation = normalize(grading.saturation)
  const temperature = normalize(grading.temperature)
  const tint = normalize(grading.tint)

  // Warm (+) pushes red up and blue down. Magenta tint (+) pulls green down; green tint (-) pushes it up.
  const balance: Matrix3 = [
    [1 + 0.2 * temperature, 0, 0],
    [0, 1 - 0.2 * tint, 0],
    [0, 0, 1 - 0.2 * temperature],
  ]

  const s = 1 + saturation
  const saturate: Matrix3 = [
    [LUMA[0] * (1 - s) + s, LUMA[1] * (1 - s), LUMA[2] * (1 - s)],
    [LUMA[0] * (1 - s), LUMA[1] * (1 - s) + s, LUMA[2] * (1 - s)],
    [LUMA[0] * (1 - s), LUMA[1] * (1 - s), LUMA[2] * (1 - s) + s],
  ]

  const k = 1 + 0.5 * contrast // 0.5x to 1.5x around mid-grey
  const offset = 0.5 * (1 - k) + 0.25 * brightness
  const color = multiply(saturate, balance)

  return [
    ...color[0].map((v) => v * k), 0, offset,
    ...color[1].map((v) => v * k), 0, offset,
    ...color[2].map((v) => v * k), 0, offset,
    0, 0, 0, 1, 0,
  ]
}

// The `values` attribute of an SVG <feColorMatrix type="matrix">.
export function gradingMatrixValues(grading: ColorGrading): string {
  return gradingMatrix(grading).map((v) => v.toFixed(5)).join(" ")
}

// Grades RGBA pixels in place. Alpha is never touched, and results are clamped by the Uint8ClampedArray.
export function applyGrading(data: Uint8ClampedArray, grading: ColorGrading): void {
  if (isNeutral(grading)) return
  const m = gradingMatrix(grading)
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    data[i] = (m[0] * r + m[1] * g + m[2] * b + m[4]) * 255
    data[i + 1] = (m[5] * r + m[6] * g + m[7] * b + m[9]) * 255
    data[i + 2] = (m[10] * r + m[11] * g + m[12] * b + m[14]) * 255
  }
}
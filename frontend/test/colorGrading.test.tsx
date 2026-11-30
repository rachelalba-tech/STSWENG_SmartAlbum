import { describe, expect, it } from "vitest"
import {
  NEUTRAL_GRADING,
  applyGrading,
  gradingMatrix,
  gradingMatrixValues,
  isNeutral,
  type ColorGrading,
} from "../src/app/colorGrading.ts"

const grade = (overrides: Partial<ColorGrading>): ColorGrading => ({ ...NEUTRAL_GRADING, ...overrides })
const pixel = (r: number, g: number, b: number, a = 255) => new Uint8ClampedArray([r, g, b, a])

describe("color grading", () => {
  it("treats all-zero adjustments as neutral, with an identity matrix", () => {
    expect(isNeutral(NEUTRAL_GRADING)).toBe(true)
    expect(isNeutral(grade({ tint: 1 }))).toBe(false)
    const identity = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]
    gradingMatrix(NEUTRAL_GRADING).forEach((value, i) => expect(value).toBeCloseTo(identity[i], 10))
  })

  it("leaves pixels untouched when neutral", () => {
    const data = pixel(12, 130, 250, 77)
    applyGrading(data, NEUTRAL_GRADING)
    expect([...data]).toEqual([12, 130, 250, 77])
  })

  it("brightens and darkens without changing alpha", () => {
    const brighter = pixel(128, 128, 128, 200)
    applyGrading(brighter, grade({ brightness: 100 }))
    expect(brighter[0]).toBeGreaterThan(128)
    expect(brighter[3]).toBe(200)

    const darker = pixel(128, 128, 128)
    applyGrading(darker, grade({ brightness: -100 }))
    expect(darker[0]).toBeLessThan(128)
  })

  it("clamps to the 0-255 range", () => {
    const bright = pixel(250, 250, 250)
    applyGrading(bright, grade({ brightness: 100, contrast: 100 }))
    expect([...bright.slice(0, 3)]).toEqual([255, 255, 255])

    const dark = pixel(5, 5, 5)
    applyGrading(dark, grade({ brightness: -100, contrast: 100 }))
    expect([...dark.slice(0, 3)]).toEqual([0, 0, 0])
  })

  it("contrast pushes darks darker and lights lighter around mid-grey", () => {
    const dark = pixel(64, 64, 64)
    const light = pixel(192, 192, 192)
    const mid = pixel(128, 128, 128)
    for (const data of [dark, light, mid]) applyGrading(data, grade({ contrast: 100 }))
    expect(dark[0]).toBeLessThan(64)
    expect(light[0]).toBeGreaterThan(192)
    expect(mid[0]).toBe(128)
  })

  it("removes all color at saturation -100 and strengthens it at +100", () => {
    const grey = pixel(200, 50, 50)
    applyGrading(grey, grade({ saturation: -100 }))
    expect(grey[0]).toBe(grey[1])
    expect(grey[1]).toBe(grey[2])

    const vivid = pixel(150, 100, 100)
    applyGrading(vivid, grade({ saturation: 100 }))
    expect(vivid[0] - vivid[1]).toBeGreaterThan(50)
  })

  it("warms with positive temperature and cools with negative temperature", () => {
    const warm = pixel(128, 128, 128)
    applyGrading(warm, grade({ temperature: 100 }))
    expect(warm[0]).toBeGreaterThan(warm[2])

    const cool = pixel(128, 128, 128)
    applyGrading(cool, grade({ temperature: -100 }))
    expect(cool[2]).toBeGreaterThan(cool[0])
  })

  it("shifts green for tint: positive is magenta, negative is green", () => {
    const magenta = pixel(128, 128, 128)
    applyGrading(magenta, grade({ tint: 100 }))
    expect(magenta[1]).toBeLessThan(128)

    const green = pixel(128, 128, 128)
    applyGrading(green, grade({ tint: -100 }))
    expect(green[1]).toBeGreaterThan(128)
  })

  it("clamps out-of-range slider values and ignores non-finite ones", () => {
    expect(gradingMatrix(grade({ temperature: 500 }))).toEqual(gradingMatrix(grade({ temperature: 100 })))
    expect(isNeutral(grade({ brightness: Number.NaN }))).toBe(true)
  })

  it("formats a 20-value matrix for the SVG preview filter", () => {
    const values = gradingMatrixValues(grade({ contrast: 50 })).split(" ")
    expect(values).toHaveLength(20)
    expect(values.every((value) => Number.isFinite(Number(value)))).toBe(true)
  })

  it("preview matrix and saved pixels agree", () => {
    const grading = grade({ brightness: 30, contrast: -20, saturation: 40, temperature: 25, tint: -15 })
    const m = gradingMatrix(grading)
    const [r, g, b] = [90, 140, 200]
    const expected = [0, 5, 10].map((row) =>
      Math.round(Math.max(0, Math.min(1, m[row] * (r / 255) + m[row + 1] * (g / 255) + m[row + 2] * (b / 255) + m[row + 4])) * 255),
    )
    const data = pixel(r, g, b)
    applyGrading(data, grading)
    expect([...data.slice(0, 3)]).toEqual(expected)
  })
})
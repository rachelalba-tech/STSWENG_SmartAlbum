export function parsePhotoDetailsPatch(value: unknown): { title?: string; description?: string } | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null
  const body = value as Record<string, unknown>
  const keys = Object.keys(body)
  if (keys.length === 0 || keys.some((key) => key !== "title" && key !== "description")) return null
  const patch: { title?: string; description?: string } = {}
  if ("title" in body) {
    if (typeof body.title !== "string") return null
    const title = body.title.trim()
    if (title.length === 0 || title.length > 200) return null
    patch.title = title
  }
  if ("description" in body) {
    if (typeof body.description !== "string" || body.description.length > 2000) return null
    patch.description = body.description
  }
  return patch
}

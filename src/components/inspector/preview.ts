export type SchemaField = {
  name: string
  type: "string" | "number" | "boolean"
  description?: string
  required: boolean
}

export function schemaFields(schema: Record<string, unknown>): SchemaField[] | null {
  const properties = schema.properties
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) return null

  const required = new Set(
    Array.isArray(schema.required)
      ? schema.required.filter((item): item is string => typeof item === "string")
      : []
  )

  return Object.entries(properties).map(([name, value]) => {
    const property = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
    const type = property.type
    return {
      name,
      type: type === "number" || type === "integer" ? "number" : type === "boolean" ? "boolean" : "string",
      description: typeof property.description === "string" ? property.description : undefined,
      required: required.has(name),
    }
  })
}

export function argsFromFields(fields: SchemaField[], values: Record<string, string>) {
  const value: Record<string, unknown> = {}

  for (const field of fields) {
    const raw = values[field.name] ?? ""
    if (field.type === "boolean") {
      if (!raw) {
        if (field.required) return { ok: false as const, error: `「${field.name}」 값을 선택하세요.` }
        continue
      }
      value[field.name] = raw === "true"
      continue
    }
    if (!raw.trim()) {
      if (field.required) return { ok: false as const, error: `「${field.name}」 값을 입력하세요.` }
      continue
    }
    if (field.type === "number") {
      const numeric = Number(raw)
      if (Number.isNaN(numeric)) {
        return { ok: false as const, error: `「${field.name}」 값은 숫자여야 합니다.` }
      }
      value[field.name] = numeric
      continue
    }
    value[field.name] = raw
  }

  return { ok: true as const, value }
}

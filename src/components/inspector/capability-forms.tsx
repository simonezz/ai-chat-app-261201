"use client"

import { useState, type FormEvent } from "react"

import { Field, InspectorInput, InspectorSelect, InspectorTextarea } from "@/components/inspector/field"
import { argsFromFields, schemaFields, type SchemaField } from "@/components/inspector/preview"
import { Button } from "@/components/ui/button"
import { McpApiError, callServerTool, getServerPrompt, readServerResource } from "@/lib/mcp-api"
import type { McpPrompt, McpResource, McpTool } from "@/types/mcp"

export function ToolForm({
  serverId,
  tool,
  onLost,
}: {
  serverId: string
  tool: McpTool | null
  onLost: (message: string) => void
}) {
  const fields = tool ? schemaFields(tool.inputSchema) : null
  const [values, setValues] = useState<Record<string, string>>({})
  const [jsonText, setJsonText] = useState("{\n  \n}")
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (!tool) return <EmptyPick label="도구를 선택하세요." />

  async function run(event: FormEvent) {
    event.preventDefault()
    if (!tool || pending) return
    let args: Record<string, unknown>
    if (!fields) {
      try {
        const parsed = JSON.parse(jsonText) as unknown
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setError("인자 JSON은 객체여야 합니다.")
          return
        }
        args = parsed as Record<string, unknown>
      } catch {
        setError("인자 JSON을 확인하세요.")
        return
      }
    } else {
      const built = argsFromFields(fields, values)
      if (!built.ok) {
        setError(built.error)
        setResult(null)
        return
      }
      args = built.value
    }

    setPending(true)
    setError(null)
    try {
      setResult(JSON.stringify(await callServerTool(serverId, tool.name, args), null, 2))
    } catch (err) {
      noteFailure(err, setError, onLost)
      setResult(null)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={run} className="flex flex-col gap-3 px-4 py-4">
      <div>
        <h3 className="font-mono text-sm font-semibold text-[#f7f6f2]">{tool.name}</h3>
        <p className="mt-1 text-sm text-[#f7f6f2]">{tool.description}</p>
      </div>
      {fields ? (
        fields.map((field) => (
          <SchemaInput
            key={field.name}
            field={field}
            value={values[field.name] ?? ""}
            onChange={(next) => setValues((current) => ({ ...current, [field.name]: next }))}
          />
        ))
      ) : (
        <Field label="인자 JSON" htmlFor={`tool-json-${tool.name}`}>
          <InspectorTextarea
            id={`tool-json-${tool.name}`}
            value={jsonText}
            className="min-h-28"
            onChange={(event) => setJsonText(event.target.value)}
          />
        </Field>
      )}
      {error ? <p className="text-sm text-[#ffc9d2]">{error}</p> : null}
      <Button
        type="submit"
        disabled={pending}
        className="w-fit bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
      >
        {pending ? "실행 중..." : "실행"}
      </Button>
      <ResultBlock value={result} />
    </form>
  )
}

function SchemaInput({
  field,
  value,
  onChange,
}: {
  field: SchemaField
  value: string
  onChange: (value: string) => void
}) {
  const id = `field-${field.name}`
  const label = field.required ? `${field.name} *` : field.name

  if (field.type === "boolean") {
    return (
      <Field label={label} htmlFor={id} hint={field.description}>
        <InspectorSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">선택 안 함</option>
          <option value="true">true</option>
          <option value="false">false</option>
        </InspectorSelect>
      </Field>
    )
  }

  return (
    <Field label={label} htmlFor={id} hint={field.description}>
      <InspectorInput
        id={id}
        type={field.type === "number" ? "number" : "text"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}

export function ResourceForm({
  serverId,
  resource,
  onLost,
}: {
  serverId: string
  resource: McpResource | null
  onLost: (message: string) => void
}) {
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  if (!resource) return <EmptyPick label="리소스를 선택하세요." />

  return (
    <form
      className="flex flex-col gap-3 px-4 py-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (pending) return
        setPending(true)
        setError(null)
        try {
          setResult(JSON.stringify(await readServerResource(serverId, resource.uri), null, 2))
        } catch (err) {
          noteFailure(err, setError, onLost)
          setResult(null)
        } finally {
          setPending(false)
        }
      }}
    >
      <div>
        <h3 className="text-sm font-semibold text-[#f7f6f2]">{resource.name}</h3>
        <p className="mt-1 font-mono text-xs text-[#f7f6f2]">{resource.uri}</p>
        <p className="mt-1 text-sm text-[#f7f6f2]">{resource.description}</p>
        {resource.mimeType ? <p className="mt-1 text-xs text-[#f7f6f2]/70">{resource.mimeType}</p> : null}
      </div>
      {error ? <p className="text-sm text-[#ffc9d2]">{error}</p> : null}
      <Button
        type="submit"
        disabled={pending}
        className="w-fit bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
      >
        {pending ? "읽는 중..." : "읽기"}
      </Button>
      <ResultBlock value={result} />
    </form>
  )
}

export function PromptForm({
  serverId,
  prompt,
  onLost,
}: {
  serverId: string
  prompt: McpPrompt | null
  onLost: (message: string) => void
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  if (!prompt) return <EmptyPick label="프롬프트를 선택하세요." />

  async function run(event: FormEvent) {
    event.preventDefault()
    if (!prompt || pending) return
    const args: Record<string, string> = {}
    for (const argument of prompt.arguments) {
      const value = (values[argument.name] ?? "").trim()
      if (!value && argument.required) {
        setError(`「${argument.name}」 값을 입력하세요.`)
        setResult(null)
        return
      }
      if (value) args[argument.name] = value
    }
    setPending(true)
    setError(null)
    try {
      setResult(JSON.stringify(await getServerPrompt(serverId, prompt.name, args), null, 2))
    } catch (err) {
      noteFailure(err, setError, onLost)
      setResult(null)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={run} className="flex flex-col gap-3 px-4 py-4">
      <div>
        <h3 className="font-mono text-sm font-semibold text-[#f7f6f2]">{prompt.name}</h3>
        <p className="mt-1 text-sm text-[#f7f6f2]">{prompt.description}</p>
      </div>
      {prompt.arguments.map((argument) => (
        <Field
          key={argument.name}
          label={argument.required ? `${argument.name} *` : argument.name}
          htmlFor={`prompt-${prompt.name}-${argument.name}`}
          hint={argument.description}
        >
          <InspectorTextarea
            id={`prompt-${prompt.name}-${argument.name}`}
            value={values[argument.name] ?? ""}
            onChange={(event) =>
              setValues((current) => ({ ...current, [argument.name]: event.target.value }))
            }
          />
        </Field>
      ))}
      {error ? <p className="text-sm text-[#ffc9d2]">{error}</p> : null}
      <Button
        type="submit"
        disabled={pending}
        className="w-fit bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
      >
        {pending ? "가져오는 중..." : "가져오기"}
      </Button>
      <ResultBlock value={result} />
    </form>
  )
}

function noteFailure(
  error: unknown,
  setError: (message: string) => void,
  onLost: (message: string) => void
) {
  const message = error instanceof Error ? error.message : "요청에 실패했습니다."
  setError(message)
  if (error instanceof McpApiError && error.code === "session_lost") onLost(message)
}

function ResultBlock({ value }: { value: string | null }) {
  if (!value) return null
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-medium text-[#f7f6f2]">결과</p>
      <pre className="purin-assistant-bubble overflow-x-auto rounded-2xl p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {value}
      </pre>
    </div>
  )
}

function EmptyPick({ label }: { label: string }) {
  return <p className="px-4 py-8 text-sm text-[#f7f6f2]">{label}</p>
}

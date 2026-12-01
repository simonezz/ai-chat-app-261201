"use client"

import { useId } from "react"
import { cn } from "cn"

import { Field, InspectorInput, InspectorTextarea } from "@/components/inspector/field"
import type { McpServerDraft, McpTransport } from "@/types/mcp"

const transports: { value: McpTransport; label: string }[] = [
  { value: "stdio", label: "STDIO" },
  { value: "http", label: "Streamable HTTP" },
]

export function ServerFields({
  value,
  onChange,
}: {
  value: McpServerDraft
  onChange: (value: McpServerDraft) => void
}) {
  const uid = useId()

  function patch(partial: Partial<McpServerDraft>) {
    onChange({ ...value, ...partial })
  }

  return (
    <div className="flex flex-col gap-2">
      <Field label="이름" htmlFor={`${uid}-name`}>
        <InspectorInput
          id={`${uid}-name`}
          value={value.name}
          placeholder="filesystem"
          onChange={(event) => patch({ name: event.target.value })}
        />
      </Field>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-[#f7f6f2]">연결 방식</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#102820] p-1">
          {transports.map((item) => {
            const active = value.transport === item.value
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => patch({ transport: item.value })}
                className={cn(
                  "rounded-lg px-2 py-1.5 text-xs font-semibold text-[#f7f6f2]",
                  active ? "bg-[var(--purin-beret)]" : "hover:bg-[var(--purin-butter)]"
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </fieldset>

      {value.transport === "stdio" ? (
        <>
          <Field label="명령" htmlFor={`${uid}-command`}>
            <InspectorInput
              id={`${uid}-command`}
              value={value.command}
              placeholder="npx"
              onChange={(event) => patch({ command: event.target.value })}
            />
          </Field>
          <Field label="인자" htmlFor={`${uid}-args`} hint="한 줄에 하나씩">
            <InspectorTextarea
              id={`${uid}-args`}
              value={value.argsText}
              placeholder={"-y\n@modelcontextprotocol/server-filesystem"}
              onChange={(event) => patch({ argsText: event.target.value })}
            />
          </Field>
          <Field label="환경 변수" htmlFor={`${uid}-env`} hint="KEY=VALUE">
            <InspectorTextarea
              id={`${uid}-env`}
              value={value.envText}
              placeholder="API_TOKEN=secret"
              onChange={(event) => patch({ envText: event.target.value })}
            />
          </Field>
        </>
      ) : (
        <>
          <Field label="URL" htmlFor={`${uid}-url`}>
            <InspectorInput
              id={`${uid}-url`}
              value={value.url}
              placeholder="http://127.0.0.1:3001/mcp"
              onChange={(event) => patch({ url: event.target.value })}
            />
          </Field>
          <Field label="헤더" htmlFor={`${uid}-headers`} hint="이름: 값">
            <InspectorTextarea
              id={`${uid}-headers`}
              value={value.headersText}
              placeholder="Authorization: Bearer token"
              onChange={(event) => patch({ headersText: event.target.value })}
            />
          </Field>
        </>
      )}
    </div>
  )
}

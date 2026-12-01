import type { ChatToolCall } from "@/types/chat"

const STATUS_LABEL = {
  running: "실행 중",
  done: "완료",
  error: "오류",
} as const

export function ToolCard({ call }: { call: ChatToolCall }) {
  return (
    <section className="rounded-xl border-[3px] border-[var(--arcade-line)] bg-white px-3 py-2 text-[var(--arcade-ink)]">
      <div className="flex items-center justify-between gap-3 text-xs">
        <p className="min-w-0 truncate font-medium">
          {call.serverName}
          <span className="font-normal text-[var(--arcade-ink)]/70"> · {call.name}</span>
        </p>
        <span className="shrink-0">{STATUS_LABEL[call.status]}</span>
      </div>
      <p className="mt-2 text-[11px] text-[var(--arcade-ink)]/70">매개변수</p>
      <pre className="mt-1 max-h-40 overflow-auto text-xs leading-relaxed whitespace-pre-wrap">
        {JSON.stringify(call.args, null, 2)}
      </pre>
      {call.images?.length ? (
        <div className="mt-2 flex flex-col gap-2">
          {call.images.map((image, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={index}
              src={image.dataUrl}
              alt="도구가 만든 이미지"
              className="max-h-72 w-full rounded-lg object-contain"
            />
          ))}
        </div>
      ) : null}
      {call.result ? (
        <>
          <p className="mt-2 text-[11px] text-[var(--arcade-ink)]/70">결과</p>
          <pre className="mt-1 max-h-48 overflow-auto text-xs leading-relaxed whitespace-pre-wrap">
            {call.result}
          </pre>
        </>
      ) : null}
    </section>
  )
}

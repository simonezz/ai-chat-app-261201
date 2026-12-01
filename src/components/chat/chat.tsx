"use client"

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react"
import Link from "next/link"
import {
  Cable,
  Eraser,
  ImagePlus,
  LoaderCircle,
  PanelLeft,
  PanelLeftClose,
  SendHorizontal,
  X,
} from "lucide-react"

import { AccountMenu } from "@/components/auth/account-menu"
import { MessageBubble } from "@/components/chat/message-bubble"
import { PurinFace } from "@/components/chat/purin-face"
import { SessionSidebar } from "@/components/chat/session-sidebar"
import { WaterBalloons } from "@/components/chat/water-balloons"
import { Button, buttonVariants } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/hooks/use-auth"
import { flushChatPersist, useChatSessions } from "@/hooks/use-chat-sessions"
import { useInspectorStore } from "@/hooks/use-inspector-store"
import { applyChatEvent, readChatStream } from "@/lib/chat-stream"
import { authHeader } from "@/lib/supabase/session"
import { fileToAttachment } from "@/lib/image"
import type { ChatAttachment, ChatMessage } from "@/types/chat"
import { cn } from "cn"

const MAX_ATTACHMENTS = 3

export function Chat() {
  const { user } = useAuth()
  const {
    sessions,
    activeSession,
    messages,
    setActiveSession,
    createNewSession,
    deleteSession,
    setMessages,
    clearActiveMessages,
    ready: chatReady,
    error: chatStorageError,
    retry: retryChat,
  } = useChatSessions()
  const {
    servers,
    ready: inspectorReady,
    error: inspectorStorageError,
    retry: retryInspector,
  } = useInspectorStore()
  const storageReady = chatReady && inspectorReady
  const storageError = chatStorageError ?? inspectorStorageError
  const connectedServers = servers.filter((server) => server.connected)

  const [input, setInput] = useState("")
  const [attachments, setAttachments] = useState<ChatAttachment[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function toggleSidebar() {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setDesktopSidebarOpen((open) => !open)
      return
    }
    setMobileSidebarOpen((open) => !open)
  }

  function closeSidebar() {
    setDesktopSidebarOpen(false)
    setMobileSidebarOpen(false)
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isStreaming])

  function resetComposer() {
    setInput("")
    setAttachments([])
    setError(null)
  }

  function selectSession(sessionId: string) {
    setActiveSession(sessionId)
    resetComposer()
  }

  function startNewSession() {
    createNewSession()
    resetComposer()
  }

  async function handleSubmit(event?: FormEvent) {
    event?.preventDefault()

    const content = input.trim()
    if ((!content && attachments.length === 0) || isStreaming) return

    setError(null)
    setInput("")
    const pendingAttachments = attachments
    setAttachments([])

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
      createdAt: Date.now(),
      attachments: pendingAttachments.length ? pendingAttachments : undefined,
    }
    const assistantMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
    }

    const nextMessages = [...messages, userMessage, assistantMessage]

    try {
      setMessages(nextMessages)
      setIsStreaming(true)

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({
          messages: nextMessages
            .filter((message) => message.id !== assistantMessage.id)
            .map(({ role, content: text, attachments: files }) => ({
              role,
              content: text,
              attachments: files?.map(({ mimeType, dataUrl }) => ({
                mimeType,
                dataUrl,
              })),
            })),
          servers: connectedServers.map(
            ({ id, name, transport, command, argsText, envText, url, headersText }) => ({
              id,
              name,
              transport,
              command,
              argsText,
              envText,
              url,
              headersText,
            })
          ),
        }),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(data?.error ?? "요청에 실패했습니다.")
      }

      if (!response.body) throw new Error("스트림을 읽을 수 없습니다.")

      let received = false
      let failedMessage = ""
      await readChatStream(response.body, (event) => {
        if (event.type === "error") {
          failedMessage = event.message
          setError(event.message)
          return
        }
        received = true
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantMessage.id ? applyChatEvent(message, event) : message
          )
        )
      })

      if (failedMessage && !received) {
        setMessages((prev) => prev.filter((message) => message.id !== assistantMessage.id))
        setInput(content)
        setAttachments(pendingAttachments)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "알 수 없는 오류"
      setError(message)
      setMessages((prev) =>
        prev.filter((message) => message.id !== assistantMessage.id)
      )
      setInput(content)
      setAttachments(pendingAttachments)
    } finally {
      setIsStreaming(false)
      void flushChatPersist()
    }
  }

  function handleClear() {
    if (isStreaming) return
    clearActiveMessages()
    setAttachments([])
    setError(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      void handleSubmit()
    }
  }

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (!files.length) return

    const remaining = MAX_ATTACHMENTS - attachments.length
    if (remaining <= 0) {
      setError(`이미지는 최대 ${MAX_ATTACHMENTS}장까지 첨부할 수 있습니다.`)
      return
    }

    try {
      const next = await Promise.all(
        files.slice(0, remaining).map((file) => fileToAttachment(file))
      )
      setAttachments((prev) => [...prev, ...next])
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "이미지 첨부에 실패했습니다.")
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((item) => item.id !== id))
  }

  function retryStorage() {
    if (!chatReady || chatStorageError) retryChat()
    if (!inspectorReady || inspectorStorageError) retryInspector()
  }

  if (!storageReady) {
    return (
      <div className="arcade-chat relative flex h-dvh flex-col items-center justify-center gap-3 px-6 text-center text-sm">
        <WaterBalloons variant="sky" />
        {storageError ? (
          <>
            <p>{storageError}</p>
            <Button type="button" onClick={retryStorage}>
              다시 시도
            </Button>
          </>
        ) : (
          "콩순이 채팅 불러오는 중..."
        )}
      </div>
    )
  }

  return (
    <div className="arcade-chat relative flex h-dvh w-full flex-col">
    <WaterBalloons variant="sky" />
    <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-2 py-2 sm:px-4 sm:py-3">
      <div className="purin-shell relative flex min-h-0 flex-1 overflow-hidden rounded-[1.75rem]">
        {desktopSidebarOpen ? (
          <div className="hidden h-full md:block">
            <SessionSidebar
              sessions={sessions}
              activeSessionId={activeSession?.id}
              onSelect={selectSession}
              onCreate={startNewSession}
              onDelete={deleteSession}
              onClose={closeSidebar}
              disabled={isStreaming}
            />
          </div>
        ) : null}

        {mobileSidebarOpen ? (
          <div className="absolute inset-0 z-30 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-[rgb(28_58_42_/_40%)]"
              aria-label="메뉴 닫기"
              onClick={closeSidebar}
            />
            <div className="relative h-full w-64 shadow-xl">
              <SessionSidebar
                sessions={sessions}
                activeSessionId={activeSession?.id}
                onSelect={(id) => {
                  selectSession(id)
                  setMobileSidebarOpen(false)
                }}
                onCreate={() => {
                  startNewSession()
                  setMobileSidebarOpen(false)
                }}
                onDelete={deleteSession}
                onClose={closeSidebar}
                disabled={isStreaming}
              />
            </div>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="purin-header flex items-center justify-between gap-3 px-3 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleSidebar}
                aria-label="대화 목록 열기/닫기"
                className="text-[var(--purin-beret)] hover:bg-[var(--purin-butter)]"
              >
                <span className="md:hidden">
                  {mobileSidebarOpen ? <PanelLeftClose /> : <PanelLeft />}
                </span>
                <span className="hidden md:inline-flex">
                  {desktopSidebarOpen ? <PanelLeftClose /> : <PanelLeft />}
                </span>
              </Button>
              <PurinFace className="size-11 shrink-0" />
              <div className="min-w-0">
                <h1 className="arcade-title truncate text-base font-semibold tracking-tight">
                  {activeSession?.title || "콩순이"}
                </h1>
                <p className="text-xs text-white">
                  {connectedServers.length
                    ? `연결된 MCP: ${connectedServers.map((server) => server.name || server.id).join(", ")}`
                    : "콩순이와 함께하는 달콤한 대화"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <AccountMenu
                email={user?.email ?? ""}
                className="text-[var(--purin-beret)] hover:bg-[var(--purin-butter)]"
              />
              <Link
                href="/inspector"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "text-[var(--purin-beret)] hover:bg-[var(--purin-butter)]"
                )}
              >
                <Cable />
                <span className="hidden sm:inline">인스펙터</span>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClear}
                disabled={isStreaming || messages.length === 0}
                className="text-[var(--purin-beret)] hover:bg-[var(--purin-butter)]"
              >
                <Eraser />
                <span className="hidden sm:inline">초기화</span>
              </Button>
            </div>
          </header>

          <div className="relative min-h-0 flex-1">
            <WaterBalloons variant="pane" />
            <div className="absolute inset-0 z-10 overflow-y-auto">
            <div className="flex flex-col gap-4 px-4 py-6">
              {messages.length === 0 ? (
                <div className="purin-empty rounded-2xl px-4 py-10 text-center">
                  <PurinFace className="mx-auto mb-3 size-16" />
                  <p className="text-sm font-semibold text-[var(--arcade-ink)]">
                    콩순이가 기다리고 있어요
                  </p>
                  <p className="mt-1 text-sm text-[var(--arcade-ink)]">
                    사진도 첨부해서 질문할 수 있어요. 대화는 왼쪽 목록에 저장됩니다.
                  </p>
                </div>
              ) : (
                messages.map((message, index) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    pending={isStreaming && index === messages.length - 1}
                  />
                ))
              )}
              <div ref={bottomRef} />
            </div>
            </div>
          </div>

          <div className="purin-composer px-3 py-3 sm:px-4">
            {storageError ? (
              <div className="mb-2 flex items-center justify-between gap-2 text-sm text-destructive">
                <p>{storageError}</p>
                <Button type="button" variant="outline" size="sm" onClick={retryStorage}>
                  다시 시도
                </Button>
              </div>
            ) : null}

            {error ? (
              <p className="mb-2 text-sm text-destructive">{error}</p>
            ) : null}

            {attachments.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachments.map((file) => (
                  <div key={file.id} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={file.dataUrl}
                      alt={file.name}
                      className="h-16 w-16 rounded-xl border border-[var(--purin-caramel)] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeAttachment(file.id)}
                      className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-[var(--purin-beret)] text-white"
                      aria-label="첨부 삭제"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleFilesSelected}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={isStreaming || attachments.length >= MAX_ATTACHMENTS}
                onClick={() => fileInputRef.current?.click()}
                aria-label="사진 첨부"
                className="size-10 rounded-full border-[3px] border-[var(--arcade-line)] bg-white text-[var(--arcade-ink)] shadow-[0_3px_0_#16407a]"
              >
                <ImagePlus />
              </Button>
              <Textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="콩순이에게 말해보세요... (사진 첨부 가능)"
                disabled={isStreaming}
                className="min-h-12 max-h-40 resize-none rounded-2xl border-[3px] border-[var(--arcade-line)] bg-white text-[var(--arcade-ink)] focus-visible:ring-[var(--arcade-yellow)]"
                rows={1}
              />
              <Button
                type="submit"
                size="icon"
                disabled={
                  isStreaming || (!input.trim() && attachments.length === 0)
                }
                aria-label="메시지 보내기"
                className="size-10 rounded-full border-[3px] border-[var(--arcade-line)] bg-[var(--arcade-yellow)] text-[var(--arcade-ink)] shadow-[0_3px_0_#16407a] hover:bg-[var(--purin-beret-deep)]"
              >
                {isStreaming ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <SendHorizontal />
                )}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
    </div>
  )
}

import { sampleServers } from "@/lib/mcp-config"
import {
  clearLocalInspector,
  readLocalInspector,
  type InspectorStore,
} from "@/lib/mcp-storage"
import { fail, patchPreferences } from "@/lib/supabase/db"
import { getSupabase } from "@/lib/supabase/client"
import { ensureAnonymousSession } from "@/lib/supabase/session"
import type { McpServer, McpTransport } from "@/types/mcp"

type ServerRow = {
  id: string
  name: string
  transport: McpTransport
  command: string
  args_text: string
  env_text: string
  url: string
  headers_text: string
  connected: boolean
  position: number
}

type PrefRow = {
  selected_server_id: string | null
  inspector_ready: boolean
}

const samples: InspectorStore = {
  servers: sampleServers,
  selectedId: sampleServers[0]?.id ?? null,
}

export async function loadInspector(): Promise<InspectorStore> {
  const userId = await ensureAnonymousSession()
  const remote = await fetchInspector(userId)
  const local = readLocalInspector()

  if (remote.ready) {
    clearLocalInspector()
    return remote.store
  }
  if (local) {
    await writeInspector(userId, local)
    clearLocalInspector()
    return local
  }
  if (remote.store.servers.length) return remote.store
  return samples
}

export async function reloadInspector(): Promise<InspectorStore | null> {
  const userId = await ensureAnonymousSession()
  const remote = await fetchInspector(userId)
  if (!remote.ready && !remote.store.servers.length) return null
  return remote.store
}

export async function saveInspector(store: InspectorStore) {
  const userId = await ensureAnonymousSession()
  await writeInspector(userId, store)
}

async function fetchInspector(userId: string) {
  const serversResult = await getSupabase()
    .from("mcp_servers")
    .select("id, name, transport, command, args_text, env_text, url, headers_text, connected, position")
    .eq("user_id", userId)
    .order("position", { ascending: true })
  fail(serversResult.error, "서버 설정을 불러오지 못했습니다.")

  const prefs = await getSupabase()
    .from("user_preferences")
    .select("selected_server_id, inspector_ready")
    .eq("user_id", userId)
    .maybeSingle()
  fail(prefs.error, "서버 설정을 불러오지 못했습니다.")

  const pref = prefs.data as PrefRow | null
  const servers = ((serversResult.data ?? []) as ServerRow[]).map(toServer)
  const selected = pref?.selected_server_id
  return {
    ready: Boolean(pref?.inspector_ready),
    store: {
      servers,
      selectedId: servers.some((server) => server.id === selected)
        ? (selected ?? null)
        : (servers[0]?.id ?? null),
    } satisfies InspectorStore,
  }
}

async function writeInspector(userId: string, store: InspectorStore) {
  const existing = await getSupabase().from("mcp_servers").select("id").eq("user_id", userId)
  fail(existing.error, "서버 설정을 저장하지 못했습니다.")

  const keep = new Set(store.servers.map((server) => server.id))
  const removed = ((existing.data ?? []) as { id: string }[])
    .map((row) => row.id)
    .filter((id) => !keep.has(id))
  if (removed.length) {
    const deleted = await getSupabase()
      .from("mcp_servers")
      .delete()
      .eq("user_id", userId)
      .in("id", removed)
    fail(deleted.error, "서버 설정을 저장하지 못했습니다.")
  }

  if (store.servers.length) {
    const saved = await getSupabase()
      .from("mcp_servers")
      .upsert(
        store.servers.map((server, position) => ({
          user_id: userId,
          id: server.id,
          name: server.name,
          transport: server.transport,
          command: server.command,
          args_text: server.argsText,
          env_text: server.envText,
          url: server.url,
          headers_text: server.headersText,
          connected: server.connected,
          position,
        })),
        { onConflict: "user_id,id" }
      )
    fail(saved.error, "서버 설정을 저장하지 못했습니다.")
  }

  const selectedId = store.servers.some((server) => server.id === store.selectedId)
    ? store.selectedId
    : null
  await patchPreferences(userId, {
    selected_server_id: selectedId,
    inspector_ready: true,
  })
}

function toServer(row: ServerRow): McpServer {
  return {
    id: row.id,
    name: row.name,
    transport: row.transport,
    command: row.command,
    argsText: row.args_text,
    envText: row.env_text,
    url: row.url,
    headersText: row.headers_text,
    connected: row.connected,
  }
}

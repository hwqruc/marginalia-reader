import type { Mode, Note, Paper, Settings } from './types'

async function request(path: string, init?: RequestInit) {
  const response = await fetch('/api' + path, {
    ...init, headers: { 'X-Marginalia': 'local', ...init?.headers },
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}))
    throw new Error(detail.detail || String(response.status))
  }
  return response
}

export async function json<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await request(path, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  return response.json()
}

type Metadata = Pick<Paper, 'title' | 'author' | 'year' | 'doi' | 'folder' | 'tags' | 'pages' | 'filename'>

export const api = {
  papers: () => json<Paper[]>('/papers'),
  folders: () => json<string[]>('/folders'),
  createFolder: (path: string) => json<string[]>('/folders','POST',{path}),
  patch: (id: string, patch: Partial<Paper>) => json<Paper>('/papers/' + id, 'PATCH', patch),
  async upload(file: File, metadata: Metadata): Promise<Paper & {alreadySaved: boolean}> {
    const header = JSON.stringify(metadata).replace(/[^\x20-\x7e]/g,
      (letter) => '\\u' + letter.charCodeAt(0).toString(16).padStart(4, '0'))
    const response = await request('/papers', {
      method: 'POST', body: file, headers: { 'Content-Type': 'application/pdf', 'X-Paper-Metadata': header },
    })
    return response.json()
  },
  notes: (id: string) => json<Note[]>(`/papers/${id}/notes`),
  saveNote: (paper: string, note: Note) => {
    const data = {...note}
    delete data.anchor_id
    return json<Note>(`/papers/${paper}/notes/${note.id}`, 'PUT', data)
  },
  deleteNote: (paper: string, note: string) => json(`/papers/${paper}/notes/${note}`, 'DELETE'),
  settings: () => json<Settings>('/settings'),
  saveSettings: (settings: Settings & {key?: string; remember?: boolean}) => {
    const data: Partial<Settings> & {key?: string; remember?: boolean} = {...settings}
    delete data.hasKey
    delete data.canRemember
    delete data.keySaved
    return json<Settings>('/settings', 'PUT', data)
  },
}

export type StreamEvent = {text?: string; done?: boolean; error?: string; status?: number; cached?: boolean; result?:unknown; usage?:{total_tokens?:number; prompt_tokens?:number; completion_tokens?:number;cost?:number;currency?:string}}
type AiRequest = {text: string; title: string; context: string; mode?: Mode; refresh?: boolean}

export async function translate(
  body: AiRequest | null, signal: AbortSignal, update: (part: StreamEvent) => void,
) {
  return stream(body ? '/translate' : '/model/test', body ?? {}, signal, update)
}

export async function stream(path:string, body:unknown, signal:AbortSignal, update:(event:StreamEvent)=>void) {
  const response = await request(path, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  if (!response.body) throw new Error('Empty response')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let complete = false
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line) continue
        const event: StreamEvent = JSON.parse(line)
        if (event.error) throw new Error(event.status ? String(event.status) : event.error)
        update(event)
        complete ||= Boolean(event.done)
      }
    }
    if (!complete) throw new Error('Incomplete response')
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

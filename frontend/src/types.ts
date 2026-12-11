export type Color = 'yellow' | 'green' | 'blue' | 'red' | 'purple'
export const colors: Color[] = ['yellow', 'green', 'blue', 'red', 'purple']
export type Rect = {x: number; y: number; w: number; h: number}
export type Segment = { page: number; rects: Rect[]; quote: string }
export type Capture = { segments: Segment[]; text: string; box: DOMRect; context: string; mode?: Mode }

export interface Note extends Segment {
  anchor_id?: string | null
  id: string
  color: Color
  mark: 'highlight' | 'underline'
  text: string
  source: 'user' | 'ai'
  collapsed: boolean
  created: string
  updated: string
}

export interface Paper {
  id: string; title: string; author: string; year: string; doi: string
  folder: string; tags: string[]; filename: string; favorite: boolean
  page: number; offset: number; pages: number; opened: string; added: string
  status: 'unread' | 'reading' | 'finished'
}

export type Lang = 'en' | 'zh'
export type Mode = 'academic' | 'literal' | 'plain' | 'term' | 'logic' | 'method' | 'formula'
  | 'algorithm' | 'background' | 'evidence' | 'critique'

export type Provider = 'off' | 'openai' | 'deepseek' | 'kimi' | 'qwen' | 'doubao' | 'custom'
export interface Settings {
  language: Lang; target: string; theme: 'light' | 'warm' | 'dark'; auto: boolean
  style: 'academic' | 'literal' | 'plain'; base: string; model: string; temperature: number
  tokens: number; timeout: number; prompt: string; hasKey: boolean
  ai_route:'byok'|'chatgpt'; plan_model:string
  copilot_model:string;smart_model:string
  map_model: string; question_model: string; evidence_model: string
  provider: Provider; canRemember: boolean; keySaved: boolean
}

export const defaults: Settings = {
  language: 'en', target: 'Simplified Chinese', theme: 'light', auto: true, style: 'academic',
  base: '', model: '', ai_route:'byok',plan_model:'', copilot_model:'',smart_model:'',map_model:'', question_model:'', evidence_model:'', temperature: 0.2, tokens: 1800, timeout: 35, prompt: '', hasKey: false, provider:'off', canRemember:false, keySaved:false,
}

export function modelReady(settings: Settings) {
  if(settings.ai_route==='chatgpt')return Boolean(settings.plan_model)
  return Boolean(settings.base && settings.model && (settings.hasKey || settings.provider === 'custom'))
}

import { useEffect, useRef, useState } from 'react'
import { Check, FlaskConical, KeyRound } from 'lucide-react'
import type { Note, Paper, Provider, Settings } from './types'
import { colors } from './types'
import type { T } from './i18n'
import { translate } from './api'
import { Dialog } from './UI'
import ChatGPTAccount from './intelligence/ChatGPTAccount'
import { knowledgeText } from './knowledge/strings'

export function Preferences({ settings, save, close, t }:
  {settings: Settings; save: (settings:Settings & {key?:string;remember?:boolean}) => Promise<void>; close: () => void; t: T}) {
  const [draft, setDraft] = useState(settings)
  const k = knowledgeText(settings.language)
  const [key, setKey] = useState<string>()
  const [remember, setRemember] = useState(settings.canRemember)
  const [advanced, setAdvanced] = useState(settings.provider === 'custom')
  const sameProfile = draft.provider === settings.provider && (draft.provider !== 'custom' || draft.base === settings.base)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function commit(probe: boolean) {
    setStatus('')
    setBusy(true)
    controller.current = new AbortController()
    try {
      await save({...draft, key, remember})
      setKey(undefined)
      if (probe) {
        await translate(null, controller.current.signal, () => {})
        setStatus(t('connected'))
      } else close()
    } catch (error) {
      if (!controller.current.signal.aborted) {
        const detail = error instanceof Error ? error.message : ''
        setStatus(t(probe ? 'failed' : 'unsaved') + (detail ? ' ' + detail : ''))
      }
    } finally {
      setBusy(false)
    }
  }

  return <Dialog title={t('settings')} closeLabel={t('close')} close={close}>
    <form onSubmit={(event) => {event.preventDefault(); void commit(false)}}>
      <div className="form-grid">
        <label>{t('language')}<select value={draft.language} onChange={(event) => setDraft({...draft, language:event.target.value as Settings['language']})}>
          <option value="en">English</option><option value="zh">简体中文</option>
        </select></label>
        <label>{t('theme')}<select value={draft.theme} onChange={(event) => setDraft({...draft, theme:event.target.value as Settings['theme']})}>
          {(['light','warm','dark'] as const).map((theme) => <option key={theme} value={theme}>{t(theme)}</option>)}
        </select></label>
        <label>{t('target')}<input value={draft.target} required maxLength={100} onChange={(event) => setDraft({...draft, target:event.target.value})}/></label>
        <label>{t('style')}<select value={draft.style} onChange={(event) => setDraft({...draft, style:event.target.value as Settings['style']})}>
          {(['academic','literal','plain'] as const).map((style) => <option key={style} value={style}>{t(style)}</option>)}
        </select></label>
      </div>
      <label className="checkbox"><input type="checkbox" checked={draft.auto} onChange={(event) => setDraft({...draft, auto:event.target.checked})}/>{t('auto')}</label>
      <ChatGPTAccount draft={draft} change={setDraft} t={t}/>
      <div className="setting-section"><KeyRound size={16}/>{t('provider')}</div>
      <label>{t('provider')}<select value={draft.provider} onChange={(event) => {
        const provider = event.target.value as Provider
        const original = provider === settings.provider
        setDraft({...draft, provider, base:original ? settings.base : '', model:original ? settings.model : ''})
        setKey(undefined)
        setAdvanced(provider === 'custom'||provider==='qwen')
      }}>
        <option value="off">{t('disableAI')}</option><option value="openai">OpenAI</option>
        <option value="deepseek">DeepSeek</option><option value="kimi">Kimi / Moonshot</option>
        <option value="qwen">Qwen / 通义千问</option><option value="doubao">Doubao / 豆包</option>
        <option value="custom">{t('customProvider')}</option>
      </select></label>
      {draft.provider !== 'off' && <>
        <label>{t('apiKey')}<input type="password" autoComplete="off" value={key ?? ''}
          placeholder={sameProfile && settings.hasKey && key === undefined ? '••••••••' : ''}
          onChange={(event) => setKey(event.target.value)}/></label>
        {sameProfile && settings.keySaved && key === undefined && <p className="privacy">{t('savedKey')}</p>}
        {sameProfile && settings.hasKey && <button type="button" className="text-action" onClick={() => setKey('')}>
          {key === '' ? <Check size={14}/> : <KeyRound size={14}/>} {t('removeKey')}</button>}
        {settings.canRemember ? <label className="checkbox"><input type="checkbox" checked={remember}
          onChange={(event) => setRemember(event.target.checked)}/>{t('rememberKey')}</label>
          : <p className="privacy">{t('sessionOnly')}</p>}
        <details open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)}>
          <summary>{t('advanced')}</summary>
          <div className="form-grid advanced-fields">
            {(draft.provider === 'custom'||draft.provider==='qwen') && <label className="full">{t('base')}<input type="url"
              placeholder="http://localhost:11434/v1" value={draft.base}
              onChange={(event) => setDraft({...draft,base:event.target.value})}/></label>}
            <label>{t('model')}<input value={draft.model} placeholder={t('defaultModel')}
              onChange={(event) => setDraft({...draft,model:event.target.value})}/></label>
            {(['map_model','question_model','evidence_model','copilot_model','smart_model'] as const).map((field,index)=>
              <label key={field}>{[k('map'),k('questions'),k('evidence'),'Research Copilot','Smart Read'][index]}
                <input maxLength={200} value={draft[field]} placeholder={t('defaultModel')}
                  onChange={event=>setDraft({...draft,[field]:event.target.value})}/></label>)}
            {(['temperature','tokens','timeout'] as const).map((field, index) => <label key={field}>
              {t(field)}<input type="number" min={[0,32,3][index]} max={[2,16000,120][index]}
                step={index ? 1 : 0.1} value={draft[field]} onChange={(event) => setDraft({...draft,[field]:Number(event.target.value)})}/></label>)}
            <label className="full">{t('prompt')}<textarea maxLength={3000} rows={2} value={draft.prompt}
              onChange={(event) => setDraft({...draft,prompt:event.target.value})}/></label>
          </div>
        </details>
        <p className="privacy">{t('providerPrivacy')}</p>
      </>}
      {status && <p role="status">{status}</p>}
      <footer className="form-actions">
        <button className="secondary" type="button" disabled={busy || (draft.ai_route!=='chatgpt' && (draft.provider === 'off' || (draft.provider === 'custom' && (!draft.base || !draft.model)) || (draft.provider==='qwen'&&!draft.base)))}
          onClick={() => void commit(true)}><FlaskConical size={15}/>{t('connect')}</button>
        <button className="primary" disabled={busy}>{t(busy ? 'saving' : 'save')}</button>
      </footer>
    </form>
  </Dialog>
}

export function PaperDetails({ paper, save, close, t }:
  {paper:Paper; save:(patch:Partial<Paper>)=>Promise<void>; close:()=>void; t:T}) {
  const [draft, setDraft] = useState(paper)
  const [tags, setTags] = useState(paper.tags.join(', '))
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  return <Dialog title={t('details')} closeLabel={t('close')} close={close}>
    <form onSubmit={(event) => {
      event.preventDefault()
      const {title,author,year,doi,folder,status} = draft
      setBusy(true)
      void save({title,author,year,doi,folder,status,tags:tags.split(/[,，]/).map((item) => item.trim()).filter(Boolean)})
        .then(close).catch(() => setError(true)).finally(() => setBusy(false))
    }}>
      <div className="form-grid">
        {(['title','author','year','doi','folder'] as const).map((field) =>
          <label key={field} className={field === 'title' ? 'full' : ''}>{t(field)}
            <input value={draft[field]} required={field === 'title'} onChange={(event) => setDraft({...draft,[field]:event.target.value})}/></label>)}
        <label>{t('status')}<select value={draft.status} onChange={(event) => setDraft({...draft,status:event.target.value as Paper['status']})}>
          {(['unread','reading','finished'] as const).map((status) => <option key={status} value={status}>{t(status)}</option>)}
        </select></label>
        <label className="full">{t('tags')}<input value={tags} onChange={(event) => setTags(event.target.value)}/></label>
      </div>
      {error && <p className="error" role="alert">{t('unsaved')}</p>}
      <footer className="form-actions"><button className="primary" disabled={busy}>{t('save')}</button></footer>
    </form>
  </Dialog>
}

export function NoteEditor({ note, t, save, remove, close }:
  {note:Note; t:T; save:(note:Note)=>Promise<void>; remove?:()=>void; close:()=>void}) {
  const [draft, setDraft] = useState(note)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  return <Dialog title={t(note.created ? 'edit' : note.page === 0 ? 'paperNote' : 'newNote')}
    closeLabel={t('close')} close={close}>
    <form onSubmit={(event) => {
      event.preventDefault()
      setBusy(true)
      void save(draft).then(close).catch(() => setError(true)).finally(() => setBusy(false))
    }}>
      {draft.quote && <blockquote>{draft.quote}</blockquote>}
      <label>{t('markdown')}<textarea autoFocus placeholder={t('notePlaceholder')} rows={6} maxLength={30000}
        value={draft.text} onChange={(event) => setDraft({...draft,text:event.target.value})}/></label>
      <div className="note-form-row">
        <div className="swatches" aria-label={t('marks')}>{colors.map((color) => <button type="button" key={color}
          title={t(color)} aria-label={t(color)} aria-pressed={draft.color===color} data-color={color}
          onClick={() => setDraft({...draft,color})}/>)}</div>
        <select aria-label={t('highlight')} value={draft.mark}
          onChange={(event) => setDraft({...draft,mark:event.target.value as Note['mark']})}>
          <option value="highlight">{t('highlight')}</option><option value="underline">{t('underline')}</option>
        </select>
      </div>
      {error && <p className="error" role="alert">{t('unsaved')}</p>}
      <footer className="form-actions">
        {remove && <button type="button" className="danger" onClick={remove}>{t('delete')}</button>}
        <button className="primary" disabled={busy || (!draft.text.trim() && draft.page === 0)}>{t('save')}</button>
      </footer>
    </form>
  </Dialog>
}


export function FolderEditor({parent, t, save, close}:
  {parent:string; t:T; save:(path:string)=>Promise<void>; close:()=>void}) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const path = [parent,name.trim()].filter(Boolean).join('/')
  return <Dialog title={t('newFolder')} closeLabel={t('close')} close={close}>
    <form onSubmit={(event) => {
      event.preventDefault()
      setBusy(true)
      void save(path).then(close).catch(() => setError(true)).finally(() => setBusy(false))
    }}>
      {parent && <p className="privacy">{parent}</p>}
      <label>{t('folderName')}<input autoFocus required maxLength={100} value={name}
        onChange={(event) => setName(event.target.value)}/></label>
      {error && <p className="error" role="alert">{t('folderError')}</p>}
      <footer className="form-actions"><button className="primary" disabled={busy || !name.trim()}>{t('create')}</button></footer>
    </form>
  </Dialog>
}

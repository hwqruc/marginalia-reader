import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, AudioLines, BookmarkPlus, Copy, GripVertical, Highlighter, Languages, LoaderCircle, Pin, PinOff,
  RotateCcw, ScanText, Settings2, StickyNote, Underline, X } from 'lucide-react'
import { translate } from './api'
import { placePopover } from './pdf'
import { colors, modelReady, type Capture, type Color, type Mode, type Settings } from './types'
import { copy, IconButton } from './UI'
import type { CaptureKind } from './knowledge/types'
import type { K } from './knowledge/strings'
import type { T } from './i18n'

const actions: Mode[] = ['plain','term','logic','method','formula','algorithm','background','evidence','critique','academic','literal']

export default function Popover({ capture, title, settings, t, pinned, setPinned, close, configure, mark, addNote, toast, priority, k, collect, researchLabel, discuss, idea }:
  {capture: Capture; title: string; settings: Settings; t: T; pinned: boolean; setPinned: (value: boolean) => void;
    close: () => void; configure: () => void; mark: (color: Color, kind: 'highlight' | 'underline') => void;
    addNote: (value?: string) => void; toast: (value: string) => void; priority: Mode; k:K; collect:(kind:CaptureKind, translation?:string)=>void; researchLabel:K; discuss:()=>void; idea:()=>void}) {
  const element = useRef<HTMLElement>(null)
  const hostSize = () => ({width:innerWidth, height:innerHeight})
  const initial = placePopover(capture.box, Math.min(375, innerWidth - 24), 235, hostSize())
  const [position, setPosition] = useState(initial)
  const [dragged, setDragged] = useState(false)
  const [captureMenu,setCaptureMenu] = useState(false)
  const [original, setOriginal] = useState(false)
  const [choice, setChoice] = useState<Color>('yellow')
  const [request, setRequest] = useState<{mode?: Mode; version: number} | null>(
    capture.mode ? {mode:capture.mode, version:0} : settings.auto ? {version:0} : null)
  const [output, setOutput] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const ready = modelReady(settings)
  const label = request?.mode ?? (request ? settings.style : 'academic')

  useLayoutEffect(() => {
    if (!element.current || dragged) return
    const node = element.current
    const move = () => setPosition(placePopover(capture.box, node.offsetWidth, node.offsetHeight, hostSize()))
    move()
    const observer = new ResizeObserver(move)
    observer.observe(node)
    window.addEventListener('resize', move)
    return () => { observer.disconnect(); window.removeEventListener('resize', move) }
  }, [capture, dragged])

  useEffect(() => {
    if (!request || !ready) return
    const controller = new AbortController()
    setPending(true)
    setOutput('')
    setError('')
    const timer = window.setTimeout(() => {
      void translate({ text:capture.text, title, context:capture.context,
        mode:request.mode, refresh:request.version > 0 }, controller.signal,
      (event) => { if (event.text && !controller.signal.aborted) setOutput((value) => value + event.text) })
        .catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message) })
        .finally(() => { if (!controller.signal.aborted) setPending(false) })
    }, request.version ? 0 : 170)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [capture, ready, request, title, settings])

  function run(mode?: Mode, force = false) {
    setRequest((current) => ({mode, version:force ? (current?.version ?? 0) + 1 : 0}))
  }

  return <section className="translation" ref={element} role="dialog" aria-label={t('translate')}
    style={{left:position.x, top:position.y}} data-selection-panel>
    <header>
      <button className="drag-handle" title={t('translate')} aria-label={t('translate')}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.preventDefault()
          const node = event.currentTarget
          node.setPointerCapture(event.pointerId)
          const deltaX = event.clientX - position.x
          const deltaY = event.clientY - position.y
          node.onpointermove = (move) => {
            setDragged(true)
            const width = element.current?.offsetWidth ?? 360
            const height = element.current?.offsetHeight ?? 235
            setPosition({
              x: Math.max(8, Math.min(innerWidth - width - 8, move.clientX - deltaX)),
              y: Math.max(8, Math.min(innerHeight - height - 8, move.clientY - deltaY)),
            })
          }
          node.onlostpointercapture = () => { node.onpointermove = null }
        }}><GripVertical size={15}/></button>
      <Languages size={17}/><strong>{t(label)}</strong>
      <IconButton label={t(pinned ? 'unpin' : 'pin')} aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
        {pinned ? <PinOff/> : <Pin/>}
      </IconButton>
      <IconButton label={t('close')} onClick={close}><X/></IconButton>
    </header>
    <div className="translation-body">
      {original && <blockquote>{capture.text}</blockquote>}
      {!ready && <><p>{t('configure')}</p><button className="text-action" onClick={configure}>
        <Settings2 size={14}/>{t('settings')}<ArrowRight size={14}/></button></>}
      {ready && !request && <p>{t('manual')}</p>}
      {output && <p className="translation-result">{output}</p>}
      {ready && pending && <span className="quiet"><LoaderCircle className="spin" size={15}/>{t('translating')}</span>}
      {error && <p className="error" role="alert">{t('failed')} {/^\d+$/.test(error) && error}</p>}
    </div>
    <div className="translation-actions">
      <IconButton label={t('origin')} aria-pressed={original} onClick={() => setOriginal(!original)}><ScanText/></IconButton>
      <IconButton label={t('copy')} onClick={() => void copy(capture.text).then(() => toast(t('copied'))).catch(() => toast(t('error')))}><Copy/></IconButton>
      <span className="separator"/>
      <IconButton label={t('highlight')} onClick={() => mark(choice,'highlight')}><Highlighter/></IconButton>
      <IconButton label={t('underline')} onClick={() => mark(choice,'underline')}><Underline/></IconButton>
      <IconButton label={t('newNote')} onClick={() => addNote()}><StickyNote/></IconButton>
      <IconButton label={k('capture')} aria-expanded={captureMenu} onClick={()=>setCaptureMenu(!captureMenu)}><BookmarkPlus/></IconButton>
      <div className="swatches" aria-label={t('marks')}>{colors.map((color) =>
        <button key={color} data-color={color} aria-pressed={choice === color} aria-label={t(color)}
          title={t(color)} onClick={() => setChoice(color)}/>)}</div>
    </div>
    {captureMenu && <div className="capture-menu">
      <button onClick={()=>mark(choice,'highlight')}>{t('highlight')}</button>
      <button onClick={()=>addNote()}>{t('newNote')}</button>
      <button onClick={discuss}>{researchLabel('copilot')}</button>
      <button onClick={idea}>{researchLabel('newIdea')}</button>
      <button onClick={()=>collect('node')}>{k('captureNode')}</button>
      <button onClick={()=>collect('question')}>{k('captureQuestion')} <kbd>Q</kbd></button>
      <button onClick={()=>collect('evidence',!pending && !error && ['literal','academic'].includes(label)?output:undefined)}>{k('captureEvidence')}</button>
    </div>}
    {ready && <div className="translation-actions ai-actions">
      <IconButton label={t('translate')} onClick={() => run()}><Languages/></IconButton>
      <IconButton label={t('explain')} onClick={() => run(priority)}><AudioLines/></IconButton>
      <select aria-label={t('explain')} value={request?.mode ?? ''} onChange={(event) => run(event.target.value as Mode || undefined)}>
        <option value="">{t(settings.style)}</option>
        {actions.map((mode) => <option key={mode} value={mode}>{t(mode)}</option>)}
      </select>
      <IconButton label={t('retry')} disabled={!request} onClick={() => run(request?.mode, true)}><RotateCcw/></IconButton>
      <IconButton label={t('copyTranslation')} disabled={!output} onClick={() => void copy(output).then(() => toast(t('copied'))).catch(() => toast(t('error')))}><Copy/></IconButton>
      <IconButton label={t('saveTranslation')} disabled={!output || pending || Boolean(error)} onClick={() => addNote(output)}><StickyNote/></IconButton>
    </div>}
  </section>
}

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { BookOpen, ChevronDown, ChevronUp, Link2, Pencil, Trash2 } from 'lucide-react'
import Markdown from 'react-markdown'
import { TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import 'pdfjs-dist/web/pdf_viewer.css'
import type { T } from './i18n'
import type { Note } from './types'
import { IconButton } from './UI'
import type { Source } from './knowledge/types'

export function NoteEntry({ note, t, selected, edit, remove, collapse, locate, style }:
  {note: Note; t: T; selected: boolean; edit: () => void; remove: () => void;
    collapse: () => void; locate: () => void; style?: CSSProperties}) {
  const [headline, ...other] = note.text.split('\n')
  const name = headline.replace(/^\*\*(.+)\*\*$/, '$1')
  const hasTitle = other.some((line) => line.trim())
  return <article className={`margin-note ${selected ? 'selected-note' : ''}`} style={style}
    data-note={note.id} data-color={note.color}>
    <button className="note-marker" type="button" onClick={locate} aria-label={t('jump')} title={t('jump')} />
    <div className="note-meta"><span>{t(note.source === 'ai' ? 'ai' : 'userNote')}</span>
      <div className="note-tools">
        {note.page > 0 && <IconButton label={t('jump')} onClick={locate}><Link2 /></IconButton>}
        <IconButton label={t('edit')} onClick={edit}><Pencil /></IconButton>
        <IconButton label={t(note.collapsed ? 'expand' : 'collapse')} onClick={collapse}>
          {note.collapsed ? <ChevronDown /> : <ChevronUp />}
        </IconButton>
        <IconButton label={t('delete')} onClick={remove}><Trash2 /></IconButton>
      </div>
    </div>
    {(hasTitle || note.collapsed) && <button className="note-title" onClick={locate}>{name || t('notes')}</button>}
    {!note.collapsed && <div className="note-body" onDoubleClick={edit}>
      <Markdown skipHtml components={{
        a: ({children}) => <span>{children}</span>,
        img: ({alt}) => <span>{alt}</span>,
      }}>{hasTitle ? other.join('\n') : note.text}</Markdown>
    </div>}
  </article>
}

type Visible = (visible: boolean) => void
const observers = new WeakMap<HTMLElement, {
  observer: IntersectionObserver
  handlers: Map<Element, Visible>
}>()

function watchPage(root: HTMLElement, page: HTMLElement, handler: Visible) {
  let entry = observers.get(root)
  if (!entry) {
    const handlers = new Map<Element, Visible>()
    const observer = new IntersectionObserver((changes) => {
      if (!root.clientWidth || !root.clientHeight) return
      for (const change of changes) handlers.get(change.target)?.(change.isIntersecting)
    }, {root, rootMargin:'780px 0px'})
    entry = {observer, handlers}
    observers.set(root, entry)
  }
  const {observer, handlers} = entry
  handlers.set(page,handler)
  observer.observe(page)
  return () => {
    observer.unobserve(page)
    handlers.delete(page)
    if (!handlers.size) {
      observer.disconnect()
      observers.delete(root)
    }
  }
}

const Page = memo(function Page({ doc, number, width, initialRatio, root, visible, notes, margins, selected, t, edit, remove, collapse, locate, questions, showQuestion, questionLabel }:
  {doc: PDFDocumentProxy; number: number; width: number; initialRatio: number;
    root: HTMLElement; visible: boolean; notes: Note[]; margins: boolean; selected: string; t: T;
    questions?: {id:string;title:string;source:Source}[]; showQuestion:(id:string)=>void; questionLabel:string;
    edit: (note: Note) => void; remove: (note: Note) => void; collapse: (note: Note) => void; locate: (note: Note) => void}) {
  const outer = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const margin = useRef<HTMLDivElement>(null)
  const [intersects, setIntersects] = useState(false)
  const near = visible && intersects
  const [ratio, setRatio] = useState(initialRatio)
  const [notice, setNotice] = useState<'scanned' | 'loadError' | ''>('')
  const pageHeight = width * ratio

  useEffect(() => {
    const observed = outer.current
    if (!observed || !visible) return
    const stop = watchPage(root, observed, setIntersects)
    return () => {stop(); setIntersects(false)}
  }, [root, visible])

  useEffect(() => {
    if (!near || !canvas.current || !layer.current) return
    const surface = canvas.current
    const container = layer.current
    let disposed = false
    let drawing: RenderTask | undefined
    let text: TextLayer | undefined
    setNotice('')
    void (async () => {
      const page = await doc.getPage(number)
      if (disposed) return
      const base = page.getViewport({scale:1})
      const viewport = page.getViewport({scale:width / base.width})
      setRatio(base.height / base.width)
      const density = Math.min(devicePixelRatio, 2, Math.sqrt(4_000_000 / (viewport.width * viewport.height)))
      surface.width = Math.floor(viewport.width * density)
      surface.height = Math.floor(viewport.height * density)
      container.replaceChildren()
      container.style.setProperty('--total-scale-factor', String(viewport.scale * page.userUnit))
      container.style.setProperty('--scale-factor', String(viewport.scale))
      container.style.setProperty('--user-unit', String(page.userUnit))
      drawing = page.render({canvas:surface, viewport, transform:[density,0,0,density,0,0], background:'#fffefa'})
      text = new TextLayer({ textContentSource: page.streamTextContent(), container, viewport })
      await Promise.all([drawing.promise, text.render()])
      if (!disposed) surface.dataset.rendered='true'
      if (!disposed && !container.querySelector('span')) setNotice('scanned')
    })().catch(() => { if (!disposed) setNotice('loadError') })
    return () => {
      disposed = true
      drawing?.cancel()
      text?.cancel()
      delete surface.dataset.rendered
      surface.width = surface.height = 0
      container.replaceChildren()
    }
  }, [doc, near, number, width])

  const written = useMemo(() => notes.filter((note) => note.text)
    .sort((a,b) => (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)), [notes])
  useLayoutEffect(() => {
    const container = margin.current
    if (!container || !near || !margins) return
    const items = Array.from(container.querySelectorAll<HTMLElement>('.note-position'))
    const layout = () => {
      let next = 0
      for (const item of items) {
        const origin = Number(item.dataset.origin)
        const top = Math.max(next, origin - 13)
        item.style.setProperty('--note-top', `${top}px`)
        item.style.setProperty('--leader-offset', `${origin - top}px`)
        next = top + item.offsetHeight + 19
      }
      container.style.minHeight = `${Math.max(0, next - 19)}px`
    }
    layout()
    const observer = new ResizeObserver(layout)
    for (const item of items) observer.observe(item)
    return () => observer.disconnect()
  }, [written, near, margins, pageHeight])

  return <section ref={outer} className={`page-row ${margins ? 'with-margin' : ''}`}
    data-page-row={number} style={{'--paper-width': `${width}px`} as CSSProperties}>
    <div className="paper" data-pdf-page={number} aria-label={`${t('page')} ${number}`} style={{ height:pageHeight }}>
      {near && <>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="textLayer" ref={layer}/>
        <div className="marks">
          {notes.flatMap((note) => note.rects.map((rect, index) =>
            <button type="button" key={note.id + ':' + index} data-mark={note.id} data-color={note.color}
              className={`mark ${note.mark} ${selected === note.id ? 'active-mark' : ''}`}
              title={t(note.text ? 'jump' : 'edit')}
              aria-label={`${t(note.text ? 'jump' : 'edit')} ${note.quote.slice(0, 80)}`}
              tabIndex={index === 0 ? 0 : -1}
              onClick={() => note.text ? locate(note) : edit(note)}
              style={{left:`${rect.x*100}%`, top:`${rect.y*100}%`, width:`${rect.w*100}%`, height:`${rect.h*100}%`}}/>))}
        </div>
        {margins && questions?.map((entry,index)=><button key={entry.id} className="question-marker" type="button"
          style={{top:`calc(${(entry.source.rects[0]?.y ?? 0.02)*100}% + ${index%3*3}px)`}}
          aria-label={entry.title || questionLabel} title={entry.title || questionLabel}
          onClick={()=>showQuestion(entry.id)}>?</button>)}
        {notice && <div className="page-notice"><BookOpen size={15}/>{t(notice)}</div>}
      </>}
    </div>
    {margins && <div className="paper-margin" ref={margin}>
      {near && written.map((note) =>
        <div key={note.id} className="note-position" data-note={note.id}
          data-origin={(note.rects[0]?.y ?? 0) * pageHeight} data-color={note.color}>
          <span className="leader" aria-hidden="true" />
          <NoteEntry note={note} t={t} selected={selected === note.id} edit={() => edit(note)}
            remove={() => remove(note)} collapse={() => collapse(note)} locate={() => locate(note)} />
        </div>)}
    </div>}
  </section>
})

export default Page

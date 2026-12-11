import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  AlignLeft, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Columns2, FileText, Languages,
  List, LoaderCircle, Maximize, Minus, Plus, Search, SlidersHorizontal,
  Sparkles, StickyNote, Type, X,
} from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { api } from './api'
import { NoteEditor, PaperDetails } from './Forms'
import type { T } from './i18n'
import Page, { NoteEntry } from './Page'
import { collectSelection, getPageText, openPdf, quoteGeometry } from './pdf'
import Popover from './Popover'
import type { Capture, Color, Mode, Note, Paper, Segment, Settings } from './types'
import { download, IconButton } from './UI'

import type { CaptureEntry, CaptureKind, Source, SourceJump } from './knowledge/types'
import type { K } from './knowledge/strings'

type Outline = {title:string; page:number; depth:number}
const readingModes = {closeRead:'plain', skim:'logic', learn:'method', critical:'critique'} as const
type ReadingMode = keyof typeof readingModes
const wholePaper: Segment = {page:0, quote:'', rects:[]}
const emptyNotes: Note[] = []

export default function Reader({ paper, settings, t, updatePaper, configure, toast, reportPage, visible, k, collect, sourceJump, questions, showQuestion, openCopilot, openSmart, captureIdea, r }:
  {paper:Paper; settings:Settings; t:T; updatePaper:(patch:Partial<Paper>)=>Promise<void>;
    configure:()=>void; toast:(value:string)=>void; reportPage:(page:number,offset:number)=>void;
    visible:boolean; k:K; collect:(value:CaptureEntry)=>void; sourceJump?:SourceJump;
    questions:{id:string;title:string;source:Source}[]; showQuestion:(id:string)=>void;
    openCopilot:(selection?:Capture)=>void; openSmart:()=>void; captureIdea:(selection:Capture)=>void; r:K}) {
  const [doc, setDoc] = useState<PDFDocumentProxy>()
  const [loadError, setLoadError] = useState(false)
  const [notes, setNotes] = useState<Note[]>([])
  const notesByPage = useMemo(() => {
    const grouped = new Map<number, Note[]>()
    for (const note of notes) {
      const group = grouped.get(note.page)
      if (group) group.push(note)
      else grouped.set(note.page,[note])
    }
    return grouped
  }, [notes])
  const [scroll, setScroll] = useState<HTMLDivElement | null>(null)
  const [size, setSize] = useState({width:900,height:650})
  const [progress, setProgress] = useState({page:paper.page,offset:paper.offset})
  const {page,offset} = progress
  const [pageField, setPageField] = useState(String(paper.page))
  const [base, setBase] = useState({width:612, ratio:792/612})
  const [zoom, setZoom] = useState<'width' | 'page' | number>('width')
  const [margins, setMargins] = useState(true)
  const [margin, setMargin] = useState(196)
  const [hand, setHand] = useState(true)
  const [capture, setCapture] = useState<Capture | null>(null)
  const [capturedAt, setCapturedAt] = useState(0)
  const [pinned, setPinned] = useState(false)
  const [editing, setEditing] = useState<Note>()
  const [details, setDetails] = useState(false)
  const [selected, setSelected] = useState('')
  const selectedPage = notes.find((note) => note.id === selected)?.page
  const [batch,setBatch] = useState<string[] | null>(null)
  const questionsByPage = useMemo(() => {
    const groups = new Map<number,typeof questions>()
    for (const question of questions) {
      const page = question.source.page
      groups.set(page,[...(groups.get(page) ?? []),question])
    }
    return groups
  },[questions])
  const [panel, setPanel] = useState<'outline' | 'notes' | 'search' | 'view' | ''>('')
  const [outline, setOutline] = useState<Outline[]>([])
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<{page:number; excerpt:string}[]>([])
  const [hit, setHit] = useState(0)
  const [searched, setSearched] = useState(false)
  const [finding, setFinding] = useState(false)
  const [mode, setMode] = useState<ReadingMode>('closeRead')
  const restored = useRef(false)
  const initialReading = useRef({page:paper.page,offset:paper.offset})
  const searchRun = useRef({generation:0})
  const clickDelay = useRef(0)
  const narrow = size.width < 815
  const room = Math.max(230, size.width - (margins && !narrow ? margin + 37 : 0) - (narrow ? 38 : 82))
  const fit = Math.min(745, room)
  const width = zoom === 'width' ? fit : zoom === 'page'
    ? Math.max(200, Math.min(fit, (size.height - 70) / base.ratio)) : Math.round(base.width * zoom)
  const total = doc?.numPages ?? paper.pages

  const jump = useCallback((number: number, fraction = 0) => {
    if (!scroll) return
    if (number === 1 && !fraction) { scroll.scrollTo({top:0}); return }
    const row = scroll.querySelector<HTMLElement>(`[data-page-row="${number}"]`)
    const surface = row?.querySelector<HTMLElement>('.paper')
    if (row && surface) scroll.scrollTo({top:row.offsetTop + fraction*surface.offsetHeight})
  }, [scroll])

  useEffect(() => {
    let live = true
    const search = searchRun.current
    const task = openPdf({url:`/api/papers/${paper.id}/pdf`})
    void task.promise.then(async (document) => {
      const viewport = (await document.getPage(1)).getViewport({scale:1})
      if (!live) return
      setBase({width:viewport.width,ratio:viewport.height/viewport.width})
      setDoc(document)
      const items: Outline[] = []
      type Raw = NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>
      const walk = async (level: Raw, depth: number) => {
        for (const item of level) {
          if (!live || items.length >= 400) return
          try {
            const destination = typeof item.dest === 'string' ? await document.getDestination(item.dest) : item.dest
            const ref = destination?.[0]
            if (ref != null) {
              const index = typeof ref === 'number' ? ref : await document.getPageIndex(ref)
              items.push({title:item.title,page:index + 1,depth})
            }
          } catch { /* Some outline entries have no internal destination. */ }
          if (item.items.length && depth < 8) await walk(item.items, depth + 1)
        }
      }
      await walk(await document.getOutline() ?? [], 0)
      if (live) setOutline(items)
    }).catch(() => {if (live) setLoadError(true)})
    void api.notes(paper.id).then((annotations) => {if (live) setNotes(annotations)})
      .catch(() => {if (live) toast(t('error'))})
    return () => {live = false; search.generation++; void task.destroy().catch(() => {})}
    // The wrapper keys this reader by paper ID. Locale changes leave the PDF session intact.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.id])

  useEffect(() => {
    if (!scroll) return
    const resize = () => {
      if (scroll.clientWidth && scroll.clientHeight) setSize({width:scroll.clientWidth,height:scroll.clientHeight})
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(scroll)
    return () => observer.disconnect()
  }, [scroll])

  useEffect(() => {
    if (!doc || !scroll || !visible || restored.current) return
    jump(initialReading.current.page,initialReading.current.offset)
    restored.current = true
  }, [doc, scroll, jump, visible])

  useEffect(() => {
    if (!scroll || !doc || !visible) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const rect = scroll.getBoundingClientRect()
        const rows = scroll.querySelectorAll<HTMLElement>('[data-page-row]')
        const probe = scroll.scrollTop + Math.min(16, rect.height/3)
        let left = 0, right = rows.length - 1
        while (left < right) {
          const middle = (left + right + 1) >> 1
          if (rows[middle].offsetTop <= probe) left = middle
          else right = middle - 1
        }
        const row = rows[left]
        if (!row) return
        const surface = row.querySelector<HTMLElement>('.paper')
        const fraction = (scroll.scrollTop - row.offsetTop) / (surface?.offsetHeight || 1)
        const offset = Math.max(0,Math.min(1,Math.round(fraction*1000)/1000))
        setProgress((previous) => previous.page === left+1 && previous.offset === offset ? previous : {page:left+1,offset})
        setPageField(String(left + 1))
      })
      if (!pinned) setCapture(null)
    }
    scroll.addEventListener('scroll', onScroll, {passive:true})
    return () => {scroll.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame)}
  }, [doc, scroll, pinned, visible])

  useEffect(() => {reportPage(page,offset)}, [page, offset, reportPage])
  useEffect(() => {
    if (!doc || (page === paper.page && offset === paper.offset)) return
    const timer = window.setTimeout(() => void updatePaper({page,offset}).catch(() => toast(t('unsaved'))), 220)
    return () => window.clearTimeout(timer)
  }, [doc, page, offset, paper.page, paper.offset, t, toast, updatePaper])

  useEffect(() => {
    if (!doc || !scroll || !visible || !sourceJump || sourceJump.source.paper !== paper.id) return
    const source = sourceJump.source
    const row = scroll.querySelector<HTMLElement>(`[data-page-row="${source.page}"]`)
    const surface = row?.querySelector<HTMLElement>('.paper')
    if (!row || !surface) return
    setCapture(null)
    scroll.scrollTo({top:Math.max(0,row.offsetTop+(source.rects[0]?.y ?? 0)*surface.offsetHeight-130)})
    const overlay = document.createElement('div')
    overlay.className = 'source-flash-group'
    overlay.setAttribute('aria-hidden','true')
    const show = () => {
      if (!surface.querySelector('canvas[data-rendered=true]')) return
      const layer = surface.querySelector('.textLayer')
      const rects = source.rects.length ? source.rects : layer ? quoteGeometry(layer,source.quote,surface.getBoundingClientRect()) : []
      if (!rects.length || overlay.childElementCount) return
      for (const rect of rects) {
        const box = document.createElement('span')
        Object.assign(box.style,{left:`${rect.x*100}%`,top:`${rect.y*100}%`,width:`${rect.w*100}%`,height:`${rect.h*100}%`})
        overlay.appendChild(box)
      }
      surface.appendChild(overlay)
      scroll.scrollTo({top:Math.max(0,row.offsetTop+rects[0].y*surface.offsetHeight-130)})
    }
    const observer = new MutationObserver(show)
    observer.observe(surface,{childList:true,subtree:true,attributes:true,attributeFilter:['data-rendered']})
    show()
    const timer = window.setTimeout(()=>{observer.disconnect();overlay.remove()},4500)
    return ()=>{window.clearTimeout(timer);observer.disconnect();overlay.remove()}
  },[doc,scroll,visible,paper.id,sourceJump])

  function collectSelectionFor(kind:CaptureKind,translation='') {
    if (!capture) return
    collect({kind,paper:paper.id,sources:capture.segments.map(segment=>({...segment,paper:paper.id,
      context:capture.context,translation:capture.segments.length===1?translation:''}))})
    closeCapture()
  }

  function collectNotes(kind:CaptureKind, selectedNotes:Note[]) {
    collect({kind,paper:paper.id, anchors:selectedNotes.flatMap(note=>note.anchor_id?[note.anchor_id]:[]),
      sources:selectedNotes.filter(note=>!note.anchor_id && note.page>0).map(({page,quote,rects})=>({paper:paper.id,page,quote,rects}))})
  }

  function captureText(term = false) {
    if (!scroll || pinned) return
    const snapshot = collectSelection(scroll, term)
    if (snapshot) {
      setCapture(snapshot)
      setCapturedAt((generation) => generation + 1)
    }
  }

  function closeCapture() {
    setCapture(null)
    setPinned(false)
    window.getSelection()?.removeAllRanges()
  }

  function draft(segment: Segment, color: Color = 'yellow', value = '', source: Note['source'] = 'user'): Note {
    return {...segment, color, text:value, source, mark:'highlight',
      id:crypto.randomUUID(), collapsed:false, created:'', updated:''}
  }

  const saveNote = useCallback(async (note: Note, announce = true) => {
    const saved = await api.saveNote(paper.id, note)
    setNotes((current) => current.some((item) => item.id === saved.id)
      ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved])
    if (saved.text) setMargins(true)
    setSelected(saved.id)
    if (announce) toast(t('saved'))
  }, [paper.id,t,toast])

  const remove = useCallback(async (note: Note) => {
    try {
      await api.deleteNote(paper.id, note.id)
      setNotes((current) => current.filter((item) => item.id !== note.id))
      setEditing(undefined)
      toast(t('saved'))
    } catch {toast(t('unsaved'))}
  }, [paper.id,t,toast])

  const removeNote = useCallback((note: Note) => {void remove(note)}, [remove])
  const collapseNote = useCallback((note: Note) => {
    void saveNote({...note,collapsed:!note.collapsed}).catch(() => toast(t('unsaved')))
  }, [saveNote,t,toast])

  function mark(color: Color, kind: Note['mark']) {
    if (!capture) return
    const segments = capture.segments
    closeCapture()
    void (async () => {
      for (const segment of segments) await saveNote({...draft(segment,color),mark:kind})
    })().catch(() => toast(t('unsaved')))
  }

  function fromSelection(value?: string) {
    if (!capture) return
    const segment = capture.segments[0]
    setEditing(draft({...segment,quote:capture.text},'yellow',value,value ? 'ai' : 'user'))
    closeCapture()
  }

  const locate = useCallback((note: Note) => {
    setSelected(note.id)
    if (note.page === 0) {setPanel('notes'); return}
    setMargins(true)
    const row = scroll?.querySelector<HTMLElement>(`[data-page-row="${note.page}"]`)
    const sheet = row?.querySelector<HTMLElement>('.paper')
    if (row && sheet && scroll) {
      scroll.scrollTo({top:row.offsetTop + (note.rects[0]?.y ?? 0) * sheet.offsetHeight - 145})
    } else jump(note.page)
  }, [scroll,jump])

  useEffect(() => {
    if (!visible) return
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-selection-panel], dialog')) return
      if (!pinned) setCapture(null)
    }
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable], dialog')) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault(); setPanel('search'); return
      }
      if (event.key === 'Escape') {
        if (capture) closeCapture()
        else setPanel('')
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.shiftKey && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
        requestAnimationFrame(() => captureText())
      }
      if (!capture) return
      if (event.key.toLowerCase() === 'q') {event.preventDefault(); collectSelectionFor('question')}
      if (event.key.toLowerCase() === 'h') {event.preventDefault(); mark('yellow','highlight')}
      if (event.key.toLowerCase() === 'n') {event.preventDefault(); fromSelection()}
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {window.removeEventListener('pointerdown', onPointer); window.removeEventListener('keydown', onKey)}
  })

  useEffect(() => () => window.clearTimeout(clickDelay.current), [])

  async function find() {
    if (!doc || !query.trim()) return
    const run = ++searchRun.current.generation
    const needle = query.trim().toLocaleLowerCase()
    setFinding(true)
    setHits([])
    setSearched(false)
    const matches = []
    try {
      for (let number = 1; number <= doc.numPages; number++) {
        if (run !== searchRun.current.generation) return
        const text = await getPageText(doc, number)
        if (run !== searchRun.current.generation) return
        const offset = text.toLocaleLowerCase().indexOf(needle)
        if (offset !== -1) matches.push({page:number,excerpt:text.slice(Math.max(0,offset-34),offset+needle.length+64)})
      }
      if (run === searchRun.current.generation) {
        setHits(matches); setHit(0); setSearched(true)
        if (matches.length) jump(matches[0].page)
      }
    } catch {if (run === searchRun.current.generation) toast(t('error'))}
    finally {if (run === searchRun.current.generation) setFinding(false)}
  }

  function hitStep(direction: number) {
    const index = (hit + direction + hits.length) % hits.length
    if (hits[index]) {setHit(index); jump(hits[index].page)}
  }

  function exportNotes() {
    const data = ['# ' + paper.title, ...notes.map((note) => [
      `## ${note.page ? `${t('page')} ${note.page}` : t('wholePaper')} · ${t(note.source === 'ai' ? 'ai' : 'userNote')}`,
      note.quote && '> ' + note.quote.replace(/\n/g, '\n> '), note.text,
    ].filter(Boolean).join('\n\n'))].join('\n\n')
    download(data, paper.title + '.md', 'text/markdown;charset=utf-8')
  }

  function togglePanel(value: typeof panel) {setPanel((current) => current === value ? '' : value)}
  function zoomBy(amount: number) {
    setZoom(Math.round(Math.max(.35, Math.min(3, width/base.width + amount)) * 100) / 100)
    requestAnimationFrame(() => jump(page))
  }

  const filterNotes = query.trim().toLocaleLowerCase()
  const noteIndex = notes.filter((note) => !filterNotes || (note.quote + note.text).toLocaleLowerCase().includes(filterNotes))
  const firstNote = notes.filter((note) => note.page === 0)

  return <div className={`reader ${hand ? 'handwriting' : ''}`}>
    <div className="reading-toolbar">
      <div className="tool-group">
        <IconButton label={r('smart')} onClick={openSmart}><Sparkles/></IconButton>
        <IconButton label={t('outline')} aria-pressed={panel === 'outline'} onClick={() => togglePanel('outline')}><List/></IconButton>
        <IconButton label={t('details')} onClick={() => setDetails(true)}><FileText/></IconButton>
      </div>
      <div className="reading-center">
        <div className="tool-group page-control">
          <IconButton label={t('previous')} disabled={page <= 1} onClick={() => jump(page - 1)}><ChevronLeft/></IconButton>
          <form onSubmit={(event) => {event.preventDefault(); jump(Math.max(1,Math.min(total,Number(pageField)||1)))}}>
            <input aria-label={t('activePage')} inputMode="numeric" value={pageField} onChange={(event) => setPageField(event.target.value)}
              onBlur={() => setPageField(String(page))}/>
          </form>
          <span className="page-total">/ {total}</span>
          <IconButton label={t('next')} disabled={page >= total} onClick={() => jump(page + 1)}><ChevronRight/></IconButton>
        </div>
        <div className="tool-group zoom-control">
          <IconButton label={t('zoomOut')} onClick={() => zoomBy(-.15)}><Minus/></IconButton>
          <select aria-label={t('fitWidth')} value={zoom}
            onChange={(event) => {setZoom(event.target.value as 'width'|'page'); requestAnimationFrame(() => jump(page))}}>
            {typeof zoom === 'number' && <option value={zoom}>{Math.round(zoom*100)}%</option>}
            <option value="width">{t('fitWidth')}</option><option value="page">{t('fitPage')}</option>
          </select>
          <IconButton label={t('zoomIn')} onClick={() => zoomBy(.15)}><Plus/></IconButton>
        </div>
      </div>
      <div className="tool-group right-tools">
        <IconButton label={t('search')} aria-pressed={panel === 'search'} onClick={() => {setQuery('');togglePanel('search')}}><Search/></IconButton>
        <div className="toolbar-label mode-select" title={t('mode')}><BookOpen size={15}/><span>{t(mode)}</span><ChevronDown size={12}/>
          <select aria-label={t('mode')} value={mode} onChange={(event) => setMode(event.target.value as ReadingMode)}>
            {(Object.keys(readingModes) as ReadingMode[]).map((item) => <option key={item} value={item}>{t(item)}</option>)}
          </select>
        </div>
        <button className="toolbar-label margin-toggle" aria-label={t(margins ? 'hideNotes' : 'showNotes')}
          aria-pressed={margins} onClick={() => setMargins(!margins)}><Columns2 size={16}/><span>{t('notes')}</span></button>
        <IconButton label={t('noteIndex')} aria-pressed={panel === 'notes'} onClick={() => {setQuery('');togglePanel('notes')}}><StickyNote/></IconButton>
        <IconButton label={t('marginWidth')} aria-pressed={panel === 'view'} onClick={() => togglePanel('view')}><SlidersHorizontal/></IconButton>
      </div>
    </div>
    {panel && <section className={`reader-panel panel-${panel}`} aria-label={t(panel === 'notes' ? 'noteIndex' : panel === 'view' ? 'marginWidth' : panel)}>
      <header><strong>{t(panel === 'notes' ? 'noteIndex' : panel === 'view' ? 'marginWidth' : panel)}</strong>
        <IconButton label={t('close')} onClick={() => setPanel('')}><X/></IconButton></header>
      {panel === 'outline' && (outline.length ? outline.map((item,index) =>
        <button className="panel-row" key={index} style={{paddingLeft:10 + item.depth*14}}
          onClick={() => {jump(item.page);setPanel('')}}>{item.title}<span>{item.page}</span></button>) : <p>{t('noOutline')}</p>)}
      {panel === 'search' && <>
        <form className="panel-search" onSubmit={(event) => {event.preventDefault(); void find()}}>
          <input autoFocus aria-label={t('search')} value={query} placeholder={t('searchHint')} onChange={(event) => setQuery(event.target.value)}/>
          <button className="primary" disabled={finding}>{finding ? <LoaderCircle className="spin" size={14}/> : t('find')}</button>
        </form>
        {!!hits.length && <div className="hit-navigation">
          <IconButton label={t('previous')} onClick={() => hitStep(-1)}><ChevronLeft/></IconButton>
          <span>{hit+1} / {hits.length}</span><IconButton label={t('next')} onClick={() => hitStep(1)}><ChevronRight/></IconButton>
        </div>}
        {searched && !hits.length && <p>{t('noResults')}</p>}
        {hits.map((item,index) => <button className="panel-row result" key={item.page}
          onClick={() => {setHit(index);jump(item.page)}}><b>{t('page')} {item.page}</b><span>{item.excerpt}</span></button>)}
      </>}
      {panel === 'view' && <div className="view-options">
        <label>{t('marginWidth')}<input type="range" min="144" max="295" value={margin} onChange={(event) => setMargin(Number(event.target.value))}/></label>
        <button className="secondary" onClick={() => setHand(!hand)} aria-pressed={hand}><Type size={15}/>{t('handwriting')}</button>
        <button className="secondary" onClick={() => {setZoom('page');requestAnimationFrame(() => jump(page))}}><Maximize size={15}/>{t('fitPage')}</button>
      </div>}
      {panel === 'notes' && <>
        <div className="panel-actions">
          <button className="secondary" onClick={() => setEditing(draft(wholePaper))}><Plus size={14}/>{t('paperNote')}</button>
          <button type="button" className="secondary" onClick={()=>setBatch(batch?null:[])}>{k('selectHighlights')}</button>
          <button className="secondary" onClick={exportNotes} disabled={!notes.length}>{t('export')}</button>
        </div>
        <input className="note-search" aria-label={t('searchNotes')} placeholder={t('searchNotes')} value={query} onChange={(event) => setQuery(event.target.value)}/>
        {!noteIndex.length && <p>{t('noNotes')}</p>}
        {batch && <button className="secondary" disabled={!batch.length}
          onClick={()=>{collectNotes('evidence',notes.filter(note=>batch.includes(note.id)));setBatch(null)}}>{k('batchEvidence')}</button>}
        {noteIndex.map((note) => <div className="annotation-row" key={note.id}>
          {batch && note.page>0 && <input type="checkbox" aria-label={note.quote} checked={batch.includes(note.id)}
            onChange={event=>setBatch(event.target.checked?[...batch,note.id]:batch.filter(id=>id!==note.id))}/>}
          <button className="panel-row result"
          onClick={() => {if(note.page) {locate(note); setPanel('')} else setEditing(note)}}>
          <b><span className="note-dot" data-color={note.color}/>{note.page ? `${t('page')} ${note.page}` : t('wholePaper')}</b>
          <span>{(note.text || note.quote).replace(/\*\*/g,'').slice(0,100)}</span>
        </button>
        {!batch && note.page>0 && <IconButton label={k('captureNode')} onClick={()=>collectNotes('node',[note])}><Plus/></IconButton>}
        </div>)}
      </>}
    </section>}
    <div className={`reader-scroll ${narrow ? 'narrow' : ''}`} ref={setScroll}
      style={{'--margin-width':`${margin}px`} as CSSProperties}
      onPointerUp={(event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return
        if (event.target instanceof Element && event.target.closest('.textLayer')) {
          window.clearTimeout(clickDelay.current)
          clickDelay.current = window.setTimeout(() => captureText(), 35)
        }
      }}
      onDoubleClick={(event) => {
        if (event.target instanceof Element && event.target.closest('.textLayer')) {
          window.clearTimeout(clickDelay.current); captureText(true)
        }
      }}
      onClick={(event) => {
        if (window.getSelection()?.isCollapsed === false || !(event.target instanceof Element)) return
        const surface = event.target.closest<HTMLElement>('[data-pdf-page]')
        if (!surface) return
        const rect = surface.getBoundingClientRect()
        const x = (event.clientX - rect.left) / rect.width
        const y = (event.clientY - rect.top) / rect.height
        const note = notes.find((item) => item.page === Number(surface.dataset.pdfPage) &&
          item.rects.some((mark) => x >= mark.x && y >= mark.y && x <= mark.x+mark.w && y <= mark.y+mark.h))
        if (note) {if (note.text) locate(note); else setEditing(note)}
      }}>
      {!doc && <div className="reader-message">{loadError ? <FileText/> : <LoaderCircle className="spin"/>}{t(loadError ? 'loadError' : 'loading')}</div>}
      {doc && scroll && <>
        <div className="paper-heading" style={{'--paper-width':`${width}px`} as CSSProperties}>
          <span><FileText size={13}/>{paper.filename}</span>
          <span><AlignLeft size={13}/>{total} {t('pages')}</span>
        </div>
        {firstNote.length > 0 && margins && <div className="whole-paper-notes">
          {firstNote.map((note) => <NoteEntry key={note.id} note={note} t={t} selected={selected === note.id}
            edit={() => setEditing(note)} remove={() => void remove(note)}
            collapse={() => void saveNote({...note,collapsed:!note.collapsed}).catch(() => toast(t('unsaved')))}
            locate={() => locate(note)}/>)}
        </div>}
        {Array.from({length:doc.numPages}, (_,index) => <Page
          key={index} doc={doc} number={index+1} width={width} initialRatio={base.ratio} root={scroll} visible={visible}
          notes={notesByPage.get(index+1) ?? emptyNotes} margins={margins}
          selected={selectedPage === index+1 ? selected : ''} t={t}
          edit={setEditing} remove={removeNote} collapse={collapseNote}
          questions={questionsByPage.get(index+1)} showQuestion={showQuestion} questionLabel={k('question')}
          locate={locate}/>)}
      </>}
    </div>
    {capture && <Popover key={capturedAt} capture={capture} title={paper.title} settings={settings} t={t}
      pinned={pinned} setPinned={setPinned} close={closeCapture} configure={configure}
      mark={mark} addNote={fromSelection} k={k} collect={collectSelectionFor} researchLabel={r}
      discuss={()=>{openCopilot(capture);closeCapture()}}
      idea={()=>{captureIdea(capture);closeCapture()}} toast={toast} priority={readingModes[mode] as Mode}/>}
    {editing && <NoteEditor note={editing} t={t} save={saveNote} close={() => setEditing(undefined)}
      remove={editing.created ? () => void remove(editing) : undefined}/>}
    {details && <PaperDetails paper={paper} t={t} save={updatePaper} close={() => setDetails(false)}/>}
    <div className="reader-hint"><Languages size={12}/>{t('selectAction')}</div>
  </div>
}

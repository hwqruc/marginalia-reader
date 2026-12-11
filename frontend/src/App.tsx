import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownWideNarrow, BookOpen, CircleCheck, CircleHelp, Clock3, GitBranch, Files, House, Inbox as InboxIcon, Sparkles, FileText, Folder, FolderPlus, HardDrive,
  Languages, PanelsTopLeft, LibraryBig, PanelLeft, Plus, Search, Settings2, Star, X,
} from 'lucide-react'
import { api } from './api'
import { FolderEditor, Preferences } from './Forms'
import { translator } from './i18n'
import { inspect } from './pdf'
import Reader from './Reader'
import { defaults, modelReady, type Capture, type Paper, type Settings } from './types'
import { IconButton } from './UI'

import EntryEditor from './knowledge/EntryEditor'
import { knowledgeApi, useKnowledge } from './knowledge/store'
import { knowledgeText } from './knowledge/strings'
import { newItem, type CaptureEntry, type CaptureKind, type Item, type Source, type SourceInput, type SourceJump, type Workspace } from './knowledge/types'
import './knowledge/style.css'
import './intelligence/style.css'
import { intelligence, record, type Record as ResearchRecord, type Screen, type Snapshot as IntelligenceSnapshot, type SourceRow } from './intelligence/data'
import { researchText } from './intelligence/labels'
import { studio } from './studio/data'
import { writingText } from './studio/text'

const Studio=lazy(()=>import('./studio/Studio'))
const Copilot=lazy(()=>import('./intelligence/Copilot'))
const SmartRead=lazy(()=>import('./intelligence/SmartRead'))
const Inbox=lazy(()=>import('./intelligence/Inbox'))
const Surface=()=>import('./intelligence/Surface')
const Home=lazy(()=>Surface().then(module=>({default:module.Home})))
const Help=lazy(()=>Surface().then(module=>({default:module.Help})))
const Skills=lazy(()=>Surface().then(module=>({default:module.Skills})))
const Ideas=lazy(()=>Surface().then(module=>({default:module.Ideas})))

const PaperMap = lazy(()=>import('./knowledge/PaperMap'))
const QuestionBank = lazy(()=>import('./knowledge/QuestionBank'))
const EvidenceBank = lazy(()=>import('./knowledge/EvidenceBank'))

type Filter = 'all' | 'recent' | 'favorites' | `folder:${string}`

function localSession() {
  try {
    const value = JSON.parse(localStorage.getItem('marginalia-session') ?? '{}')
    return {tabs: Array.isArray(value.tabs) ? value.tabs.filter((tab:unknown) => typeof tab === 'string') as string[] : [],
      active:typeof value.active === 'string' ? value.active : '', initialized:Boolean(value.initialized)}
  } catch {return {tabs:[],active:'',initialized:false}}
}

export default function App() {
  const [papers, setPapers] = useState<Paper[]>([])
  const [savedFolders, setSavedFolders] = useState<string[]>([])
  const [folderParent, setFolderParent] = useState<string | null>(null)
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)
  const [session, setSession] = useState(localSession)
  const [settings, setSettings] = useState<Settings>(defaults)
  const [research,setResearch]=useState<Screen | undefined>(()=>localStorage.getItem('marginalia-v3-home')?undefined:'home')
  const [studioProject,setStudioProject]=useState(()=>localStorage.getItem('marginalia-studio-project')??'')
  const [studioPdf,setStudioPdf]=useState(false)
  const [studioWidth,setStudioWidth]=useState(36)
  const [studioImports,setStudioImports]=useState(0)
  const importProject=useRef('')
  const [copilot,setCopilot]=useState(false)
  const [copilotCapture,setCopilotCapture]=useState<Capture>()
  const [copilotSeed,setCopilotSeed]=useState('')
  const [ideaSeed,setIdeaSeed]=useState<ResearchRecord>()
  const [intelligenceState,setIntelligenceState]=useState<IntelligenceSnapshot>({records:[],inbox:[],builtins:[]})
  const [inboxSources,setInboxSources]=useState<SourceRow[]>([])
  const [work,setWork] = useState<Workspace>('read')
  const [split,setSplit] = useState(false)
  const [focus,setFocus] = useState('')
  const [editor,setEditor] = useState<{item:Item;sources?:SourceInput[];target?:string;converted?:Item}>()
  const [sourceJump,setSourceJump] = useState<SourceJump>()
  const [showSettings, setShowSettings] = useState(false)
  const [library, setLibrary] = useState(() => innerWidth > 760)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [byTitle, setByTitle] = useState(false)
  const [page, setPage] = useState(1)
  const [uploading, setUploading] = useState(false)
  const [drag, setDrag] = useState(false)
  const [message, setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef(0)
  const dragDepth = useRef(0)
  const lastPages = useRef(new Map<string, {page:number;offset:number}>())
  const dragFiles = useRef(false)
  const t = useMemo(() => translator(settings.language), [settings.language])

  const toast = useCallback((value: string) => {
    setMessage(value); window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 4000)
  }, [])

  const k=useMemo(()=>knowledgeText(settings.language),[settings.language])
  const w=writingText(settings.language)
  const r=useMemo(()=>researchText(settings.language,k),[settings.language,k])
  const refreshIntelligence=useCallback(async ()=>{
    const [data,sources]=await Promise.all([intelligence.snapshot(),intelligence.sources()])
    setIntelligenceState(data);setInboxSources(sources)
  },[])
  useEffect(()=>{void refreshIntelligence().catch(()=>{})},[refreshIntelligence])
  const knowledgeError=useCallback(()=>toast(k('failed')),[k,toast])
  const {snapshot,refresh}=useKnowledge(knowledgeError)

  useEffect(() => {
    let live = true
    void Promise.all([api.papers(),api.settings(),api.folders()]).then(([all, config, folders]) => {
      if (!live) return
      setPapers(all); setSettings(config); setSavedFolders(folders)
      setSession((current) => {
        const tabs = current.tabs.filter((id) => all.some((paper) => paper.id === id))
        if (!current.initialized && all.length) tabs.push(all[0].id)
        return {tabs,active:tabs.includes(current.active) ? current.active : tabs[0] ?? '', initialized:true}
      })
      setLoaded(true)
    }).catch(() => {if (live) {toast(translator(defaults.language)('error')); setLoaded(true)}})
    return () => {live = false; window.clearTimeout(timer.current)}
  }, [toast])

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    document.documentElement.lang = settings.language === 'zh' ? 'zh-CN' : 'en'
  }, [settings.theme,settings.language])
  useEffect(() => {if (loaded) localStorage.setItem('marginalia-session',JSON.stringify(session))}, [loaded,session])

  const active = papers.find((paper) => paper.id === session.active)
  const activeId = active?.id
  const reportPage = useCallback((number: number, offset: number) => {
    if (activeId) lastPages.current.set(activeId, {page:number,offset})
    setPage(number)
  }, [activeId])
  const update = useCallback(async (id: string, fields: Partial<Paper>) => {
    const latest = await api.patch(id,fields)
    setPapers((all) => all.map((paper) => paper.id === id ? {...paper,...Object.fromEntries(
      Object.keys(fields).map((key) => [key,latest[key as keyof Paper]])),
      ...(fields.page !== undefined && {opened:latest.opened})} : paper))
  }, [])
  const updateActive = useCallback(async (patch: Partial<Paper>) => {
    if (activeId) await update(activeId,patch)
  }, [activeId,update])

  function persistActive() {
    if (!active) return
    const position = lastPages.current.get(active.id)
    if (position && (position.page !== active.page || position.offset !== active.offset)) void update(active.id,position).catch(() => toast(t('unsaved')))
  }

  function returnReader() {
    localStorage.setItem('marginalia-v3-home','seen')
    setResearch(undefined);setWork('read');setSourceJump(undefined)
  }

  function open(paper: Paper) {
    if (research==='home') returnReader()
    if (paper.id !== activeId) persistActive()
    setSession((current) => ({
      tabs:current.tabs.includes(paper.id) ? current.tabs : [...current.tabs,paper.id], active:paper.id, initialized:true,
    }))
    if (innerWidth <= 760) setLibrary(false)
    const position = lastPages.current.get(paper.id) ?? {page:paper.page,offset:paper.offset}
    const fields: Partial<Paper> = {...position}
    if (paper.status === 'unread') fields.status = 'reading'
    void update(paper.id,fields).catch(() => toast(t('unsaved')))
  }

  function closeTab(id: string) {
    if (id === activeId) persistActive()
    setSession((current) => {
      const index = current.tabs.indexOf(id)
      const tabs = current.tabs.filter((entry) => entry !== id)
      return {tabs,active:current.active === id ? tabs[Math.min(index,tabs.length-1)] ?? '' : current.active,initialized:true}
    })
  }

  function selectStudio(id:string){
    localStorage.setItem('marginalia-studio-project',id)
    setStudioProject(id)
    setStudioPdf(false)
  }

  async function projectFromIdea(idea:ResearchRecord) {
    try {
      const {id}=await studio.create(idea.title,idea.id)
      await refresh()
      selectStudio(id);openResearch('studio')
    } catch {toast(w('failed'))}
  }

  async function importFiles(files: File[]) {
    if (uploading || !files.length) return
    const membership=importProject.current || (research==='studio'?studioProject:'')
    importProject.current=''
    setUploading(true)
    const target = filter.startsWith('folder:') ? filter.slice(7) : ''
    setImportErrors([])
    const imported: (Paper & {alreadySaved: boolean})[] = []
    const failures: string[] = []
    try {
      for (const file of files) {
        try {
          const metadata = await inspect(file)
          imported.push(await api.upload(file,{...metadata,folder:target}))
        } catch (error) {
          failures.push(file.name + (error instanceof Error ? ' — ' + error.message : ''))
        }
      }
      if (imported.length) {
        persistActive()
        if(membership){
          for(const paper of imported){
            try{await studio.member(membership,'paper',paper.id)}
            catch{failures.push(paper.title+' — '+w('failed'))}
          }
          setStudioImports(value=>value+1)
        }else returnReader()
        setQuery('')
        if (!target || imported.some((paper) => paper.folder !== target)) setFilter('all')
        toast(t(imported.every((paper) => paper.alreadySaved) ? 'importDuplicate' : 'importSaved'))
        setPapers((current) => Array.from(new Map([...current,...imported].map((paper) => [paper.id,paper])).values()))
        setSession((current) => ({tabs:[...new Set([...current.tabs,...imported.map((paper) => paper.id)])],
          active:imported.at(-1)!.id,initialized:true}))
      }
      setImportErrors(failures)
    } finally {setUploading(false)}
  }

  async function saveSettings(next: Settings & {key?:string;remember?:boolean}) {
    setSettings(await api.saveSettings(next))
  }

  function openWorkspace(next:Workspace) {
    setResearch(undefined);localStorage.setItem('marginalia-v3-home','seen')
    setFocus('')
    setWork(next)
    if (next==='read') setSourceJump(undefined)
  }

  function jump(source:Source) {
    const paper=papers.find(item=>item.id===source.paper)
    if(!paper)return
    if(activeId!==paper.id)open(paper)
    setResearch(undefined)
    if(work!=='map'||!split)setWork('read')
    setSourceJump(previous=>({source,sequence:(previous?.sequence ?? 0)+1}))
  }

  function collect(value:CaptureEntry) {
    const {kind,paper,sources,anchors}=value
    const item=newItem(kind,{
      paper:kind==='node'?paper:null,anchors:anchors ?? [],
      title:kind==='node'?sources?.[0]?.quote.slice(0,95) ?? '':'',
      status:kind==='question'?'pending':'',
      category:kind==='node'?'challenge':kind==='question'?'other':'',
      x:30+(snapshot.items.filter(entry=>entry.kind==='node' && entry.paper===paper).length%3)*228,
      y:36+Math.floor(snapshot.items.filter(entry=>entry.kind==='node' && entry.paper===paper).length/3)*128,
    })
    if(kind==='question') {
      void knowledgeApi.save(item,sources).then(async saved=>{
        setEditor({item:saved});await refresh()
      }).catch(knowledgeError)
    } else setEditor({item,sources})
  }

  function convert(item:Item,kind:CaptureKind|'proposition') {
    setEditor({item:newItem(kind,{
      title:item.title || (kind==='proposition'?'':undefined) || '',
      anchors:item.anchors, text:item.text,
      status:kind==='question'?'pending':'',
      category:kind==='question'?'research':'',
    }), converted:kind==='proposition'&&item.kind==='question'?item:undefined})
  }

  const readerQuestions=useMemo(()=>{
    if(!activeId)return []
    const sourceById=new Map(snapshot.sources.map(source=>[source.id,source]))
    return snapshot.items.filter(item=>item.kind==='question').flatMap(item=>{
      const source=item.anchors.map(id=>sourceById.get(id)).find(source=>source?.paper===activeId)
      return source?[{id:item.id,title:item.title,source}]:[]
    })
  },[activeId,snapshot])

  const showQuestion=useCallback((id:string)=>{
    setWork('questions');setFocus(id)
  },[])
  const linkedCapture=editor ? snapshot.items.filter(item=>item.anchors.some(id=>editor.item.anchors.includes(id) ||
    editor.sources?.some(candidate=>snapshot.sources.some(source=>source.id===id&&source.paper===candidate.paper&&
      source.page===candidate.page&&source.quote===candidate.quote&&
      Math.abs((source.rects[0]?.y ?? 0)-(candidate.rects[0]?.y ?? 0)) < .015)))).map(item=>item.id) : []
  const writing=research==='studio'
  const readerVisible=writing?studioPdf:!research&&(work==='read'||(work==='map'&&split))
  function openStudioPaper(paper:Paper){
    open(paper);setSourceJump(undefined);setStudioPdf(true)
  }
  function jumpStudio(source:Source){
    const paper=papers.find(item=>item.id===source.paper)
    if(!paper)return
    open(paper);setStudioPdf(true)
    setSourceJump(previous=>({source,sequence:(previous?.sequence??0)+1}))
  }
  function jumpIntelligence(source:SourceInput) {
    jump({...source,id:'',pdf_hash:source.paper,created:'',updated:''})
  }
  function openResearch(next:Screen) {
    setResearch(next)
    if(next==='studio'){setStudioPdf(false);setCopilot(false)}
    if(next!=='ideas')setIdeaSeed(undefined)
    if(next!=='home')localStorage.setItem('marginalia-v3-home','seen')
  }
  function openCopilot(selection?:Capture,seed='') {
    localStorage.setItem('marginalia-v3-home','seen')
    setCopilotCapture(selection);setCopilotSeed(seed);setCopilot(true)
  }
  function captureIdea(selection:Capture) {
    const item=record('idea','',{paper:activeId??null,text:selection.text?' > '+selection.text.replaceAll('\n','\n> '):'',stage:'exploring'})
    if (!activeId) {setIdeaSeed(item);openResearch('ideas');return}
    const sourcePaper=activeId
    void Promise.all(selection.segments.map(segment=>knowledgeApi.source({...segment,paper:sourcePaper}))).then(sources=>{
      setIdeaSeed({...item,related:sources.map(source=>source.id)});openResearch('ideas')
    }).catch(knowledgeError)
  }
  function external(url:string) {
    window.open(url,'_blank','noopener,noreferrer')
  }
  const combinedRefresh=useCallback(async ()=>{
    await Promise.all([refreshIntelligence(),refresh(),api.papers().then(setPapers)])
  },[refreshIntelligence,refresh])
  const companion={k:r,paper:active,papers,settings,records:intelligenceState.records,builtins:intelligenceState.builtins,
    projects:snapshot.items.filter(item=>item.kind==='project'),refresh:combinedRefresh,jump:jumpIntelligence,
    openSettings:()=>setShowSettings(true),openSmart:()=>openResearch('smart'),close:returnReader}

  const workProps={snapshot,papers,k,ready:modelReady(settings),refresh,close:()=>openWorkspace('read'),
    edit:(item:Item,target?:string)=>setEditor({item,target}),jump,convert}

  const folders = [...new Set([...savedFolders,...papers.flatMap((paper) => {
    const path = paper.folder.split('/').map((part) => part.trim()).filter(Boolean)
    return path.map((_, index) => path.slice(0,index+1).join('/'))
  })])].sort()
  const needle = query.trim().toLocaleLowerCase()
  const shown = papers.filter((paper) => {
    if (filter === 'favorites' && !paper.favorite) return false
    if (filter === 'recent' && paper.status === 'unread') return false
    const folder = paper.folder.split('/').map((part) => part.trim()).filter(Boolean).join('/')
    if (filter.startsWith('folder:') && folder !== filter.slice(7) && !folder.startsWith(filter.slice(7)+'/')) return false
    return (paper.title+' '+paper.author+' '+paper.year+' '+paper.doi+' '+paper.tags.join(' ')).toLocaleLowerCase().includes(needle)
  }).sort((a,b) => byTitle ? a.title.localeCompare(b.title) : b.opened.localeCompare(a.opened))
  const activeTabs = session.tabs.map((id) => papers.find((paper) => paper.id === id)).filter((paper): paper is Paper => Boolean(paper))

  const reader=active&&<div className={`reader-host ${work==='map'&&split&&!writing?'split-reader':''}`} hidden={!readerVisible}>
    <Reader key={active.id} paper={active} settings={settings} t={t} updatePaper={updateActive}
      configure={()=>setShowSettings(true)} toast={toast} reportPage={reportPage} visible={readerVisible}
      k={k} collect={collect} sourceJump={sourceJump} questions={readerQuestions} showQuestion={showQuestion}
      openCopilot={openCopilot} openSmart={()=>openResearch('smart')} captureIdea={captureIdea} r={r}/>
  </div>

  return <main className="app"
    onDragEnter={(event) => {
      if (!Array.from(event.dataTransfer.types).includes('Files')) return
      event.preventDefault(); dragFiles.current = true; dragDepth.current++; setDrag(true)
    }}
    onDragOver={(event) => {if(dragFiles.current) {event.preventDefault();event.dataTransfer.dropEffect='copy'}}}
    onDragLeave={(event) => {
      if (!dragFiles.current) return
      event.preventDefault(); if (--dragDepth.current <= 0) {dragDepth.current = 0;setDrag(false)}
    }}
    onDrop={(event) => {
      if (!dragFiles.current) return
      event.preventDefault(); dragFiles.current = false; dragDepth.current = 0; setDrag(false)
      void importFiles(Array.from(event.dataTransfer.files))
    }}>
    <header className="app-header">
      <div className="brand">
        <IconButton className="library-toggle" label={t('toggleLibrary')} aria-pressed={library} onClick={() => setLibrary(!library)}><PanelLeft/></IconButton>
        <IconButton label={r('home')} aria-pressed={research==='home'} onClick={()=>research==='home'?returnReader():openResearch('home')}><House/></IconButton>
        <img src="/marginalia.svg" alt="" width="31" height="31"/>
        <span>Marginalia</span>
      </div>
      <div className="tabs" aria-label={t('reading')}>
        {activeTabs.map((paper) => <div className={`tab ${paper.id===activeId ? 'selected-tab' : ''}`} key={paper.id}>
          <button className="tab-main" onClick={() => {returnReader();open(paper)}} aria-current={paper.id===activeId} title={paper.title}>
            <FileText size={14}/><span>{paper.title}</span>
          </button>
          <IconButton label={t('closeTab') + ' ' + paper.title} onClick={() => closeTab(paper.id)}><X/></IconButton>
        </div>)}
        <IconButton label={t('import')} onClick={() => input.current?.click()} disabled={uploading}><Plus/></IconButton>
      </div>
      <div className="header-actions">
        <nav className="workspace-nav" aria-label={k('details')}>
          {([{key:'map',Icon:GitBranch},{key:'questions',Icon:CircleHelp},{key:'evidence',Icon:Files}] as const).map(({key,Icon})=>
            <IconButton className={`workspace-icon ${key}`} key={key} aria-pressed={work===key} label={k(key)}
              onClick={()=>openWorkspace(work===key?'read':key)}><Icon/></IconButton>)}
        </nav>
        <IconButton label={w('studio')} aria-pressed={writing} onClick={()=>writing?returnReader():openResearch('studio')}><PanelsTopLeft/></IconButton>
        <IconButton label={r('inbox')} aria-pressed={research==='inbox'} onClick={()=>research==='inbox'?returnReader():openResearch('inbox')}><InboxIcon/></IconButton>
        <IconButton label={r('copilot')} aria-pressed={copilot} onClick={()=>copilot?setCopilot(false):openCopilot()}><Sparkles/></IconButton>
        <button className="language-button" aria-label={t('language')} title={t('language')}
          onClick={() => void saveSettings({...settings,language:settings.language==='en'?'zh':'en'}).catch(() => toast(t('unsaved')))}>
          <Languages size={16}/>{settings.language==='en'?'EN':'简'}
        </button>
        <IconButton label={t('settings')} onClick={() => setShowSettings(true)}><Settings2/></IconButton>
      </div>
    </header>
    <div className="app-body" style={writing?{position:'relative'}:undefined}>
      {library && !research && work==='read' && <aside className="library">
        <header className="library-header"><h1>{t('library')}</h1><LibraryBig size={17}/></header>
        <label className="library-search"><Search size={16}/><input aria-label={t('searchLibrary')}
          placeholder={t('searchLibrary')} value={query} onChange={(event) => setQuery(event.target.value)}/>
          {query && <IconButton label={t('clear')} onClick={() => setQuery('')}><X/></IconButton>}
        </label>
        <nav className="library-nav" aria-label={t('library')}>
          {([{key:'all',icon:BookOpen},{key:'recent',icon:Clock3},{key:'favorites',icon:Star}] as const).map(({key,icon:Icon}) =>
            <button key={key} className={filter===key?'active':''} onClick={() => setFilter(key)}>
              <Icon size={16}/><span>{t(key)}</span>{key === 'all' && <small>{papers.length}</small>}
            </button>)}
          <div className="collections">
            <div className="collection-header"><h2>{t('folders')}</h2>
              <IconButton label={t('newFolder')} onClick={() => setFolderParent(filter.startsWith('folder:') ? filter.slice(7) : '')}><FolderPlus/></IconButton>
            </div>
            {folders.map((folder) => <button key={folder} className={filter===`folder:${folder}`?'active':''}
              style={{paddingLeft:10+(folder.split('/').length-1)*12}} onClick={() => setFilter(`folder:${folder}`)}>
              <Folder size={15}/><span>{folder.split('/').at(-1)}</span>
            </button>)}
          </div>
        </nav>
        <div className="library-list-title"><span>{t('all')}</span>
          <IconButton label={t(byTitle ? 'sortRecent' : 'sortTitle')} aria-pressed={byTitle} onClick={() => setByTitle(!byTitle)}><ArrowDownWideNarrow/></IconButton>
        </div>
        <div className="library-list">
          {shown.map((paper) => <div key={paper.id} className={`library-paper ${activeId===paper.id?'open-paper':''}`}>
            <button className="paper-open" onClick={() => open(paper)} aria-current={activeId===paper.id}>
              <span className="file-icon"><FileText size={17}/></span>
              <span><strong>{paper.title}</strong><small>{[paper.author,paper.year].filter(Boolean).join(' · ') || `${paper.pages} ${t('pages')}`}</small></span>
            </button>
            <IconButton label={t('favorite')} aria-pressed={paper.favorite} className="favorite"
              onClick={() => void update(paper.id,{favorite:!paper.favorite}).catch(() => toast(t('unsaved')))}><Star fill={paper.favorite?'currentColor':'none'}/></IconButton>
          </div>)}
          {loaded && !shown.length && <p className="library-empty">{t('noPapers')}</p>}
        </div>
        <div className="library-bottom">
          <button className="import-button" onClick={() => input.current?.click()} disabled={uploading}><Plus size={17}/>{t(uploading?'uploading':'import')}</button>
        </div>
      </aside>}
      {!writing&&(reader||readerVisible&&<section className="empty"><BookOpen size={36}/><h1>{t('emptyTitle')}</h1><p>{t('emptyText')}</p>
        <button className="primary" onClick={()=>input.current?.click()} disabled={uploading}><Plus size={16}/>{t('import')}</button></section>)}
      {!research && work!=='read' && <Suspense fallback={<div className="reader-message">{t('loading')}</div>}>
        {work==='map' && <PaperMap {...workProps} paper={active} split={split} toggleSplit={()=>setSplit(!split)} focus={focus} setFocus={setFocus}/>}
        {work==='questions' && <QuestionBank {...workProps} focus={focus} setFocus={setFocus}/>}
        {work==='evidence' && <EvidenceBank {...workProps} focus={focus} setFocus={setFocus}/>}
      </Suspense>}
      {research&&<Suspense fallback={<div className="reader-message">{t('loading')}</div>}>
        {research==='home'&&<Home k={r} active={active} papers={papers} snapshot={intelligenceState} knowledge={snapshot.items}
          close={returnReader} read={paper=>{returnReader();open(paper)}} go={openResearch} importPdf={()=>input.current?.click()}
          configure={()=>setShowSettings(true)} newIdea={()=>{setIdeaSeed(record('idea','',{stage:'exploring'}));openResearch('ideas')}}
          newProject={()=>openResearch('studio')}/>}
        {writing&&<Studio projects={snapshot.items.filter(item=>item.kind==='project')} papers={papers} items={snapshot.items}
          sources={snapshot.sources} settings={settings} project={studioProject} imports={studioImports}
          setProject={id=>{selectStudio(id);void refresh().catch(()=>{})}} importPaper={id=>{importProject.current=id;input.current?.click()}}
          openPaper={openStudioPaper} jump={jumpStudio} close={returnReader} openSettings={()=>setShowSettings(true)}
          openIdeas={()=>openResearch('ideas')} ideaTitles={new Map(intelligenceState.records.map(item=>[item.id,item.title]))}/>}

        {research==='smart'&&<SmartRead {...companion} claims={snapshot.items.filter(item=>item.kind==='proposition')} goInbox={()=>openResearch('inbox')}/>}
        {research==='inbox'&&<Inbox rows={intelligenceState.inbox} sources={inboxSources} papers={papers} library={snapshot.items}
          k={r} close={returnReader} refresh={combinedRefresh} jump={jumpIntelligence}/>}
        {research==='skills'&&<Skills k={r} records={intelligenceState.records} builtins={intelligenceState.builtins} refresh={combinedRefresh}
          close={returnReader} invoke={id=>openCopilot(undefined,'/'+id)}/>}
        {research==='ideas'&&<Ideas k={r} key={ideaSeed?.id||'ideas'} seed={ideaSeed} records={intelligenceState.records} papers={papers}
          knowledge={snapshot.items} refresh={combinedRefresh} close={returnReader} openCopilot={prompt=>openCopilot(undefined,prompt)} createProject={idea=>void projectFromIdea(idea)}/>}
        {research==='help'&&<Help k={r} close={returnReader} go={openResearch} external={external} zh={settings.language==='zh'}/>}
      </Suspense>}
      {writing&&studioPdf&&active&&<aside className="studio-pdf" style={{width:`${studioWidth}%`}}>
        <div className="studio-pdf-bar"><strong>PDF</strong><div className="studio-spacer"/>
          <input type="range" min="27" max="55" value={studioWidth} aria-label={w('width')} onChange={event=>setStudioWidth(Number(event.target.value))}/>
          <IconButton label={w('closePdf')} onClick={()=>setStudioPdf(false)}><X/></IconButton>
        </div>
        {reader}
      </aside>}
      {copilot&&<Suspense fallback={null}><Copilot {...companion} capture={copilotCapture} seed={copilotSeed}
        close={()=>setCopilot(false)}/></Suspense>}
    </div>
    <footer className="app-footer">
      <span><HardDrive size={13}/>{t('local')}</span>
      <button onClick={() => setShowSettings(true)}><i className={modelReady(settings)?'connected':''}/>{t(modelReady(settings)?'modelReady':'modelOff')}</button>
      {message && <span className="toast" role="status"><CircleCheck size={14}/>{message}</span>}
      {active && <span className="progress"><progress max={active.pages} value={Math.min(page,active.pages)} aria-label={t('reading')}/>
        {t('page')} {Math.min(page,active.pages)} / {active.pages}</span>}
    </footer>
    <input type="file" ref={input} hidden multiple accept="application/pdf,.pdf" aria-label={t('import')}
      onChange={(event) => {void importFiles(Array.from(event.target.files ?? [])); event.target.value=''}}/>
    {drag && <div className="drop-indicator"><FileText size={33}/>{t('drop')}</div>}
    {importErrors.length > 0 && <div className="import-errors" role="alert">
      <IconButton label={t('close')} onClick={() => setImportErrors([])}><X/></IconButton>
      <strong>{t('importError')}</strong><ul>{importErrors.map((error,index) => <li key={index}>{error}</li>)}</ul>
      <p>{t('importDetail')}</p>
    </div>}
    {folderParent !== null && <FolderEditor parent={folderParent} t={t} close={() => setFolderParent(null)}
      save={async (path) => {
        const normalized = path.split('/').map((part) => part.trim()).filter(Boolean).join('/')
        setSavedFolders(await api.createFolder(normalized))
        setQuery('')
        setFilter(`folder:${normalized}`)
      }}/>}
    {editor && <EntryEditor key={editor.item.id} item={editor.item} sources={editor.sources}
      library={snapshot.items} k={k} initialTarget={editor.target} linked={linkedCapture} close={()=>setEditor(undefined)}
      finish={async saved=>{
        if(editor.converted && saved.kind==='proposition') {
          await knowledgeApi.save({...editor.converted,status:'converted'})
        }
        await refresh();setFocus(saved.id);setEditor(undefined);toast(k('saved'))
      }}/>}
    {showSettings && <Preferences settings={settings} save={saveSettings} close={() => setShowSettings(false)} t={t}/>}
  </main>
}

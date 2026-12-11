import { useEffect,useMemo,useState } from 'react'
import { ArrowLeft, BookOpen, ChevronRight, FilePlus, FileText, LayoutPanelLeft, Plus } from 'lucide-react'
import { api } from '../api'
import { Dialog,IconButton } from '../UI'
import type { Item,Source } from '../knowledge/types'
import type { Note,Paper,Settings } from '../types'
import { studio,newDocument,type Manuscript,type Profile } from './data'
import Writing,{type Drawer,type WriterContext} from './Writing'
import { Usage } from './Usage'
import { writingText,type W } from './text'
import './style.css'

export default function Studio({projects,papers,items,sources,settings,project,imports,setProject,openPaper,jump,importPaper,close,openSettings,openIdeas,ideaTitles}:
  {projects:Item[];papers:Paper[];items:Item[];sources:Source[];settings:Settings;project:string;imports:number;setProject:(id:string)=>void;
  openPaper:(paper:Paper)=>void;jump:(source:Source)=>void;importPaper:(project:string)=>void;close:()=>void;openSettings:()=>void;
  openIdeas:()=>void;ideaTitles:Map<string,string>}) {
  const w=writingText(settings.language)
  const current=projects.find(item=>item.id===project)
  const [profile,setProfile]=useState<Profile>()
  const [doc,setDoc]=useState<Manuscript>()
  const [dialog,setDialog]=useState<'project'|'document'>()
  const [title,setTitle]=useState('')
  const [template,setTemplate]=useState('paper')
  const [error,setError]=useState(false)
  const [screen,setScreen]=useState<'overview'|'library'|'evidence'|'questions'|'context'|'usage'>('overview')
  const [pending,setPending]=useState(false)

  function report(){setError(true)}
  useEffect(()=>{
    let live=true
    setProfile(undefined);setDoc(undefined);setScreen('overview');setError(false)
    if(project)void studio.profile(project).then(value=>{
      if(!live)return
      setProfile(value)
      const remembered=localStorage.getItem('marginalia-studio-document-'+project)
      if(remembered&&value.documents.some(item=>item.id===remembered&&!item.archived)){
        void studio.document(project,remembered).then(draft=>{if(live)setDoc(draft)}).catch(report)
      }
    }).catch(()=>{if(live)report()})
    return ()=>{live=false}
  },[project])

  useEffect(()=>{
    if(!imports||!project)return
    let live=true
    void studio.profile(project).then(value=>{if(live)setProfile(value)}).catch(()=>{if(live)setError(true)})
    return ()=>{live=false}
  },[imports,project])

  async function refresh() {setProfile(await studio.profile(project))}
  function saved(doc:Manuscript) {
    const {content,project,...summary}=doc
    void content;void project
    setProfile(value=>value?{...value,documents:[summary,...value.documents.filter(item=>item.id!==doc.id)]}:value)
  }
  function openDocument(value:Manuscript){
    localStorage.setItem('marginalia-studio-document-'+value.project,value.id)
    setDoc(value)
  }

  async function create() {
    if(pending||!title.trim())return
    setPending(true);setError(false)
    try{
      if(dialog==='project'){
        const {id}=await studio.create(title.trim())
        setProject(id)
      } else {
        const savedDraft=await studio.save(newDocument(project,title.trim(),template,settings.language))
        saved(savedDraft);openDocument(savedDraft)
      }
      setDialog(undefined)
    }catch{report()}
    finally{setPending(false)}
  }

  async function documentAction(id:string,action:'duplicate'|'archive'|'unarchive'){
    try{
      const original=await studio.document(project,id)
      const result=await studio.save(action==='duplicate'?{...original,id:crypto.randomUUID(),revision:0,
        title:(original.title+' · '+w('duplicate')).slice(0,500),archived:false}:{...original,archived:action==='archive'})
      if(action==='duplicate')openDocument(result)
      await refresh()
    }catch{report()}
  }

  const panelProps={profile,project,w,papers,items,sources,openPaper,jump,importPaper,refresh,report}
  const tabs=['overview','library','evidence','questions','context','usage'] as const
  return <section className="studio-shell" aria-label={w('studio')}>
    <header className="studio-header">
      <IconButton label={doc?w('overview'):w('close')} onClick={()=>{
        if(doc){localStorage.removeItem('marginalia-studio-document-'+project);setDoc(undefined)}
        else close()
      }}><ArrowLeft/></IconButton>
      <LayoutPanelLeft size={19}/>
      <h1>{w(doc?'writing':'studio')}</h1>
      <span className="studio-crumb"><ChevronRight size={12}/>{current?.title||w('projects')}</span>
      <div className="studio-spacer"/>
      <select aria-label={w('project')} value={project} onChange={e=>setProject(e.target.value)}>
        <option value="">{w('chooseProject')}</option>
        {projects.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      <IconButton label={w('newProject')} onClick={()=>{setTitle('');setDialog('project')}}><Plus/></IconButton>
    </header>
    {!project&&<div className="studio-project-list">
      <h2>{w('projects')}</h2>
      {projects.map(item=><button key={item.id} className="studio-line" onClick={()=>setProject(item.id)}><BookOpen size={16}/>{item.title}<ChevronRight size={14}/></button>)}
      <button className="primary" onClick={()=>{setTitle('');setDialog('project')}}>{w('newProject')}</button>
    </div>}
    {profile&&doc&&<Writing key={doc.id} initial={doc} w={w} papers={papers} profile={profile} items={items} sources={sources} settings={settings} saveList={saved}
      openSettings={openSettings} renderDrawer={(tab,context)=>tab==='usage'?<Usage w={w} project={project}/>:
        <SourcePanel {...panelProps} tab={tab} profile={profile} context={context}/>}/>}
    {profile&&!doc&&<div className="studio-overview">
      <nav className="studio-tabs">{tabs.map(tab=><button key={tab} className="studio-tab" aria-pressed={screen===tab} onClick={()=>setScreen(tab)}>{w(tab)}</button>)}</nav>
      {screen==='overview'&&<div className="studio-overview-content">
        <h2>{current?.title||w('overview')}</h2>
        {profile.idea&&<p>{w('linkedIdea')} · <button className="text-action" onClick={openIdeas}>{ideaTitles.get(profile.idea)||w('openIdea')}</button></p>}
        {current?.text&&<p className="studio-description">{current.text.slice(0,600)}</p>}
        <div className="studio-inline"><h3>{w('documents')}</h3><button className="primary" onClick={()=>{setTitle('');setTemplate('paper');setDialog('document')}}><FilePlus size={15}/>{w('newDoc')}</button></div>
        {!profile.documents.length&&<p className="quiet">{w('empty')}</p>}
        {profile.documents.map(row=><article className="studio-document" key={row.id}>
          <button className="studio-line" onClick={()=>void studio.document(project,row.id).then(openDocument).catch(report)}><FileText size={17}/><strong>{row.title}</strong></button>
          <button className="text-action" onClick={()=>void documentAction(row.id,'duplicate')}>{w('duplicate')}</button>
          <button className="text-action" onClick={()=>void documentAction(row.id,row.archived?'unarchive':'archive')}>{w(row.archived?'unarchive':'archive')}</button>
        </article>)}
      </div>}
      {screen==='context'&&<Context key={project} w={w} project={project} profile={profile} refresh={refresh}/>}
      {screen==='usage'&&<Usage w={w} project={project}/>}
      {(screen==='library'||screen==='evidence'||screen==='questions')&&<SourcePanel {...panelProps} tab={screen} profile={profile}/>}
    </div>}
    {error&&<div className="studio-alert" role="alert">{w('failed')}</div>}
    {dialog&&<Dialog title={w(dialog==='project'?'newProject':'newDoc')} closeLabel={w('close')} close={()=>setDialog(undefined)}>
      <form className="studio-stack" onSubmit={e=>{e.preventDefault();void create()}}>
        <label>{w('title')}<input value={title} required maxLength={500} autoFocus onChange={e=>setTitle(e.target.value)}/></label>
        {dialog==='document'&&<label>{w('type')}<select value={template} onChange={e=>setTemplate(e.target.value)}>
          {(['paper','social','proposal','review','thesis','blank'] as const).map(kind=><option key={kind} value={kind}>{w(kind)}</option>)}
        </select></label>}
        <button className="primary" disabled={pending}>{w('save')}</button>
      </form>
    </Dialog>}
  </section>
}

function Context({w,project,profile,refresh}:{w:W;project:string;profile:Profile;refresh:()=>Promise<void>}) {
  const [text,setText]=useState(profile.context)
  const [decisions,setDecisions]=useState(profile.decisions)
  const [title,setTitle]=useState('')
  const [reason,setReason]=useState('')
  const [status,setStatus]=useState<'saved'|'failed'>()
  async function save(next=decisions) {
    try{await studio.saveProfile(project,text,next);setDecisions(next);setStatus('saved');await refresh()}
    catch{setStatus('failed')}
  }
  return <div className="studio-overview-content studio-stack">
    <label>{w('context')}<textarea value={text} rows={8} maxLength={12000} placeholder={w('contextHint')} onChange={e=>setText(e.target.value)}/></label>
    <div><button className="primary" onClick={()=>void save()}>{w('save')}</button></div>
    <h3>{w('decision')}</h3>
    {decisions.map((item,index)=><article className="studio-source" key={index}><strong>{item.title}</strong><p>{item.reason}</p></article>)}
    <form className="studio-stack" onSubmit={e=>{
      e.preventDefault()
      if(title.trim()&&decisions.length<40)void save([...decisions,{title:title.trim(),reason}]).then(()=>{setTitle('');setReason('')})
    }}>
      <input aria-label={w('title')} required value={title} maxLength={300} onChange={e=>setTitle(e.target.value)}/>
      <textarea aria-label={w('rationale')} value={reason} maxLength={3000} onChange={e=>setReason(e.target.value)}/>
      <button className="secondary">{w('addDecision')}</button>
    </form>
    {status&&<p role="status">{w(status)}</p>}
  </div>
}

type PanelProps={tab:Drawer|'questions';context?:WriterContext;profile:Profile;project:string;w:W;items:Item[];sources:Source[];
  papers:Paper[];openPaper:(paper:Paper)=>void;jump:(source:Source)=>void;importPaper:(project:string)=>void;refresh:()=>Promise<void>;report:()=>void}

function SourcePanel({tab,context,profile,project,w,items,sources,papers,openPaper,jump,importPaper,refresh,report}:PanelProps) {
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('local')
  const [reading,setReading]=useState('')
  const [notes,setNotes]=useState<Note[]>([])
  const [candidate,setCandidate]=useState('')
  const [searchGlobal,setSearchGlobal]=useState(false)
  const [sourceMatches,setSourceMatches]=useState<Source[]>([])
  useEffect(()=>{
    let live=true
    if(candidate)void studio.search(project,candidate.slice(0,5000),searchGlobal)
      .then(matches=>{if(live)setSourceMatches(matches)}).catch(()=>{if(live)setSourceMatches([])})
    return ()=>{live=false}
  },[candidate,project,searchGlobal])
  const lowered=query.trim().toLocaleLowerCase()
  const library=useMemo(()=>papers.filter(paper=>{
    if(filter==='cited'&&!context?.cited.includes(paper.id))return false
    if(filter==='local'&&!profile.papers.includes(paper.id))return false
    return [paper.title,paper.author,paper.year,paper.doi,...paper.tags].join(' ').toLocaleLowerCase().includes(lowered)
  }).slice(0,120),[papers,profile.papers,filter,context?.cited,lowered])
  useEffect(()=>{
    let live=true
    if(tab==='notes'&&reading)void api.notes(reading).then(value=>{if(live)setNotes(value)}).catch(report)
    return ()=>{live=false}
  },[reading,tab,report])
  const references=new Map(sources.map(source=>[source.id,source]))
  const kind=tab==='questions'?'question':'evidence'
  const tokens=[...new Set(candidate.toLocaleLowerCase().match(/[a-z0-9]{3,}|[\p{Script=Han}]/gu)??[])].slice(0,160)
  const filtered=items.filter(item=>item.kind===kind&&(!candidate||profile.items.includes(item.id)||item.anchors.some(
    anchor=>profile.papers.includes(references.get(anchor)?.paper??''))))
    .map(item=>{
      const all=[item.title,item.text,...item.anchors.map(anchor=>references.get(anchor)?.quote??'')].join(' ').toLocaleLowerCase()
      return {item,score:tokens.reduce((sum,word)=>sum+Number(all.includes(word)),0),all}
    }).filter(row=>(!candidate||row.score>0)&&row.all.includes(lowered))
    .sort((a,b)=>Number(b.score)-Number(a.score)).slice(0,100)
  async function member(kind:'paper'|'item',id:string,add:boolean){
    try{await studio.member(project,kind,id,add);await refresh()}
    catch{report()}
  }
  const currentPaper=papers.find(paper=>paper.id===reading)

  return <div className="studio-pane-section">
    {tab==='library'&&<>
      <h2>{w('library')}</h2>
      <button className="secondary" onClick={()=>importPaper(project)}>{w('import')}</button>
      <input aria-label={w('findPaper')} placeholder={w('findPaper')} value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label={w('library')} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="local">{w('library')}</option><option value="all">{w('global')}</option>
        {context&&<option value="cited">{w('cited')}</option>}
      </select>
      {library.map(paper=><article className="studio-source" key={paper.id}>
        <strong>{paper.title}</strong><small>{[paper.author,paper.year,paper.doi,...paper.tags].filter(Boolean).join(' · ')}</small>
        <div className="studio-inline">
          <button className="text-action" onClick={()=>openPaper(paper)}>{w('open')}</button>
          {context&&<button className="text-action" onClick={()=>context.citation([paper.id])}>{w('cite')}</button>}
          <button className="text-action" onClick={()=>void member('paper',paper.id,!profile.papers.includes(paper.id))}>{w(profile.papers.includes(paper.id)?'remove':'add')}</button>
        </div>
      </article>)}
      {!library.length&&<p className="quiet">{w('noSources')}</p>}
    </>}
    {(tab==='evidence'||tab==='questions')&&<>
      <h2>{w(tab)}</h2>
      <input aria-label={w('search')} placeholder={w('search')} value={query} onChange={e=>setQuery(e.target.value)}/>
      {context&&<>
        <div className="studio-inline"><button className="secondary" disabled={!context.paragraph.trim()} onClick={()=>setCandidate(context.paragraph)}>{w('findEvidence')}</button>
          {candidate&&<button className="text-action" onClick={()=>setCandidate('')}>{w('showAll')}</button>}</div>
        {candidate&&<>
          <p className="quiet">{w('match')}</p>
          <label className="studio-check"><input type="checkbox" checked={searchGlobal} onChange={e=>setSearchGlobal(e.target.checked)}/>{w('global')}</label>
          {sourceMatches.slice(0,8).map(source=><article className="studio-source" key={source.id}>
            <button className="text-action" onClick={()=>jump(source)}>{papers.find(paper=>paper.id===source.paper)?.title} · p. {source.page}</button>
            <blockquote>{source.quote.slice(0,350)}</blockquote>
          </article>)}
        </>}
        {!context.linked.length&&<p className="quiet">{w('noEvidence')}</p>}
      </>}
      {filtered.map(({item})=><article className="studio-source" key={item.id}>
        <h3>{item.title}</h3>
        {item.text&&<p>{item.text}</p>}
        {item.anchors.map(anchor=>{
          const source=references.get(anchor);if(!source)return null
          const paper=papers.find(paper=>paper.id===source.paper)
          return <div key={anchor} className="studio-evidence-source">
            <blockquote>{source.quote.slice(0,450)}</blockquote>
            <button className="text-action" onClick={()=>jump(source)}>{paper?.title} · p. {source.page} · {w('locate')}</button>
          </div>
        })}
        <div className="studio-inline">
          <button className="text-action" onClick={()=>void member('item',item.id,!profile.items.includes(item.id))}>{w(profile.items.includes(item.id)?'remove':'add')}</button>
          {context&&item.kind==='evidence'&&<button className="text-action" onClick={()=>
            context.linked.includes(item.id)?context.removeEvidence(item.id):context.addEvidence(item.id)}>{w(context.linked.includes(item.id)?'unlink':'linkEvidence')}</button>}
        </div>
        {item.kind==='evidence'&&item.conditions&&<small>{item.conditions}</small>}
      </article>)}
      {!filtered.length&&<p className="quiet">{w('unknown')}</p>}
    </>}
    {tab==='notes'&&<>
      <h2>{w('notes')}</h2>
      <select value={reading} aria-label={w('choosePaper')} onChange={e=>{setReading(e.target.value);setNotes([])}}>
        <option value="">{w('choosePaper')}</option>
        {papers.filter(paper=>profile.papers.includes(paper.id)).map(paper=><option value={paper.id} key={paper.id}>{paper.title}</option>)}
      </select>
      {currentPaper&&<button className="secondary" onClick={()=>openPaper(currentPaper)}>{w('open')}</button>}
      {notes.map(note=><article className="studio-source" key={note.id}>
        <blockquote>{note.quote}</blockquote><p>{note.text}</p>
        <button className="text-action" onClick={()=>jump({id:note.anchor_id??'',paper:reading,pdf_hash:reading,page:note.page,
          quote:note.quote,rects:note.rects,context:'',created:'',updated:''})}>{w('locate')} · p. {note.page}</button>
      </article>)}
    </>}
  </div>
}

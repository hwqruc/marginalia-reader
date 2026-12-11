import { useRef,useState,type ReactNode } from 'react'
import { ArrowUpRight,BookOpen,BookmarkPlus,CornerUpLeft,FilePlus,GitBranch,Inbox,Lightbulb,Plus,Sparkles } from 'lucide-react'
import { Dialog,download,IconButton } from '../UI'
import type { K } from '../knowledge/strings'
import type { Item } from '../knowledge/types'
import type { Paper } from '../types'
import { allScopes,destinations,intelligence,record,type Builtin,type Record,type Screen,type Snapshot } from './data'
import Markdown from './Markdown'

export function WorkHeader({title,k,close,children}:{title:string;k:K;close:()=>void;children?:ReactNode}) {
  return <header className="work-header research-heading">
    <div><IconButton label={k('toReader')} onClick={close}><CornerUpLeft/></IconButton><h1>{title}</h1></div>
    <div className="work-actions">{children}</div>
  </header>
}

export function Home({k,active,papers,snapshot,knowledge,close,read,go,importPdf,configure,newIdea,newProject}:
  {k:K;active?:Paper;papers:Paper[];snapshot:Snapshot;knowledge:Item[];close:()=>void;read:(paper:Paper)=>void;
    go:(screen:Screen)=>void;importPdf:()=>void;configure:()=>void;newIdea:()=>void;newProject:()=>void}) {
  const [step,setStep]=useState<number>()
  const recent=[...papers].filter(paper=>paper.status!=='unread').sort((a,b)=>b.opened.localeCompare(a.opened)).slice(0,6)
  const sample=papers.find(paper=>paper.filename==='reading-as-a-method.pdf')
  const guide=['intro','startSample','startModel','startMarks','startMap','startIdea']
  function finish() {localStorage.setItem('marginalia-v3-guide','seen');setStep(undefined)}
  return <section className="research-surface home-surface">
    <WorkHeader title={k('home')} k={k} close={close}><button className="secondary" onClick={()=>go('help')}>{k('help')}</button></WorkHeader>
    <div className="research-scroll home-content">
      <section className="home-intro"><p className="work-caption">Marginalia</p><h2>{k('first')}</h2>
        <p>{k('intro')}</p><div className="inspector-actions">
          {active&&<button className="primary" onClick={()=>read(active)}><BookOpen size={16}/>{k('continue')}</button>}
          <button className={active?'secondary':'primary'} onClick={importPdf}><FilePlus size={16}/>{k('openPaper')}</button>
          <button className="text-action" onClick={()=>setStep(0)}>{k('onboarding')} <ArrowUpRight size={14}/></button>
        </div>
      </section>
      <div className="home-columns">
        <section><h3>{k('start')}</h3>
          <button className="home-line" onClick={()=>go('smart')}><Sparkles size={17}/>{k('smart')}<ArrowUpRight size={14}/></button>
          <button className="home-line" onClick={newIdea}><Lightbulb size={17}/>{k('newIdea')}<ArrowUpRight size={14}/></button>
          <button className="home-line" onClick={newProject}><GitBranch size={17}/>{k('newProject')}<ArrowUpRight size={14}/></button>
          <button className="home-line" onClick={configure}><Plus size={17}/>{k('configureModel')}<ArrowUpRight size={14}/></button>
        </section>
        <section><h3>{k('recent')}</h3>
          {!recent.length&&<p className="quiet">{k('openPaper')}</p>}
          {recent.map(paper=><button key={paper.id} className="home-line" onClick={()=>read(paper)}><BookOpen size={17}/><span>{paper.title}</span>
            <small>{paper.page}/{paper.pages}</small></button>)}
        </section>
        <section><h3>{k('workspace')}</h3>
          <button className="home-line" onClick={()=>go('inbox')}><Inbox size={17}/>{k('inbox')}
            <small>{snapshot.inbox.filter(item=>item.state==='pending').length}</small></button>
          <button className="home-line" onClick={()=>go('skills')}><BookmarkPlus size={17}/>{k('skills')}<ArrowUpRight size={14}/></button>
          <button className="home-line" onClick={()=>go('ideas')}><Lightbulb size={17}/>{k('ideas')}
            <small>{snapshot.records.filter(item=>item.kind==='idea').length}</small></button>
          <small className="quiet">{k('claims')} {knowledge.filter(item=>item.kind==='proposition').length} · {k('questions')} {knowledge.filter(item=>item.kind==='question'&&item.status!=='understood').length}</small>
        </section>
      </div>
    </div>
    {step!==undefined&&<Dialog title={k('onboarding')} closeLabel={k('close')} close={finish}>
      <p>{step+1} / {guide.length}</p><p>{k(guide[step])}</p>
      <footer className="form-actions">
        {step===1&&sample&&<button className="secondary" onClick={()=>{finish();read(sample)}}>{sample.title}</button>}
        {step===2&&<button className="secondary" onClick={()=>{finish();configure()}}>{k('configureModel')}</button>}
        <button className="secondary" onClick={finish}>{k('skip')}</button>
        <button className="primary" onClick={()=>step===guide.length-1?finish():setStep(step+1)}>{k(step===guide.length-1?'finish':'next')}</button>
      </footer>
    </Dialog>}
  </section>
}

export function Skills({k,records,builtins,refresh,close,invoke}:
  {k:K;records:Record[];builtins:Builtin[];refresh:()=>Promise<void>;close:()=>void;invoke:(id:string)=>void}) {
  const [draft,setDraft]=useState<Record>()
  const [failure,setFailure]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const mine=records.filter(item=>item.kind==='skill')
  function fromBuiltin(item:Builtin) {
    setDraft(record('skill',item.title,{prompt:item.prompt,scopes:item.scopes,destination:item.destination,enabled:true}))
  }
  async function load(file:File|undefined) {
    if(!file)return
    setFailure(false)
    try{
      if(file.size>70000)throw new Error('too large')
      if(/\.md$/i.test(file.name)){
        setDraft(record('skill',file.name.replace(/\.md$/i,''),{prompt:(await file.text()).slice(0,6000),enabled:true,scopes:[]}))
      }else{
        const item=JSON.parse(await file.text())
        if(!item||typeof item.title!=='string'||typeof item.prompt!=='string')throw new Error('invalid')
        setDraft(record('skill',item.title.slice(0,500),{prompt:item.prompt.slice(0,6000),
          scopes:allScopes.filter(scope=>Array.isArray(item.scopes)&&item.scopes.includes(scope)),enabled:item.enabled!==false,
          scenario:typeof item.scenario==='string'?item.scenario.slice(0,500):'',
          destination:destinations.find(value=>value===item.destination)??'summary',
          output:item.output==='markdown'?'markdown':'review',model:typeof item.model==='string'?item.model.slice(0,200):''}))
      }
    }catch{setFailure(true)}
  }
  return <section className="research-surface">
    <WorkHeader title={k('skills')} k={k} close={close}>
      <button className="secondary" onClick={()=>input.current?.click()}>{k('importSkill')}</button>
      <button className="primary" onClick={()=>setDraft(record('skill','',{scopes:[],enabled:true,destination:'summary'}))}><Plus size={15}/>{k('newSkill')}</button>
    </WorkHeader>
    <input ref={input} hidden type="file" accept=".json,.md" onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/>
    <div className="research-scroll skill-list">
      {failure&&<p role="alert" className="error">{k('failed')}</p>}
      {mine.map(item=><article className="skill-line" key={item.id}>
        <div><small>{k('local')} · {item.scopes?.map(k).join(' · ')}</small><h2>{item.title}</h2><p>{item.scenario||item.prompt?.slice(0,150)}</p></div>
        <div className="inspector-actions">
          <button className="secondary" disabled={item.enabled===false} onClick={()=>invoke(item.id)}>{k('send')}</button>
          <button className="secondary" onClick={()=>setDraft(item)}>{k('edit')}</button>
          <button className="text-action" onClick={()=>download(JSON.stringify({title:item.title,prompt:item.prompt,scopes:item.scopes,
            scenario:item.scenario,model:item.model,output:item.output,destination:item.destination,enabled:item.enabled},null,2),
          'marginalia-skill.json','application/json')}>{k('exportSkill')}</button>
        </div>
      </article>)}
      {builtins.map(item=><article className="skill-line" key={item.slug}><div>
        <small>{k('builtin')} · {item.scopes.map(k).join(' · ')}</small><h2>/{item.slug}</h2><p>{k(item.destination)}</p></div>
        <div className="inspector-actions"><button className="secondary" onClick={()=>invoke(item.slug)}>{k('send')}</button>
          <button className="text-action" onClick={()=>fromBuiltin(item)}>{k('copySkill')}</button></div></article>)}
    </div>
    {draft&&<Dialog title={k('skills')} closeLabel={k('close')} close={()=>setDraft(undefined)}>
      <form onSubmit={event=>{
        event.preventDefault();void intelligence.save(draft).then(async()=>{setDraft(undefined);await refresh()}).catch(()=>setFailure(true))
      }}>
        <label>{k('title')}<input required maxLength={500} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label>{k('scenario')}<input maxLength={500} value={draft.scenario??''} onChange={e=>setDraft({...draft,scenario:e.target.value})}/></label>
        <label>{k('prompt')}<textarea required rows={4} maxLength={6000} value={draft.prompt??''} onChange={e=>setDraft({...draft,prompt:e.target.value})}/></label>
        <fieldset className="context-grid"><legend>{k('tools')}</legend>{allScopes.map(scope=><label key={scope}>
          <input type="checkbox" checked={draft.scopes?.includes(scope)||false} onChange={e=>setDraft({...draft,scopes:e.target.checked?
            [...draft.scopes??[],scope]:(draft.scopes??[]).filter(value=>value!==scope)})}/>{k(scope)}</label>)}</fieldset>
        <div className="form-grid">
          <label>{k('outputStyle')}<select value={draft.output??'review'} onChange={e=>setDraft({...draft,output:e.target.value as 'review'|'markdown'})}>
            <option value="review">{k('review')}</option><option value="markdown">{k('markdown')}</option>
          </select></label>
          <label>{k('outputs')}<select value={draft.destination??'summary'} onChange={e=>
            setDraft({...draft,destination:destinations.find(item=>item===e.target.value)??'summary'})}>
            {destinations.map(item=><option value={item} key={item}>{k(item)}</option>)}</select></label>
          <label>{k('customModel')}<input value={draft.model??''} onChange={e=>setDraft({...draft,model:e.target.value})}/></label>
          <label className="checkbox"><input type="checkbox" checked={draft.enabled!==false} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/>{k('enabled')}</label>
        </div>
        {failure&&<p className="error" role="alert">{k('failed')}</p>}
        <footer className="form-actions">
          {draft.created&&<button className="secondary" type="button" onClick={()=>setDraft({...draft,id:crypto.randomUUID(),created:undefined,updated:undefined})}>{k('copySkill')}</button>}
          <button className="primary">{k('save')}</button>
        </footer>
      </form>
    </Dialog>}
  </section>
}

export function Ideas({k,records,papers,knowledge,refresh,close,seed,openCopilot,createProject}:
  {k:K;records:Record[];papers:Paper[];knowledge:Item[];refresh:()=>Promise<void>;close:()=>void;seed?:Record;openCopilot:(prompt:string)=>void;createProject:(idea:Record)=>void}) {
  const [draft,setDraft]=useState<Record|undefined>(seed)
  const [needle,setNeedle]=useState('')
  const [active,setActive]=useState('')
  const [failed,setFailed]=useState(false)
  const items=records.filter(item=>item.kind==='idea'||item.kind==='summary').filter(item=>
    [item.title,item.text,item.tags?.join(' ')].join(' ').toLowerCase().includes(needle.toLowerCase()))
  const current=items.find(item=>item.id===active)??items[0]
  const references=knowledge.filter(item=>['node','question','evidence','proposition'].includes(item.kind))

  return <section className="research-surface">
    <WorkHeader title={k('ideas')} k={k} close={close}>
      <button className="primary" onClick={()=>setDraft(record('idea','',{stage:'exploring'}))}><Plus size={15}/>{k('newIdea')}</button>
    </WorkHeader>
    <div className="work-filters"><input aria-label={k('find')} placeholder={k('find')} value={needle} onChange={e=>setNeedle(e.target.value)}/></div>
    <div className="question-layout">
      <nav className="question-queue">{items.map(item=><button className="queue-row" key={item.id} aria-current={current?.id===item.id}
        onClick={()=>setActive(item.id)}>{item.title}</button>)}</nav>
      <div className="research-scroll idea-page">
        {!current?<p className="work-empty">{k('empty')} {k('newIdea')}</p>:<>
          <h2>{current.title}</h2><p className="quiet">{k(current.kind==='summary'?'summary':current.stage||'exploring')} · {current.tags?.join(' · ')}</p>
          <Markdown text={current.text??''} localImages/>
          <div className="inspector-actions"><button className="secondary" onClick={()=>setDraft(current)}>{k('edit')}</button>
            <button className="secondary" onClick={()=>openCopilot(`${k('refine')}: ${current.title}\n${current.text??''}`.slice(0,6000))}>{k('refine')}</button>{current.kind==='idea'&&<button className="secondary" onClick={()=>createProject(current)}>{k('projectFromIdea')}</button>}</div>
          {current.paper&&<p className="quiet">{papers.find(item=>item.id===current.paper)?.title}</p>}
          {references.filter(item=>current.related?.includes(item.id)).map(item=><p key={item.id}>{item.title}</p>)}
          {Boolean(current.revisions?.length)&&<details><summary>{k('historyIdea')}</summary>
            {current.revisions?.map((text,index)=><Markdown key={index} text={text}/>)}</details>}
        </>}
      </div>
    </div>
    {draft&&<Dialog title={k(draft.kind==='summary'?'summary':'idea')} closeLabel={k('close')} close={()=>setDraft(undefined)}>
      <form onSubmit={e=>{
        e.preventDefault();void intelligence.save(draft).then(async saved=>{setActive(saved.id);setDraft(undefined);await refresh()}).catch(()=>setFailed(true))
      }}>
        <label>{k('title')}<input required maxLength={500} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label>{k('markdown')}<textarea rows={8} maxLength={60000} value={draft.text??''} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
        <div className="form-grid">
          <label>{k('stage')}<select value={draft.stage||'exploring'} onChange={e=>setDraft({...draft,stage:e.target.value})}>
            {['exploring','developing','parked'].map(value=><option key={value} value={value}>{k(value)}</option>)}</select></label>
          <label>{k('topic')}<input value={draft.tags?.join(',')||''} onChange={e=>setDraft({...draft,tags:e.target.value.split(/[,，]/).slice(0,35)})}/></label>
        </div>
        <label>{k('link')}<select value="" onChange={e=>{if(e.target.value)setDraft({...draft,related:[...new Set([...draft.related??[],e.target.value])].slice(0,30)})}}>
          <option value="">{k('choose')}</option>{references.map(item=><option key={item.id} value={item.id}>{item.title||k('untitled')}</option>)}
        </select></label>
        {failed&&<p className="error">{k('failed')}</p>}
        <button className="primary">{k('save')}</button>
      </form>
    </Dialog>}
  </section>
}

export function Help({k,close,go,external,zh}:{k:K;close:()=>void;go:(screen:Screen)=>void;external:(url:string)=>void;zh:boolean}) {
  const guides=zh?[
    ['quickDoc','将 PDF 拖入应用或点「导入」。选中文字可翻译与收集。H 高光、N 页边笔记、Q 疑问、⌘/Ctrl+F 搜索。'],
    ['aiDoc','在设置连接 ChatGPT 或填服务商 API Key。订阅额度必须单独授权。智能阅读会显示页码并等待确认，Copilot 仅使用所选上下文。技能是声明式提示及读取范围。'],
    ['privacyDoc','文献、会话与标注保存在本机。Mac 文献库位于 ~/Library/Application Support/Marginalia。升级前退出应用并复制该目录，恢复时退出应用后用备份副本替换。钥匙串凭据与备份分开。'],
  ]:[
    ['quickDoc','Drop a PDF or choose Import. Select text to translate and capture. H highlights, N adds a note, Q records a question, and Cmd/Ctrl+F searches.'],
    ['aiDoc','Connect ChatGPT or an API provider in Settings. Plan usage requires its own permission. Smart Read shows the PDF pages before sending. Copilot uses only the selected scope. Skills declare prompts and allowed context.'],
    ['privacyDoc','Papers, chats and markings live on this computer. On macOS, quit the app and copy ~/Library/Application Support/Marginalia to back up. Quit again before restoring a copy. Keychain credentials are separate.'],
  ]
  return <section className="research-surface"><WorkHeader title={k('help')} k={k} close={close}/>
    <div className="research-scroll help-page"><p className="quiet">Marginalia 0.5.0 Preview 1</p>
      {guides.map(([key,text])=><section key={key}><h2>{k(key)}</h2><p>{text}</p></section>)}
      <div className="inspector-actions"><button className="secondary" onClick={()=>go('home')}>{k('start')}</button>
        <button className="secondary" onClick={()=>go('skills')}>{k('skills')}</button>
        <button className="text-action" onClick={()=>external('https://github.com/hwqruc/marginalia-reader')}>{k('repository')}</button>
        <button className="text-action" onClick={()=>external('https://github.com/hwqruc/marginalia-reader/issues')}>{k('feedback')}</button>
        <button className="text-action" onClick={()=>external('https://github.com/hwqruc/marginalia-reader/releases')}>{k('release')}</button>
      </div>
    </div>
  </section>
}

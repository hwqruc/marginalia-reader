import { useEffect,useRef,useState } from 'react'
import { BookmarkPlus,Copy,RotateCcw,X } from 'lucide-react'
import { copy,Dialog,IconButton } from '../UI'
import type { K } from '../knowledge/strings'
import type { Capture, Paper, Settings } from '../types'
import { modelReady } from '../types'
import Context from './Context'
import Markdown from './Markdown'
import { destinations,intelligence,paperBatches,record,selectionSources,type AssistantResult,type Builtin,
  type Destination,type Material,type Record,type ScopePick,type SmartResult,type Turn } from './data'
import type { SourceInput } from '../knowledge/types'

export type CompanionProps={
  k:K;paper?:Paper;papers:Paper[];settings:Settings;records:Record[];builtins:Builtin[];
  projects:{id:string;title:string}[];refresh:()=>Promise<void>;jump:(source:SourceInput)=>void;
  openSettings:()=>void;openSmart:()=>void;close:()=>void;
}
const firstPick=(paper?:Paper,capture?:Capture):ScopePick=>({scopes:capture?['selection']:paper?['page']:[],papers:[],project:''})

export default function Copilot({k,paper,papers,settings,records,builtins,projects,refresh,jump,openSettings,openSmart,close,capture,seed}:
  CompanionProps & {capture?:Capture;seed?:string}) {
  const [pick,setPick]=useState(firstPick(paper,capture))
  const [session,setSession]=useState<Record>()
  const [question,setQuestion]=useState(seed ?? '')
  const [turns,setTurns]=useState<Turn[]>([])
  const [streamed,setStreamed]=useState('')
  const [usage,setUsage]=useState(0)
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState('')
  const [history,setHistory]=useState(true)
  const [width,setWidth]=useState(400)
  const [proposal,setProposal]=useState<{turn:Turn;destination:Destination}>()
  const [scopeConfirm,setScopeConfirm]=useState<{ask:string;force:boolean}>()
  const [skill,setSkill]=useState('')
  const ctrl=useRef<AbortController | null>(null)
  const thread=useRef<HTMLDivElement>(null)
  const sessions=records.filter(item=>item.kind==='session')
  const custom=records.filter(item=>item.kind==='skill'&&item.enabled!==false)
  const builtin=builtins.find(item=>item.slug===skill)
  const personal=custom.find(item=>item.id===skill)
  const scopedPapers=[...new Set([...(paper?[paper.id]:[]),...pick.papers])]
  const language=settings.target.toLowerCase().includes('chinese')?'zh' as const:'en' as const

  useEffect(()=>{
    if(capture)setPick(value=>({...value,scopes:['selection']}))
  },[capture])
  useEffect(()=>{if(seed)setQuestion(seed)},[seed])
  useEffect(()=>{const node=thread.current;if(node)node.scrollTop=node.scrollHeight},[turns,streamed])
  useEffect(()=>()=>ctrl.current?.abort(),[])

  function chooseSkill(id:string) {
    const selected=custom.find(item=>item.id===id)??builtins.find(item=>item.slug===id)
    setSkill(id)
    if(selected?.scopes)setPick(current=>({...current,scopes:selected.scopes!}))
  }

  function changeSession(id:string) {
    const existing=sessions.find(item=>item.id===id)
    setSession(existing);setTurns(existing?.turns??[]);setStreamed('');setFailed('')
  }

  function trigger(ask:string,force=false) {
    if(busy||!ask.trim()||!modelReady(settings))return
    if(!force&&ask.startsWith('/')){
      const [command,...rest]=ask.slice(1).split(/\s+/)
      const match=builtins.find(item=>item.slug===command)||custom.find(item=>item.id===command||item.title===command)
      if(match){
        chooseSkill('slug' in match?match.slug:match.id)
        setQuestion(rest.join(' ')||match.prompt||'')
        return
      }
    }
    if(pick.scopes.includes('paper')||scopedPapers.length>1||pick.scopes.includes('section')){
      setScopeConfirm({ask,force});return
    }
    void send(ask,force)
  }

  async function send(ask:string,force:boolean) {
    const controller=new AbortController()
    ctrl.current=controller
    setBusy(true);setStreamed('');setUsage(0);setFailed('');setScopeConfirm(undefined)
    const prior=force&&turns.at(-1)?.role==='assistant'?turns.slice(0,-2):turns
    const next=[...prior,{role:'user' as const,text:ask}].slice(-59)
    const current=session??record('session',ask.slice(0,90),{paper:paper?.id??null})
    const pageScope=pick.scopes.find(scope=>['page','section','paper'].includes(scope))
    const sources=pick.scopes.includes('selection')?selectionSources(paper,capture):[]
    const contextPapers=papers.filter(item=>scopedPapers.includes(item.id))
    const result:AssistantResult={text:'',sources:[],unverified:0}
    setTurns(next)
    setQuestion('')
    async function process(materials:Material[]) {
      const file=await intelligence.analyze<AssistantResult>({
        task:'copilot',prompt:([builtin?.prompt,ask].filter(Boolean).join('\n')).slice(0,6000),
        language,paper:paper?.id,papers:scopedPapers,scopes:pick.scopes,project:pick.project||undefined,
        sources:materials,history:history?prior.slice(-6).map(({role,text})=>({role,text:text.slice(0,1600)})):[],skill:personal?.id,refresh:force,
      },controller.signal,delta=>setStreamed(value=>(value+delta).slice(-55000)),count=>setUsage(value=>value+count))
      result.text=[result.text,file.text].filter(Boolean).join('\n\n')
      result.sources.push(...file.sources)
      result.unverified+=file.unverified
    }
    try {
      if(pageScope){
        let chunks=0
        for await(const batch of paperBatches(contextPapers,pageScope,controller.signal)){
          await process(chunks++===0?[...sources,...batch]:batch)
        }
        if(!chunks&&!controller.signal.aborted)await process(sources)
      }else await process(sources)
      if(controller.signal.aborted)return
      const response={role:'assistant' as const,text:result.text.slice(0,58000),sources:result.sources.slice(0,15)}
      const finished=[...next,response]
      setStreamed('')
      setTurns(finished)
      const persisted=finished.slice(-18).map(turn=>({...turn,text:turn.text.slice(0,12000),
        sources:turn.sources?.slice(0,8).map(source=>({...source,quote:source.quote.slice(0,1200),context:''}))}))
      setSession(await intelligence.save({...current,turns:persisted}))
      await refresh()
      if(result.unverified)setFailed(k('check'))
    }catch{
      if(!controller.signal.aborted)setFailed(k('failed'))
      setQuestion(ask)
    }finally{
      setStreamed('');setBusy(false);ctrl.current=null
    }
  }

  async function queue() {
    if(!proposal)return
    const {turn,destination}=proposal
    try {
      const selectedTitle=turn.text.split('\n').find(line=>line.trim())?.replace(/^#+\s*/,'').slice(0,100)||k(destination)
      await intelligence.queue([{destination,paper:paper?.id??null,title:selectedTitle,text:turn.text.slice(0,42000),
                                 sources:turn.sources??[],unverified:turn.sources?.length?0:1}])
      setProposal(undefined);await refresh();setFailed(k('queueCount'))
    } catch {setFailed(k('failed'))}
  }

  async function organize() {
    if(!turns.length||busy||!modelReady(settings))return
    const last=turns.filter(turn=>turn.role==='assistant').at(-1)
    if(!last)return
    const controller=new AbortController()
    ctrl.current=controller;setBusy(true);setFailed('')
    try{
      const output=await intelligence.analyze<SmartResult>({
        task:'propose',prompt:`Suggest useful knowledge entries from this analysis: ${last.text.slice(0,5300)}`,
        language,paper:paper?.id,papers:scopedPapers,scopes:[],sources:(last.sources??[]).filter(source=>scopedPapers.includes(source.paper))
          .map((source,index)=>({...source,id:`S${index+1}`})),targets:['node','question','evidence','idea'],
      },controller.signal,()=>{},count=>setUsage(value=>value+count))
      await intelligence.queue(output.proposals.filter(item=>item.destination!=='node'||paper).map(item=>({...item,paper:paper?.id??null})))
      await refresh();setFailed(k('queueCount'))
    }catch{if(!controller.signal.aborted)setFailed(k('failed'))}
    finally{setBusy(false);ctrl.current=null}
  }

  return <aside className="copilot-panel" style={{width}} aria-label={k('copilot')}>
    <div className="copilot-resize" role="separator" tabIndex={0} aria-label={k('copilot')} aria-orientation="vertical"
      onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')setWidth(value=>Math.max(300,Math.min(720,value+(e.key==='ArrowLeft'?20:-20))))}}
      onPointerDown={e=>{
        const node=e.currentTarget,start=e.clientX
        node.setPointerCapture(e.pointerId)
        node.onpointermove=event=>setWidth(Math.max(300,Math.min(720,width+start-event.clientX)))
        node.onlostpointercapture=()=>{node.onpointermove=null}
      }}/>
    <header className="companion-heading"><h2>{k('copilot')}</h2><button className="secondary" onClick={openSmart} disabled={!paper}>{k('smart')}</button>
      <IconButton label={k('close')} onClick={close}><X/></IconButton></header>
    <div className="copilot-controls">
      <select aria-label={k('history')} value={session?.id??''} disabled={busy} onChange={e=>changeSession(e.target.value)}>
        <option value="">{k('newSession')}</option>{sessions.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      <select aria-label={k('skills')} value={skill} onChange={e=>chooseSkill(e.target.value)}>
        <option value="">{k('skills')}</option>
        {builtins.map(item=><option key={item.slug} value={item.slug}>/{item.slug}</option>)}
        {custom.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      <button className="text-action" onClick={openSettings}>{k('model')} · {settings.ai_route==='chatgpt'?settings.plan_model:(settings.copilot_model||settings.model)||'—'}</button>
    </div>
    <Context {...{k,pick,setPick,papers,projects}} selection={Boolean(capture)} allowed={personal?.scopes}/>
    <div className="copilot-thread" ref={thread}>
      {!turns.length&&!streamed&&<p className="work-empty">{k('ask')}</p>}
      {turns.map((turn,index)=><article className={`research-turn ${turn.role}`} key={index}>
        <Markdown text={turn.text}/>
        {turn.sources?.map((source,i)=><button className="source-reference" key={i} onClick={()=>jump(source)}
          title={source.quote}>{k('source')} · {source.page} · {source.quote.slice(0,75)}</button>)}
        {turn.role==='assistant'&&<div className="inspector-actions">
          <IconButton label={k('copy')} onClick={()=>void copy(turn.text).catch(()=>{})}><Copy/></IconButton>
          <IconButton label={k('linkedDraft')} onClick={()=>setProposal({turn,destination:'note'})}><BookmarkPlus/></IconButton>
          {index===turns.length-1&&<IconButton label={k('regenerate')} disabled={busy}
            onClick={()=>trigger(turns[index-1]?.text||'',true)}><RotateCcw/></IconButton>}
        </div>}
      </article>)}
      {streamed&&<article className="research-turn assistant"><Markdown text={streamed.replace(/\[\[[^\n]*?(?:\]\]|$)/g,'')}/></article>}
    </div>
    <form className="copilot-compose" onSubmit={event=>{event.preventDefault();trigger(question)}}>
      {failed&&<p role="status" className="quiet">{failed}</p>}
      {!modelReady(settings)&&<button type="button" className="text-action" onClick={openSettings}>{k('noModel')}</button>}
      <label><input type="checkbox" checked={history} onChange={e=>setHistory(e.target.checked)}/>{k('includeHistory')}</label>
      <textarea aria-label={k('ask')} placeholder={k('ask')} rows={3} maxLength={6000} value={question} onChange={e=>setQuestion(e.target.value)}/>
      {question.startsWith('/')&&<small>{builtins.filter(item=>('/'+item.slug).startsWith(question)).map(item=>'/'+item.slug).join(' · ')}</small>}
      <footer className="inspector-actions">
        {usage>0&&<small>{usage.toLocaleString()} tokens</small>}
        {busy?<button type="button" className="secondary" onClick={()=>ctrl.current?.abort()}>{k('stop')}</button>:
          <button className="primary" disabled={!question.trim()||!modelReady(settings)}>{k('send')}</button>}
        <button type="button" className="secondary" disabled={busy||!turns.some(turn=>turn.role==='assistant')||!modelReady(settings)}
          onClick={()=>void organize()}>{k('review')}</button>
      </footer>
    </form>
    {proposal&&<Dialog title={k('linkedDraft')} closeLabel={k('close')} close={()=>setProposal(undefined)}>
      <label>{k('outputs')}<select value={proposal.destination} onChange={e=>setProposal({...proposal,destination:e.target.value as Destination})}>
        {destinations.filter(value=>paper||!['note','node','tag'].includes(value)).map(value=><option key={value} value={value}>{k(value)}</option>)}
      </select></label>
      <footer className="form-actions"><button className="primary" onClick={()=>void queue()}>{k('review')}</button></footer>
    </Dialog>}
    {scopeConfirm&&<Dialog title={k('scope')} closeLabel={k('close')} close={()=>setScopeConfirm(undefined)}>
      <p>{k('sendScope')}</p><p>{pick.scopes.map(k).join(' · ')}</p>
      <ul>{papers.filter(item=>scopedPapers.includes(item.id)).map(item=><li key={item.id}>{item.title}</li>)}</ul>
      <footer className="form-actions"><button className="primary" onClick={()=>void send(scopeConfirm.ask,scopeConfirm.force)}>{k('send')}</button></footer>
    </Dialog>}
  </aside>
}

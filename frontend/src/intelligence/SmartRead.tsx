import { useEffect,useRef,useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { Paper } from '../types'
import { modelReady } from '../types'
import type { K } from '../knowledge/strings'
import { Dialog } from '../UI'
import { WorkHeader } from './Surface'
import Markdown from './Markdown'
import { intelligence,intervals,paperBatches,sections, type Destination,type Draft,type Scope,type SmartResult } from './data'
import type { CompanionProps } from './Copilot'

const purposes=['skim','deep','theory','method','critical','literature','inspiration','custom']
const outputs:Destination[]=['summary','node','term','prerequisite','question','evidence','idea','tag']

function sectionDraft(k:K,data:SmartResult) {
  return sections.flatMap(category=>{
    const matches=data.sections.filter(section=>section.category===category)
    if(!matches.length)return []
    const unique=[...new Set(matches.map(item=>item.text))]
    return [`## ${k(category)}\n\n${unique.join('\n\n')}`]
  }).join('\n\n')
}

export default function SmartRead({paper,papers,settings,k,records,builtins,refresh,close,jump,openSettings,goInbox,claims}:
  Omit<CompanionProps,'projects'|'openSmart'> & {goInbox:()=>void;claims:{id:string;title:string;text:string}[]}) {
  const [selected,setSelected]=useState(paper?.id??'')
  const [purpose,setPurpose]=useState('deep')
  const [extra,setExtra]=useState('')
  const [claim,setClaim]=useState('')
  const [dataset,setDataset]=useState<'page'|'section'|'paper'>('paper')
  const [language,setLanguage]=useState<'zh'|'en'|'bilingual'>(settings.language==='zh'?'zh':'en')
  const [targets,setTargets]=useState<Destination[]>(['summary','node','question'])
  const [skill,setSkill]=useState('')
  const [range,setRange]=useState<{start:number;end:number}>()
  const [dialog,setDialog]=useState(false)
  const [parts,setParts]=useState<SmartResult[]>([])
  const [draft,setDraft]=useState('')
  const [usage,setUsage]=useState(0)
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState('')
  const [progress,setProgress]=useState('')
  const [paused,setPaused]=useState(false)
  const [queued,setQueued]=useState(false)
  const [reviewSelection,setReviewSelection]=useState<number[]>()
  const running=useRef<AbortController | null>(null)
  const run=useRef<{target:Paper; mode:Scope; range:{start:number;end:number}; purpose:string; targets:Destination[];
    language:'zh'|'en'|'bilingual'; prompt:string; skill?:string} | undefined>(undefined)
  const current=papers.find(item=>item.id===selected)
  const availableSkills=records.filter(item=>item.kind==='skill'&&item.enabled!==false)
  const data:SmartResult={sections:parts.flatMap(part=>part.sections),proposals:parts.flatMap(part=>part.proposals)}
  const compatible=(entry:{scopes:Scope[]})=>entry.scopes.includes(dataset)
  const builtin=builtins.find(item=>item.slug===skill&&compatible(item))
  const personal=availableSkills.find(item=>item.id===skill&&compatible({scopes:item.scopes??[]}))
  useEffect(()=>()=>running.current?.abort(),[])

  async function prepare() {
    if(!current)return
    setBusy(true);setFailed('');setProgress(k('prepare'))
    try{
      setRange(await intervals(current,dataset));setDialog(true)
    }catch{setFailed(k('failed'))}
    finally{setBusy(false);setProgress('')}
  }

  async function analyze(resume=false) {
    if(!resume){
      if(!current||!range)return
      const proposition=claims.find(item=>item.id===claim)
      run.current={target:current,mode:dataset,range,purpose,targets:[...targets],language,
        prompt:[builtin?.prompt,extra,proposition&&`Compare candidate evidence against this proposition: ${proposition.title}. ${proposition.text.slice(0,1000)}`].filter(Boolean).join('\n'),skill:personal?.id}
      setParts([]);setDraft('');setUsage(0);setQueued(false);setReviewSelection(undefined)
    }
    const configuration=run.current
    if(!configuration)return
    const saved=resume?[...parts]:[]
    const controller=new AbortController()
    running.current=controller
    setDialog(false);setBusy(true);setPaused(false);setFailed('');setProgress(k('prepare'))
    let index=0
    try{
      for await(const sources of paperBatches([configuration.target],configuration.mode,controller.signal,configuration.range)){
        index++
        if(index<=saved.length)continue
        setProgress(k('batchNum')+' '+index)
        const answer=await intelligence.analyze<SmartResult>({
          task:'smart',prompt:configuration.prompt,purpose:configuration.purpose,language:configuration.language,
          paper:configuration.target.id,papers:[configuration.target.id],scopes:[configuration.mode],
          targets:configuration.targets,skill:configuration.skill,sources,
        },controller.signal,()=>{},count=>setUsage(value=>value+count))
        saved.push(answer);setParts([...saved])
        setDraft(sectionDraft(k,{sections:saved.flatMap(item=>item.sections),proposals:[]}))
      }
      if(controller.signal.aborted)setPaused(true)
      else if(!index)setFailed(k('unsupported'))
    }catch{
      if(!controller.signal.aborted)setFailed(k('failed'))
      setPaused(true)
    }finally{setBusy(false);setProgress('');running.current=null}
  }

  async function sendToReview() {
    setFailed('')
    const target=run.current?.target
    if(!target)return
    const dedup=new Map<string,Draft>()
    for (const [index,item] of data.proposals.entries()) {
      if(reviewSelection&&!reviewSelection.includes(index))continue
      const key=item.destination+':'+item.title.trim().toLowerCase()
      if(!dedup.has(key))dedup.set(key,{...item,paper:target.id})
    }
    const items=[...dedup.values()]
    if(draft.trim()){
      const sources=data.sections.flatMap(section=>section.sources).slice(0,15)
      items.unshift({destination:'summary',paper:target.id,title:target.title,text:draft.slice(0,42000),sources,
        unverified:Math.min(100,data.sections.reduce((count,section)=>count+section.unverified,0))})
    }
    try{
      setBusy(true)
      for(let at=0;at<items.length;at+=8)await intelligence.queue(items.slice(at,at+8))
      await refresh();setQueued(true)
    }catch{setFailed(k('failed'))}
    finally{setBusy(false)}
  }

  return <section className="research-surface">
    <WorkHeader title={k('smart')} k={k} close={close}>
      {queued&&<button className="secondary" onClick={goInbox}>{k('goInbox')}</button>}
    </WorkHeader>
    <div className="smart-layout">
      <form className="smart-controls" onSubmit={event=>{event.preventDefault();void prepare()}}>
        <label>{k('choosePaper')}<select value={selected} onChange={e=>setSelected(e.target.value)} disabled={busy}>
          <option value="">{k('choose')}</option>{papers.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <label>{k('mode')}<select value={purpose} onChange={e=>setPurpose(e.target.value)}>
          {purposes.map(value=><option key={value} value={value}>{k(value)}</option>)}</select></label>
        {purpose==='custom'&&<label>{k('prompt')}<textarea rows={3} maxLength={3000} value={extra} onChange={e=>setExtra(e.target.value)}/></label>}
        <label>{k('scope')}<select value={dataset} onChange={e=>{setDataset(e.target.value as typeof dataset);setSkill('')}}>
          {['page','section','paper'].map(value=><option key={value} value={value}>{k(value)}</option>)}</select></label>
        <label>{k('language')}<select value={language} onChange={e=>setLanguage(e.target.value as typeof language)}>
          <option value="zh">简体中文</option><option value="en">English</option><option value="bilingual">{k('bilingual')}</option></select></label>
        <label>{k('skills')}<select value={skill} onChange={e=>setSkill(e.target.value)}>
          <option value="">{k('choose')}</option>
          {builtins.filter(compatible).map(item=><option key={item.slug} value={item.slug}>{item.slug}</option>)}
          {availableSkills.filter(item=>compatible({scopes:item.scopes??[]})).map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <fieldset><legend>{k('outputs')}</legend>{outputs.map(value=><label key={value}>
          <input type="checkbox" checked={targets.includes(value)} onChange={e=>setTargets(e.target.checked?[...targets,value]:targets.filter(target=>target!==value))}/>
          {k(value)}</label>)}</fieldset>
        {targets.includes('evidence')&&claims.length>0&&<label>{k('proposition')}<select value={claim} onChange={e=>setClaim(e.target.value)}>
          <option value="">{k('choose')}</option>{claims.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}
        </select></label>}
        <button type="submit" className="primary" disabled={busy||!current||!targets.length||!modelReady(settings)}><Sparkles size={15}/>{k('run')}</button>
        {!modelReady(settings)&&<button type="button" className="text-action" onClick={openSettings}>{k('noModel')}</button>}
      </form>
      <div className="smart-results">
        {busy&&<div className="inspector-actions" role="status"><p>{progress||k('sending')}</p>
          {running.current&&<button className="secondary" onClick={()=>running.current?.abort()}>{k('stop')}</button>}</div>}
        {usage>0&&<p className="quiet">{usage.toLocaleString()} tokens</p>}
        {paused&&!busy&&<button className="secondary" onClick={()=>void analyze(true)}>{k('resume')}</button>}
        {failed&&<p role="alert" className="error">{failed}</p>}
        {!data.sections.length&&!data.proposals.length&&!busy&&<p className="work-empty">{k('sendScope')}</p>}
        {draft!==''&&<section className="work-subsection">
          <h2>{k('summary')}</h2><Markdown text={draft}/>
          <details><summary>{k('edit')}</summary><textarea aria-label={k('summary')} rows={10} value={draft} onChange={e=>setDraft(e.target.value)}/></details>
          {data.sections.map((section,i)=><div key={i} className="context-chips">
            {section.sources.map((source,index)=><button className="secondary" key={index}
              onClick={()=>jump(source)} title={source.quote}>{k(section.category)} · {k('scopeLabel')} {source.page}</button>)}
            {section.unverified>0&&<small>{k('check')}</small>}
          </div>)}
        </section>}
        {data.proposals.length>0&&<section className="work-subsection"><h3>{k('modelOrigin')}</h3>
          {data.proposals.map((item,index)=><label className="proposal-option" key={index}>
            <input type="checkbox" checked={reviewSelection===undefined||reviewSelection.includes(index)} onChange={e=>{
              const base=reviewSelection??data.proposals.map((_,i)=>i)
              setReviewSelection(e.target.checked?[...new Set([...base,index])]:base.filter(i=>i!==index))
            }}/><span><b>{item.title}</b><small>{k(item.destination)} · {k(item.sources.length?'verified':'check')}</small></span>
          </label>)}</section>}
        {(draft.trim()||data.proposals.length>0)&&<button className="primary" disabled={busy||queued}
          onClick={()=>void sendToReview()}>{k(queued?'saved':'reviewAll')}</button>}
      </div>
    </div>
    {dialog&&range&&<Dialog title={k('scope')} closeLabel={k('close')} close={()=>setDialog(false)}>
      <p>{k('sendScope')}</p><p>{current?.title} · {k('scopeLabel')} {range.start}–{range.end}</p>
      <p>{targets.map(k).join(' · ')}</p>
      <footer className="form-actions"><button className="primary" onClick={()=>void analyze()}>{k('run')}</button></footer>
    </Dialog>}
  </section>
}

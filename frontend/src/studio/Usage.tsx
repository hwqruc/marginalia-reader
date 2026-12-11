import { useEffect,useState } from 'react'
import { studio,type Budget,type UsageRow } from './data'
import type { W } from './text'

const limits=[['daily','day'],['monthly','month'],['project','limitProject'],['max_chars','maxChars'],['concurrent','concurrent']] as const
export function Usage({w,project}:{w:W;project:string}) {
  const [scope,setScope]=useState(false)
  const [budget,setBudget]=useState<Budget>()
  const [rows,setRows]=useState<UsageRow[]>([])
  const [status,setStatus]=useState('')
  useEffect(()=>{
    let live=true
    void studio.usage(scope?project:undefined).then(value=>{
      if(live){setBudget(value.budget);setRows(value.rows)}
    }).catch(()=>{if(live)setStatus('failed')})
    return ()=>{live=false}
  },[project,scope])
  return <div className="studio-pane-section">
    <h2>{w('usage')}</h2>
    <select aria-label={w('usage')} value={scope?'project':'all'} onChange={e=>setScope(e.target.value==='project')}>
      <option value="all">{w('allUsage')}</option><option value="project">{w('projectUsage')}</option>
    </select>
    {rows.map((row,index)=><article className="studio-source" key={index}>
      <strong>{row.provider} · {row.model}</strong><small>{row.task}</small>
      <span>{w('day')} {row.today} · {w('month')} {row.requests} · {w('cache')} {row.cached}</span>
      <span>{w('tokens')} {row.input??'–'} / {row.output??'–'}</span>
      {row.cost!==null&&row.provider!=='chatgpt'&&<span>{w('spend')} {row.cost} {row.currency}</span>}
    </article>)}
    {budget&&<form className="studio-stack" onSubmit={e=>{e.preventDefault();void studio.budget(budget)
      .then(()=>setStatus('saved')).catch(()=>setStatus('failed'))}}>
      <p className="quiet">{w('budgetHint')}</p>
      {limits.map(([field,label])=><label key={field}>{w(label)}
        <input type="number" min={field==='concurrent'?1:0} max={field==='concurrent'?6:field==='max_chars'?500000:field==='monthly'?1000000:100000}
          value={budget[field]} onChange={e=>setBudget({...budget,[field]:e.target.valueAsNumber||0})}/></label>)}
      <button className="primary">{w('save')}</button>
    </form>}
    {status&&<p role="status">{w(status==='saved'?'saved':'failed')}</p>}
  </div>
}

import { useMemo,useState } from 'react'
import { Check,Inbox as InboxIcon,Undo2 } from 'lucide-react'
import { Dialog } from '../UI'
import type { K } from '../knowledge/strings'
import { evidenceRoles,type Item,type SourceInput } from '../knowledge/types'
import type { Paper } from '../types'
import { destinations,intelligence,type InboxRow,type SourceRow } from './data'
import { WorkHeader } from './Surface'
import Markdown from './Markdown'

export default function Inbox({rows,sources,papers,library,k,refresh,close,jump}:
  {rows:InboxRow[];sources:SourceRow[];papers:Paper[];library:Item[];k:K;refresh:()=>Promise<void>;
    close:()=>void;jump:(source:SourceInput)=>void}) {
  const [scope,setScope]=useState('pending')
  const [destination,setDestination]=useState('')
  const [paper,setPaper]=useState('')
  const [checked,setChecked]=useState<string[]>([])
  const [editing,setEditing]=useState<InboxRow>()
  const [existing,setExisting]=useState('')
  const [claim,setClaim]=useState('')
  const [role,setRole]=useState('pending')
  const [failure,setFailure]=useState('')
  const [busy,setBusy]=useState(false)
  const bySource=useMemo(()=>new Map(sources.map(source=>[source.id,source])),[sources])
  const shown=rows.filter(item=>(!scope||item.state===scope)&&(!destination||item.destination===destination)&&(!paper||item.paper===paper))
  const duplicate=(row:InboxRow)=>library.find(item=>item.kind===row.destination && (
    item.title.trim().toLowerCase()===row.title.trim().toLowerCase() || item.anchors.some(id=>row.sources.includes(id))))
  async function decide(items:InboxRow[],action:'accept'|'reject'|'defer'|'undo',merge?:string,proposition?:string) {
    setFailure('');setBusy(true)
    try{
      for(const item of items)await intelligence.decide(item.id,{action,title:item.title,text:item.text,existing:merge,proposition,role})
      setChecked([]);setEditing(undefined);await refresh()
    }catch(error){setFailure(error instanceof Error?error.message:k('failed'));await refresh().catch(()=>{})}
    finally{setBusy(false)}
  }

  return <section className="research-surface">
    <WorkHeader title={k('inbox')} k={k} close={close}>
      <button className="primary" disabled={busy||!shown.some(item=>checked.includes(item.id)&&item.state!=='accepted')}
        onClick={()=>void decide(shown.filter(item=>checked.includes(item.id)&&item.state!=='accepted'),'accept')}><Check size={15}/>{k('batch')}</button>
    </WorkHeader>
    <div className="work-filters">
      <select aria-label={k('tagFilter')} value={scope} onChange={e=>setScope(e.target.value)}>
        <option value="">{k('all')}</option>{['pending','deferred','accepted','rejected'].map(item=><option key={item} value={item}>{k(item)}</option>)}
      </select>
      <select aria-label={k('outputs')} value={destination} onChange={e=>setDestination(e.target.value)}>
        <option value="">{k('outputs')}</option>{destinations.map(item=><option value={item} key={item}>{k(item)}</option>)}
      </select>
      <select aria-label={k('papers')} value={paper} onChange={e=>setPaper(e.target.value)}>
        <option value="">{k('papers')}</option>{papers.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      {shown.some(item=>item.state!=='accepted')&&<label><input type="checkbox"
        checked={shown.filter(item=>item.state!=='accepted').every(item=>checked.includes(item.id))}
        onChange={e=>setChecked(e.target.checked?shown.filter(item=>item.state!=='accepted').map(item=>item.id):[])}/>{k('selectAll')}</label>}
    </div>
    <div className="research-scroll inbox-list">
      {!shown.length&&<div className="work-empty"><InboxIcon/>{k('firstReview')}</div>}
      {failure&&<p role="alert" className="error">{failure}</p>}
      {shown.map(item=><article className="inbox-item" key={item.id}>
        <div className="inbox-check">{item.state!=='accepted'&&<input type="checkbox" aria-label={item.title}
          checked={checked.includes(item.id)} onChange={e=>setChecked(e.target.checked?[...checked,item.id]:checked.filter(id=>id!==item.id))}/>}</div>
        <div>
          <small>{k(item.destination)} · {papers.find(paper=>paper.id===item.paper)?.title||k('modelOrigin')} · {k(item.state)}</small>
          <h2>{item.title}</h2><Markdown text={item.text.length>1500?item.text.slice(0,1500)+'…':item.text}/>
          {item.reason&&<p className="quiet">{k('reason')} · {item.reason}</p>}
          <p className="quiet">{k(item.sources.length&&!item.unverified?'verified':'check')}{duplicate(item)&&` · ${k('duplicate')}`}</p>
          {item.sources.map(id=>{
            const source=bySource.get(id)
            return source?<button className="source-reference" key={id} title={source.quote} onClick={()=>jump(source)}>
              {k('source')} · {source.page} · {source.quote.slice(0,100)}</button>:null
          })}
          <footer className="inspector-actions">
            {item.state==='accepted'?<button className="secondary" disabled={busy} onClick={()=>void decide([item],'undo')}><Undo2 size={14}/>{k('undo')}</button>:
              <>
                <button className="primary" disabled={busy} onClick={()=>void decide([item],'accept')}>{k('accept')}</button>
                <button className="secondary" onClick={()=>{setEditing(item);setExisting(duplicate(item)?.id??'');setClaim('');setRole('pending')}}>{k('editAccept')}</button>
                <button className="text-action" disabled={busy} onClick={()=>void decide([item],'defer')}>{k('defer')}</button>
                <button className="text-action" disabled={busy} onClick={()=>void decide([item],'reject')}>{k('reject')}</button>
              </>}
          </footer>
        </div>
      </article>)}
    </div>
    {editing&&<Dialog title={k('editAccept')} closeLabel={k('close')} close={()=>setEditing(undefined)}>
      <form onSubmit={e=>{e.preventDefault();void decide([editing],'accept',existing||undefined,claim||undefined)}}>
        <label>{k('title')}<input required value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label>
        <label>{k('body')}<textarea rows={7} value={editing.text} onChange={e=>setEditing({...editing,text:e.target.value})}/></label>
        {['node','question','evidence'].includes(editing.destination)&&<label>{k('merge')}<select value={existing} onChange={e=>setExisting(e.target.value)}>
          <option value="">{k('choose')}</option>{library.filter(item=>item.kind===editing.destination&&
            (item.kind!=='node'||item.paper===editing.paper)).map(item=><option key={item.id} value={item.id}>{item.title||k('untitled')}</option>)}
        </select></label>}
        {editing.destination==='evidence'&&<div className="form-grid">
          <label>{k('proposition')}<select value={claim} onChange={e=>setClaim(e.target.value)}>
            <option value="">{k('choose')}</option>
            {library.filter(item=>item.kind==='proposition').map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <label>{k('stack')}<select value={role} onChange={e=>setRole(e.target.value)} disabled={!claim}>
            {evidenceRoles.map(item=><option key={item} value={item}>{k(item)}</option>)}
          </select></label>
        </div>}
        <footer className="form-actions"><button className="primary" disabled={busy}>{k('accept')}</button></footer>
      </form>
    </Dialog>}
  </section>
}

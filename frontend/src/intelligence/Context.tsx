import type { Paper } from '../types'
import type { K } from '../knowledge/strings'
import { allScopes, type ScopePick, type Scope } from './data'

export default function Context({k,pick,setPick,papers,projects,selection,allowed}:
  {k:K;pick:ScopePick;setPick:(pick:ScopePick)=>void;papers:Paper[];projects:{id:string;title:string}[];
    selection:boolean;allowed?:Scope[]}) {
  const displayed=allowed?allScopes.filter(scope=>allowed.includes(scope)):allScopes
  return <details className="context-settings">
    <summary>{k('scope')} <span>{pick.scopes.map(k).join(' · ') || '—'}</span></summary>
    <div className="context-grid">
      {displayed.map(scope=><label key={scope}>
        <input type="checkbox" disabled={scope==='selection'&&!selection} checked={pick.scopes.includes(scope)}
          onChange={event=>setPick({...pick,scopes:event.target.checked?
            [...pick.scopes.filter(value=>!(['page','paper','section'].includes(scope)&&['page','paper','section'].includes(value))),scope]:
            pick.scopes.filter(value=>value!==scope)})}/>{k(scope)}
      </label>)}
    </div>
    {pick.scopes.includes('project')&&<label>{k('project')}<select value={pick.project} onChange={e=>setPick({...pick,project:e.target.value})}>
      <option value="">{k('choose')}</option>{projects.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}
    </select></label>}
    <label>{k('choosePaper')}<select value="" onChange={e=>{if(e.target.value&&!pick.papers.includes(e.target.value)&&pick.papers.length<8)setPick({...pick,papers:[...pick.papers,e.target.value]})}}>
      <option value="">{k('choose')}</option>{papers.filter(paper=>!pick.papers.includes(paper.id)).map(paper=><option key={paper.id} value={paper.id}>{paper.title}</option>)}
    </select></label>
    <div className="context-chips">{pick.papers.map(id=><button key={id} className="secondary" type="button"
      onClick={()=>setPick({...pick,papers:pick.papers.filter(value=>value!==id)})}>{papers.find(paper=>paper.id===id)?.title} ×</button>)}</div>
  </details>
}

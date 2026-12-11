import { useState } from 'react'
import { ArrowUpRight, CornerUpLeft, Copy, ExternalLink } from 'lucide-react'
import { copy, download, IconButton } from '../UI'
import type { Paper } from '../types'
import type { useAssist } from './assist'
import type { K } from './strings'
import type { Item, Link, Snapshot, Source, Workspace } from './types'

export type WorkProps = {
  snapshot:Snapshot; papers:Paper[]; k:K; ready:boolean; refresh:()=>Promise<void>; close:()=>void
  edit:(item:Item, target?:string)=>void; jump:(source:Source)=>void
  convert:(item:Item, kind:'node'|'question'|'evidence'|'proposition')=>void
}

export function WorkHeader({kind,k,close,children}:{kind:Exclude<Workspace,'read'>;k:K;close:()=>void;children:React.ReactNode}) {
  return <header className="work-header">
    <div><IconButton label={k('read')} onClick={close}><CornerUpLeft/></IconButton><h1>{k(kind)}</h1></div>
    <div className="work-actions">{children}</div>
  </header>
}

export function SourceCards({item,snapshot,papers,k,jump,preferTranslation=false}:
  Pick<WorkProps,'snapshot'|'papers'|'k'|'jump'> & {item:Item;preferTranslation?:boolean}) {
  const [translated,setTranslated]=useState(preferTranslation)
  const sources = item.anchors.flatMap(id=>{
    const source=snapshot.sources.find(value=>value.id===id)
    return source?[source]:[]
  })
  return <div className="source-cards">
    {sources.map(source=>{
      const paper=papers.find(value=>value.id===source.paper)
      return <section className="source-card" key={source.id}>
        <header>
          <button className="source-link" onClick={()=>jump(source)}>
            <ExternalLink size={13}/>{paper?.title ?? k('paper')} · {k('pages')} {source.page}{source.printed_page && ` (${source.printed_page})`}
          </button>
          <IconButton label={k('copyCitation')} onClick={()=>void copy(citation(paper,source)).catch(()=>{})}><Copy/></IconButton>
        </header>
        {paper?.author && <small>{paper.author}{paper.year && ` (${paper.year})`}</small>}
        <blockquote>{translated && source.translation ? source.translation : source.quote}</blockquote>
        {source.translation && <button className="text-action" onClick={()=>setTranslated(!translated)}>{k(translated?'original':'translation')}</button>}
      </section>
    })}
    {item.verification==='unverified' && <p role="status" className="quiet">{k('quoteMissing')}</p>}
  </div>
}

export function citation(paper:Paper|undefined, source:Source) {
  const who = [paper?.author,paper?.year].filter(Boolean).join(', ') || paper?.title || 'PDF'
  return `“${source.quote}” (${who}, p. ${source.printed_page || source.page}${source.printed_page?'':' [PDF]'}).`
}

export function RelatedSelect({items,k,onSelect,label,value=''}:
  {items:Item[];k:K;onSelect:(id:string)=>void;label:string;value?:string}) {
  return <label>{k(label)}<select value={value} onChange={e=>onSelect(e.target.value)}>
    <option value="">{k('choose')}</option>{items.map(item=><option key={item.id} value={item.id}>{item.title || k('untitled')}</option>)}
  </select></label>
}

export function AnalysisState({assist,k}:{assist:ReturnType<typeof useAssist>;k:K}) {
  return <>
    {assist.busy && <div className="analysis-state" role="status">{k('thinking')}
      <button className="secondary" onClick={assist.cancel}>{k('stop')}</button></div>}
    {assist.error && <p role="alert" className="error">{k(assist.error==='cancelled'?'cancelled':'failed')}</p>}
    {assist.usage>0 && <p className="quiet">{k('tokenUsage')} {assist.usage.toLocaleString()}</p>}
  </>
}

export function ExportMenu({k,formats,perform}:{k:K;formats:string[];perform:(format:string)=>void}) {
  return <label className="inline-field">{k('export')}
    <select value="" aria-label={k('export')} onChange={event=>{if(event.target.value)perform(event.target.value)}}>
      <option value="">{k('choose')}</option>
      {formats.map(format=><option key={format} value={format}>{format.toUpperCase()}</option>)}
    </select>
  </label>
}

export function displayTitle(item:Item,k:K) {
  return item.title || k(item.kind==='question'?'later':'untitled')
}

export function groupLinks(links:Link[], to:string) {
  return links.filter(link=>link.to_id===to)
}

export function exportText(filename:string,format:string,data:string) {
  const mime:Record<string,string> = {json:'application/json',md:'text/markdown',csv:'text/csv',svg:'image/svg+xml',bib:'application/x-bibtex'}
  download(data,filename+'.'+format,(mime[format]??'text/plain')+';charset=utf-8')
}

export function Backlink({jump,title}:{jump:()=>void;title:string}) {
  return <button className="text-action" onClick={jump}>{title}<ArrowUpRight size={14}/></button>
}

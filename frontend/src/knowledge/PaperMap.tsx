import { useEffect, useRef, useState } from 'react'
import { BoxSelect, Columns2, GitBranch, Link2, Minus, Plus, Redo2, Undo2 } from 'lucide-react'
import { Dialog, IconButton } from '../UI'
import { getPageText, openPdf } from '../pdf'
import type { Paper } from '../types'
import { useAssist, type MapResult, type Material } from './assist'
import { AnalysisState, displayTitle, ExportMenu, exportText, RelatedSelect, SourceCards, WorkHeader, type WorkProps } from './common'
import EntryEditor from './EntryEditor'
import { knowledgeApi } from './store'
import { builtInTemplates, newItem, nodeRelations, nodeTypes, type Item, type Link } from './types'

type Graph = {nodes:Item[];links:Link[]}
const nodeWidth=194
const nodeHeight=93
const keyOf=(edge:Link)=>edge.from_id+':'+edge.to_id

function geometry(graph:Graph) {
  return {w:Math.max(690,...graph.nodes.map(node=>node.x+235)),h:Math.max(525,...graph.nodes.map(node=>node.y+142))}
}

function arrange(graph:Graph, template:string[]) {
  const depth=new Map(graph.nodes.map(node=>[node.id,0]))
  for (let pass=0;pass<Math.min(graph.nodes.length,6);pass++) {
    for (const edge of graph.links) {
      const from=depth.get(edge.from_id) ?? 0
      const to=depth.get(edge.to_id) ?? 0
      if (to<=from && from<5) depth.set(edge.to_id,from+1)
    }
  }
  const rows=new Map<number,number>()
  return [...graph.nodes].sort((a,b)=>template.indexOf(a.category)-template.indexOf(b.category)).map(node=>{
    const column=graph.links.length ? depth.get(node.id) ?? 0 : Math.max(0,template.indexOf(node.category))%4
    const row=rows.get(column) ?? 0
    rows.set(column,row+1)
    return {...node,x:30+column*228,y:36+row*128}
  })
}

function svgGraph(graph:Graph,k:WorkProps['k']) {
  const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]!))
  const {w,h}=geometry(graph)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs><marker id="end" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path fill="#48634f" d="M0 0L10 5L0 10Z"/></marker></defs>
  <rect width="100%" height="100%" fill="#f2f1eb"/>
  ${graph.links.map(edge=>{
    const a=graph.nodes.find(node=>node.id===edge.from_id),b=graph.nodes.find(node=>node.id===edge.to_id)
    if(!a||!b)return ''
    return `<path fill="none" stroke="#48634f" stroke-width="2" marker-end="url(#end)" d="M${a.x+nodeWidth} ${a.y+46} L${b.x} ${b.y+46}"/>
      <text x="${(a.x+nodeWidth+b.x)/2}" y="${(a.y+b.y)/2+39}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#344c3b">${escape(k(edge.relation))}</text>`
  }).join('')}
  ${graph.nodes.map(node=>{
    const words=displayTitle(node,k)
    return `<g transform="translate(${node.x} ${node.y})"><rect width="${nodeWidth}" height="${nodeHeight}" rx="6" fill="#fffefa" stroke="#48634f"/>
      <text x="12" y="22" font-size="11" fill="#48634f" font-family="sans-serif">${escape(k(node.category))}</text>
      <text x="12" y="46" font-size="13" fill="#252a24" font-family="sans-serif">${escape(words.slice(0,24))}</text>
      <text x="12" y="65" font-size="13" fill="#252a24" font-family="sans-serif">${escape(words.slice(24,46))}</text></g>`
  }).join('')}</svg>`
}

export default function PaperMap(props:WorkProps & {paper?:Paper;split:boolean; toggleSplit:()=>void; focus:string;setFocus:(id:string)=>void}) {
  const {paper,snapshot,papers,k,ready,refresh,jump,close,convert,split,toggleSplit,focus,setFocus}=props
  const [editing,setEditing]=useState<Item>()
  const [templateId,setTemplateId]=useState('free')
  const [custom,setCustom]=useState(false)
  const [customName,setCustomName]=useState('')
  const [customTypes,setCustomTypes]=useState<string[]>([])
  const [query,setQuery]=useState('')
  const [zoom,setZoom]=useState(1)
  const [range,setRange]=useState<'chapter'|'visited'|'entire'>('chapter')
  const [scope,setScope]=useState<{start:number;end:number}>()
  const [findingScope,setFindingScope]=useState(false)
  const [to,setTo]=useState('')
  const [relation,setRelation]=useState('supports')
  const [drag,setDrag]=useState<{id:string;x:number;y:number}>()
  const [failure,setFailure]=useState(false)
  const [busy,setBusy]=useState(false)
  const [historyTick,setHistoryTick]=useState(0)
  const history=useRef<{undo:Graph[];redo:Graph[]}>({undo:[],redo:[]})
  const assist=useAssist()
  const scroll=useRef<HTMLDivElement>(null)
  const movement=useRef<{x:number;y:number;left:number;top:number} | undefined>(undefined)
  const progressDrag=useRef<{id:string;x:number;y:number}|undefined>(undefined)
  const templates=snapshot.items.filter(item=>item.kind==='template' && item.category==='map')
  const template=builtInTemplates[templateId] ?? templates.find(item=>item.id===templateId)?.tags ?? []
  const nodes=snapshot.items.filter(item=>item.kind==='node' && item.paper===paper?.id)
  const links=snapshot.links.filter(edge=>nodes.some(node=>node.id===edge.from_id)&&nodes.some(node=>node.id===edge.to_id))
  const graph={nodes,links}
  const current=nodes.find(node=>node.id===focus) ?? nodes[0]
  const related=current?links.filter(edge=>edge.from_id===current.id || edge.to_id===current.id):[]
  const view={nodes:nodes.map(node=>node.id===drag?.id?{...node,x:drag.x,y:drag.y}:node),links}
  const {w,h}=geometry(view)

  useEffect(()=>{history.current={undo:[],redo:[]};setHistoryTick(value=>value+1)},[paper?.id])

  function remember() {
    history.current.undo=[...history.current.undo.slice(-29),graph]
    history.current.redo=[]
    setHistoryTick(value=>value+1)
  }

  async function change(work:()=>Promise<unknown>) {
    setFailure(false);setBusy(true)
    try {await work();remember();await refresh()}
    catch {setFailure(true);await refresh().catch(()=>{})}
    finally {setBusy(false)}
  }

  async function restore(undo:boolean) {
    const from=undo?history.current.undo:history.current.redo
    const target=from.at(-1)
    if(!target||busy)return
    setBusy(true);setFailure(false)
    try {
      for(const node of nodes) if(!target.nodes.some(wanted=>wanted.id===node.id)) await knowledgeApi.remove(node)
      for(const node of target.nodes) await knowledgeApi.save(node)
      for(const edge of links) if(!target.links.some(wanted=>keyOf(wanted)===keyOf(edge))) await knowledgeApi.unlink(edge)
      for(const edge of target.links) await knowledgeApi.link(edge)
      from.pop();(undo?history.current.redo:history.current.undo).push(graph)
      setHistoryTick(value=>value+1)
      await refresh()
    } catch {setFailure(true)}
    finally {setBusy(false)}
  }

  async function selectScope(next:typeof range) {
    if(!paper)return
    setRange(next);setFailure(false)
    if(next!=='chapter') {setScope({start:1,end:next==='entire'?paper.pages:paper.page});return}
    setFindingScope(true)
    const task=openPdf({url:`/api/papers/${paper.id}/pdf`})
    try {
      const document=await task.promise
      const outline=await document.getOutline()
      const starts=[1,document.numPages+1]
      if(!outline?.length){setScope({start:paper.page,end:paper.page});return}
      for (const entry of outline ?? []) {
        const dest=typeof entry.dest==='string'?await document.getDestination(entry.dest):entry.dest
        const ref=dest?.[0]
        if(ref!=null) starts.push((typeof ref==='number'?ref:await document.getPageIndex(ref))+1)
      }
      const bounds=[...new Set(starts)].sort((a,b)=>a-b)
      const after=bounds.findIndex(value=>value>paper.page)
      setScope(after>0?{start:bounds[after-1],end:bounds[after]-1}:{start:paper.page,end:paper.page})
    } catch {setScope({start:paper.page,end:paper.page})}
    finally {await task.destroy().catch(()=>{});setFindingScope(false)}
  }

  function generate() {
    if(!paper||!scope)return
    const {start,end}=scope
    setScope(undefined)
    void assist.run<MapResult>(async (ask,signal)=>{
      const task=openPdf({url:`/api/papers/${paper.id}/pdf`})
      const batches:Material[][]=[[]]
      let size=0
      try {
        const document=await task.promise
        for(let page=start;page<=end&&!signal.aborted;page++) {
          const text=await getPageText(document,page)
          for(let index=0;index<text.length;index+=9000) {
            const section=text.slice(index,index+9000)
            if(size+section.length>15500 || batches.at(-1)!.length>=30) {batches.push([]);size=0}
            batches.at(-1)!.push({id:`${page}:${index}`,text:section,page});size+=section.length
          }
        }
        if(signal.aborted)return
        if(!batches[0].length)throw new Error('empty')
        const inserted: {graph:MapResult; ids:Map<string,string>}[]=[]
        let count=0
        const pageCache=new Map<number,string>()
        const prior=new Map(nodes.filter(node=>node.generation_key).map(node=>[node.generation_key,node.id]))
        for(const materials of batches) {
          if(signal.aborted)return
          const output=await ask({task:'map',prompt:`${paper.title}\nPreferred node sequence: ${template.join(', ')}.`,materials})
          const batch={graph:output,ids:new Map<string,string>()}
          for(const result of output.nodes) {
            if(result.page&&!pageCache.has(result.page))pageCache.set(result.page,await getPageText(document,result.page))
            const pageText=result.page?pageCache.get(result.page) ?? '':''
            const keyBytes=new TextEncoder().encode(JSON.stringify([result.title,result.quote,result.page,result.category]))
            const digest=await crypto.subtle.digest('SHA-256',keyBytes)
            const generation_key=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('')
            const existing=prior.get(generation_key)
            if(existing){batch.ids.set(result.id,existing);continue}
            const quote=result.quote.trim().replace(/\s+/g,' ')
            const unique=Boolean(result.verified && pageText.indexOf(quote)>=0 && pageText.indexOf(quote)===pageText.lastIndexOf(quote))
            const duplicate=nodes.find(node=>node.origin==='ai' && node.title===result.title && node.text===result.text)
            if(duplicate){batch.ids.set(result.id,duplicate.id);continue}
            const order=nodes.length+count++
            const item=newItem('node',{paper:paper.id,title:result.title,text:result.text,category:result.category,
              origin:'ai',generation_key,verification:unique?'verified':'unverified',unverified_quote:unique?'':result.quote,
              x:30+(order%3)*228,y:35+Math.floor(order/3)*128})
            const saved=await knowledgeApi.save(item,unique && result.page?[{paper:paper.id,page:result.page,quote,rects:[]}]:[])
            prior.set(generation_key,saved.id)
            batch.ids.set(result.id,saved.id)
          }
          inserted.push(batch)
        }
        for(const batch of inserted) for(const edge of batch.graph.links) {
          const from=batch.ids.get(edge.start),to=batch.ids.get(edge.end)
          if(from&&to&&from!==to&&!links.some(link=>link.from_id===from&&link.to_id===to)) {
            await knowledgeApi.link({from_id:from,to_id:to,relation:edge.relation,origin:'ai',explicit:edge.explicit})
          }
        }
        remember()
      } finally {await task.destroy().catch(()=>{});await refresh()}
    })
  }

  function write(format:string) {
    if(format==='json') exportText('paper-map',format,JSON.stringify({paper, ...graph,
      sources:snapshot.sources.filter(source=>nodes.some(node=>node.anchors.includes(source.id)))},null,2))
    if(format==='md') {
      const seen=new Set<string>()
      const lines=[`# ${paper?.title ?? k('map')}`]
      function visit(node:Item) {
        if(seen.has(node.id))return
        seen.add(node.id);lines.push(`## ${displayTitle(node,k)}`,`*${k(node.category)} · ${k(node.origin)}*`,node.text)
        for(const id of node.anchors) {
          const source=snapshot.sources.find(value=>value.id===id)
          if(source)lines.push(`> ${source.quote.replace(/\n/g,'\n> ')}\n\nPDF p. ${source.page}`)
        }
        for(const edge of links.filter(value=>value.from_id===node.id)) {
          const next=nodes.find(value=>value.id===edge.to_id)
          if(next)lines.push(`- ${k(edge.relation)} → ${displayTitle(next,k)}`)
        }
        for(const edge of links.filter(value=>value.from_id===node.id)) {
          const next=nodes.find(value=>value.id===edge.to_id)
          if(next)visit(next)
        }
      }
      for(const node of nodes.filter(value=>!links.some(edge=>edge.to_id===value.id)))visit(node)
      nodes.forEach(visit)
      exportText('paper-map',format,lines.join('\n\n'))
    }
    if(format==='svg')exportText('paper-map',format,svgGraph(graph,k))
    if(format==='png'){
      const url=URL.createObjectURL(new Blob([svgGraph(graph,k)],{type:'image/svg+xml'}))
      const image=new Image()
      image.onload=()=>{
        const canvas=document.createElement('canvas')
        const scale=Math.min(2,Math.sqrt(8_000_000/(w*h)))
        canvas.width=w*scale; canvas.height=h*scale
        canvas.getContext('2d')?.drawImage(image,0,0,canvas.width,canvas.height)
        canvas.toBlob(blob=>{
          if(!blob)return
          const file=URL.createObjectURL(blob), anchor=document.createElement('a')
          anchor.href=file;anchor.download='paper-map.png';anchor.click();setTimeout(()=>URL.revokeObjectURL(file),1000)
        })
        URL.revokeObjectURL(url)
      }
      image.onerror=()=>{URL.revokeObjectURL(url);setFailure(true)}
      image.src=url
    }
  }

  return <section className="workspace map-workspace" data-history={historyTick} onKeyDown={event=>{
    if(event.target instanceof Element && event.target.closest('input,textarea,select,dialog'))return
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){
      event.preventDefault();void restore(!event.shiftKey)
    }
  }}>
    <WorkHeader kind="map" k={k} close={close}>
      {paper && <button className="secondary" onClick={toggleSplit}><Columns2 size={15}/>{k(split?'full':'split')}</button>}
      <button className="secondary" disabled={!ready || !paper || assist.busy || findingScope} title={ready?undefined:k('modelRequired')}
        onClick={()=>void selectScope('chapter')}>{k('generate')}</button>
      <button className="primary" disabled={!paper} onClick={()=>setEditing(newItem('node',{
        paper:paper!.id,category:template[nodes.length%template.length] || 'challenge',
        x:30+nodes.length%3*228,y:36+Math.floor(nodes.length/3)*128,
      }))}><Plus size={15}/>{k('newNode')}</button>
    </WorkHeader>
    <div className="work-filters">
      <input placeholder={k('find')} aria-label={k('find')} value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label={k('template')} value={templateId} onChange={e=>setTemplateId(e.target.value)}>
        {Object.keys(builtInTemplates).map(id=><option key={id} value={id}>{k(id)}</option>)}
        {templates.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      <button className="secondary" onClick={()=>{setCustomName(templates.find(item=>item.id===templateId)?.title ?? '');setCustomTypes(template);setCustom(true)}}>{k('newTemplate')}</button>
      <IconButton label={k('zoomOut')} onClick={()=>setZoom(value=>Math.max(.45,value-.15))}><Minus/></IconButton>
      <span className="zoom-value">{Math.round(zoom*100)}%</span>
      <IconButton label={k('zoomIn')} onClick={()=>setZoom(value=>Math.min(2,value+.15))}><Plus/></IconButton>
      <IconButton label={k('layout')} disabled={busy||!nodes.length} onClick={()=>void change(()=>Promise.all(arrange(graph,template).map(node=>knowledgeApi.save(node))))}><BoxSelect/></IconButton>
      <IconButton label={k('undo')} disabled={busy||!history.current.undo.length} onClick={()=>void restore(true)}><Undo2/></IconButton>
      <IconButton label={k('redo')} disabled={busy||!history.current.redo.length} onClick={()=>void restore(false)}><Redo2/></IconButton>
      {nodes.length>0 && <ExportMenu k={k} formats={['svg','png','md','json']} perform={write}/>}
    </div>
    <div className="map-layout">
      <div className="map-desk" aria-label={k('graph')} ref={scroll}
        onPointerDown={e=>{
          if((e.target as HTMLElement).closest('.graph-node') || !scroll.current || e.button!==0)return
          movement.current={x:e.clientX,y:e.clientY,left:scroll.current.scrollLeft,top:scroll.current.scrollTop}
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e=>{
          if(!movement.current||!scroll.current)return
          const origin=movement.current
          scroll.current.scrollTo(origin.left+origin.x-e.clientX,origin.top+origin.y-e.clientY)
        }}
        onLostPointerCapture={()=>{movement.current=undefined}}>
        {!nodes.length && <div className="work-empty"><GitBranch/>{k(paper?'noMap':'noPaper')}</div>}
        {nodes.length>0 && <div style={{width:w*zoom,height:h*zoom}}><div className="graph-board" style={{
          width:w,height:h,transform:`scale(${zoom})`}}>
          <svg className="graph-lines" width={w} height={h} aria-hidden="true">
            <defs><marker id="map-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z"/></marker></defs>
            {links.map(edge=>{
              const a=view.nodes.find(node=>node.id===edge.from_id),b=view.nodes.find(node=>node.id===edge.to_id)
              if(!a||!b)return null
              const right=b.x>=a.x
              const from=a.x+(right?nodeWidth:0),to=b.x+(right?0:nodeWidth)
              const y=a.y+45,end=b.y+45
              const bend=Math.max(20,Math.abs(to-from)/2)*(right?1:-1)
              return <g key={keyOf(edge)} data-origin={edge.origin}>
                <path d={`M${from} ${y} C${from+bend} ${y} ${to-bend} ${end} ${to} ${end}`} markerEnd="url(#map-arrow)"/>
                <text x={(from+to)/2} y={Math.abs(y-end)<30?Math.min(a.y,b.y)-5:(y+end)/2-8}>{k(edge.relation)}</text>
              </g>
            })}
          </svg>
          {view.nodes.filter(node=>!query||[node.title,node.text,k(node.category)].join(' ').toLowerCase().includes(query.toLowerCase())).map(node=>
            <button type="button" className="graph-node" key={node.id} aria-current={node.id===current?.id}
              style={{left:node.x,top:node.y,width:nodeWidth,minHeight:nodeHeight}}
              onKeyDown={event=>{
                const offsets:Record<string,[number,number]>={ArrowLeft:[-14,0],ArrowRight:[14,0],ArrowUp:[0,-14],ArrowDown:[0,14]}
                const delta=offsets[event.key]
                if(delta&&!busy){event.preventDefault();void change(()=>knowledgeApi.save({...node,
                  x:Math.max(0,Math.min(20000,node.x+delta[0])),y:Math.max(0,Math.min(20000,node.y+delta[1]))}))}
              }}
              onClick={()=>setFocus(node.id)} onDoubleClick={()=>setEditing(node)}
              onPointerDown={event=>{
                if(event.button!==0)return
                const start={x:event.clientX,y:event.clientY}
                const element=event.currentTarget
                element.setPointerCapture(event.pointerId)
                element.onpointermove=move=>{
                  if(Math.abs(move.clientX-start.x)+Math.abs(move.clientY-start.y)<5 && !progressDrag.current)return
                  const next={id:node.id,x:Math.max(0,Math.min(20000,node.x+(move.clientX-start.x)/zoom)),
                    y:Math.max(0,Math.min(20000,node.y+(move.clientY-start.y)/zoom))}
                  progressDrag.current=next;setDrag(next)
                }
                element.onlostpointercapture=()=>{
                  element.onpointermove=null
                  const position=progressDrag.current
                  progressDrag.current=undefined;setDrag(undefined)
                  if(position)void change(()=>knowledgeApi.save({...node,...position}))
                }
              }}>
              <small>{k(node.category)}</small><strong>{displayTitle(node,k)}</strong>
              {!node.collapsed && <span>{node.text}</span>}
            </button>)}
        </div></div>}
      </div>
      <aside className="map-inspector">
        {paper && <p className="work-caption">{paper.title}</p>}
        {current && <>
          <div className="inspector-title"><h2>{displayTitle(current,k)}</h2><button className="text-action" onClick={()=>setEditing(current)}>{k('edit')}</button></div>
          <p className="quiet">{k(current.origin)}{current.edited && ` · ${k('edited')}`}{current.verification!=='manual' && ` · ${k(current.verification)}`}</p>
          {current.text && <p className="work-prose">{current.text}</p>}
          <SourceCards item={current} {...{snapshot,papers,k,jump}}/>
          {current.anchors.length>0 && <div className="inspector-actions">
            <button className="secondary" onClick={()=>convert(current,'evidence')}>{k('asEvidence')}</button>
            <button className="secondary" onClick={()=>convert(current,'question')}>{k('asQuestion')}</button>
          </div>}
          <button className="text-action" onClick={()=>void change(()=>knowledgeApi.save({...current,collapsed:!current.collapsed}))}>
            {k(current.collapsed?'expand':'collapse')}</button>
          <section className="work-subsection"><h3>{k('connect')}</h3>
            <RelatedSelect items={nodes.filter(node=>node.id!==current.id)} value={to} label="to" onSelect={setTo} k={k}/>
            <select aria-label={k('relation')} value={relation} onChange={e=>setRelation(e.target.value)}>
              {nodeRelations.map(value=><option key={value} value={value}>{k(value)}</option>)}</select>
            <button className="secondary" disabled={!to||to===current.id||busy} onClick={()=>void change(()=>knowledgeApi.link({
              from_id:current.id,to_id:to,relation,origin:'user',
            }))}><Link2 size={14}/>{k('link')}</button>
            {related.map(edge=>{
              const other=nodes.find(node=>node.id===(edge.from_id===current.id?edge.to_id:edge.from_id))
              return <div className="related-row" key={keyOf(edge)}>
                <select aria-label={k('relation')} value={edge.relation} onChange={e=>void change(()=>knowledgeApi.link({...edge,relation:e.target.value,origin:'user',explicit:false}))}>
                  {nodeRelations.map(value=><option key={value} value={value}>{k(value)}</option>)}</select>
                <button onClick={()=>other&&setFocus(other.id)}>{other?.title}</button>
                {edge.origin==='ai' && <small>{k(edge.explicit?'explicit':'inferred')}</small>}
                <button className="text-action" onClick={()=>void change(()=>knowledgeApi.unlink(edge))}>{k('unlink')}</button>
              </div>
            })}
          </section>
        </>}
        <AnalysisState {...{assist,k}}/>
        {failure && <p className="error" role="alert">{k('failed')}</p>}
      </aside>
    </div>
    {editing && <EntryEditor item={editing} library={snapshot.items} k={k}
      close={()=>setEditing(undefined)} finish={async saved=>{remember();setFocus(saved.id);setEditing(undefined);await refresh()}}/>}
    {scope && <Dialog title={k('generate')} closeLabel={k('close')} close={()=>setScope(undefined)}>
      <p>{k('confirmScope')}</p>
      <label>{k('scope')}<select value={range} disabled={findingScope} onChange={e=>void selectScope(e.target.value as typeof range)}>
        {(['chapter','visited','entire'] as const).map(value=><option key={value} value={value}>{k(value)}</option>)}</select></label>
      <p>{paper?.title} · {k('pages')} {scope.start}–{scope.end}</p>
      <footer className="form-actions"><button className="primary" disabled={findingScope} onClick={generate}>{k('start')}</button></footer>
    </Dialog>}
    {custom && <Dialog title={k('newTemplate')} closeLabel={k('close')} close={()=>setCustom(false)}>
      <form onSubmit={e=>{
        e.preventDefault()
        const previous=templates.find(item=>item.id===templateId)
        void knowledgeApi.save({...previous ?? newItem('template',{category:'map'}),title:customName,tags:customTypes})
          .then(async saved=>{setTemplateId(saved.id);setCustom(false);await refresh()}).catch(()=>setFailure(true))
      }}>
        <label>{k('title')}<input required value={customName} onChange={e=>setCustomName(e.target.value)}/></label>
        <label>{k('nodeTypes')}<select value="" onChange={e=>{if(e.target.value)setCustomTypes([...customTypes,e.target.value])}}>
          <option value="">{k('choose')}</option>{nodeTypes.map(value=><option key={value} value={value}>{k(value)}</option>)}</select></label>
        <ol>{customTypes.map((value,index)=><li key={index}>{k(value)} <button type="button" className="text-action"
          onClick={()=>setCustomTypes(customTypes.filter((_,i)=>i!==index))}>{k('delete')}</button></li>)}</ol>
        <footer className="form-actions"><button className="primary">{k('save')}</button></footer>
      </form>
    </Dialog>}
  </section>
}

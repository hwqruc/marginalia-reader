import { useState } from 'react'
import { ArrowDown, ArrowUp, Columns3, ListFilter, Pencil, Plus, Scale, Table2 } from 'lucide-react'
import { Dialog, IconButton } from '../UI'
import type { Paper } from '../types'
import { useAssist,type Findings } from './assist'
import { AnalysisState,citation,displayTitle,ExportMenu,exportText,RelatedSelect,SourceCards,WorkHeader,type WorkProps } from './common'
import { knowledgeApi } from './store'
import { evidenceRoles,newItem,type Item,type Link } from './types'

function csv(value:string|number) {
  const string=String(value)
  return '"'+(/^[\t\r\n=+@-]|^\s+[=+@-]/.test(string)?"'":'')+string.replace(/"/g,'""')+'"'
}

function bibliography(paper:Paper) {
  const authors=paper.author.split(/;| and /).map(author=>author.trim()).filter(Boolean)
    .map(author=>{
      if(author.includes(','))return author
      const parts=author.split(/\s+/)
      return parts.length===1?author:`${parts.at(-1)}, ${parts.slice(0,-1).map(part=>part[0]+'.').join(' ')}`
    })
  return `${authors.join(', ')} (${paper.year}). *${paper.title}*.${paper.doi ? ' https://doi.org/'+paper.doi : ''}`
}

export default function EvidenceBank(props:WorkProps & {focus:string;setFocus:(id:string)=>void}) {
  const {snapshot,papers,k,close,edit,refresh,jump,convert,ready,focus,setFocus}=props
  const [project,setProject]=useState('')
  const [claim,setClaim]=useState('')
  const [needle,setNeedle]=useState('')
  const [role,setRole]=useState('')
  const [matrix,setMatrix]=useState(false)
  const [dragged,setDragged]=useState('')
  const [failure,setFailure]=useState(false)
  const [review,setReview]=useState(false)
  const [analysis,setAnalysis]=useState<Findings>()
  const assist=useAssist()
  const allProjects=snapshot.items.filter(item=>item.kind==='project')
  const allClaims=snapshot.items.filter(item=>item.kind==='proposition')
  const claims=allClaims.filter(item=>!project || snapshot.links.some(link=>link.from_id===item.id&&link.to_id===project))
    .sort((a,b)=>a.order-b.order||a.created.localeCompare(b.created))
  const proposition=claims.find(item=>item.id===claim)
  const paperById=new Map(papers.map(paper=>[paper.id,paper]))
  const sources=new Map(snapshot.sources.map(source=>[source.id,source]))
  const currentLinks=snapshot.links.filter(link=>proposition?link.to_id===proposition.id:claims.some(item=>item.id===link.to_id))
  const entries=snapshot.items.filter(item=>item.kind==='evidence')
  const relevant=entries.filter(item=>claim==='unfiled'
    ? !snapshot.links.some(link=>link.from_id===item.id&&allClaims.some(value=>value.id===link.to_id))
    : !proposition&&!project || currentLinks.some(link=>link.from_id===item.id))
    .sort((a,b)=>a.order-b.order||b.created.localeCompare(a.created))
  const roleOf=(id:string)=>currentLinks.find(link=>link.from_id===id)?.relation ?? 'pending'
  const shown=relevant.filter(item=>(!role||currentLinks.some(link=>link.from_id===item.id&&link.relation===role)||
      (role==='pending'&&!currentLinks.some(link=>link.from_id===item.id)))
    && (!needle || [item.title,item.text,item.tags.join(' '),...item.anchors.map(id=>{
      const source=sources.get(id)
      return source ? [source.quote,source.translation,paperById.get(source.paper)?.title].join(' ') : ''
    })].join(' ').toLowerCase().includes(needle.toLowerCase())))
  const selected=shown.find(item=>item.id===focus)
  const materials=relevant.filter(item=>item.anchors.length).slice(0,20).map(item=>({
    id:item.id,text:item.anchors.map(id=>{
      const source=sources.get(id)
      return source?`${paperById.get(source.paper)?.title ?? ''} PDF p. ${source.page}\n${source.quote}`:''
    }).filter(Boolean).join('\n').slice(0,1700),
  })).filter(item=>item.text)
  const linkFor=(item:Item)=>snapshot.links.filter(link=>link.from_id===item.id&&allClaims.some(value=>value.id===link.to_id))

  async function change(work:()=>Promise<unknown>) {
    setFailure(false)
    try {await work();await refresh()}
    catch {setFailure(true)}
  }

  function setRelation(item:Item,to:string,relation:string) {
    if(to)void change(()=>knowledgeApi.link({from_id:item.id,to_id:to,relation,origin:'user'}))
  }

  function reorder(index:number,delta:number) {
    const next=index+delta
    if(next<0||next>=claims.length)return
    const arranged=[...claims]
    ;[arranged[index],arranged[next]]=[arranged[next],arranged[index]]
    void change(async ()=>{
      for(const [order,item] of arranged.entries()) if(item.order!==order)await knowledgeApi.save({...item,order})
    })
  }

  function exportScope(format:string) {
    const records=relevant.flatMap(item=>{
      const links=linkFor(item).filter(link=>!proposition&&!project || currentLinks.includes(link))
      const match: (Link|undefined)[]=links.length?links:[undefined]
      return item.anchors.flatMap(id=>{
        const source=sources.get(id)
        return source?match.map(edge=>({source,paper:paperById.get(source.paper),item,edge,claim:allClaims.find(value=>value.id===edge?.to_id)})):[]
      })
    })
    const documents=[...new Map(records.flatMap(record=>record.paper?[[record.paper.id,record.paper] as const]:[])).values()]
    const heading=proposition?.title ?? allProjects.find(item=>item.id===project)?.title ?? k('evidence')
    const file='evidence-'+heading.slice(0,48)
    if(format==='json')exportText(file,format,JSON.stringify({heading,propositions:proposition?[proposition]:claims,records,documents},null,2))
    if(format==='csv'){
      const columns=['Proposition','Role','Paper','Author','Year','DOI','PDF page','Printed page','Quote','Translation','Notes','Context','Conditions','Limitations','Tags']
      const rows=records.map(({source,paper,item,edge,claim})=>[
        claim?.title ?? '',edge?.relation ?? 'pending',paper?.title ?? '',paper?.author ?? '',paper?.year ?? '',paper?.doi ?? '',
        source.page,source.printed_page ?? '',source.quote,source.translation ?? '',item.text,item.context,item.conditions,item.limits,item.tags.join(', '),
      ].map(csv).join(','))
      exportText(file,format,[columns.join(','),...rows].join('\r\n'))
    }
    if(format==='md')exportText(file,format,[
      '# '+heading,...records.map(({item,source,paper,edge,claim})=>[
        `## ${claim?.title ?? k('unfiled')} · ${k(edge?.relation ?? 'pending')}`, citation(paper,source),
        source.translation && `${k('translation')}\n\n${source.translation}`,item.text,item.context,item.conditions,item.limits,
      ].filter(Boolean).join('\n\n')), `## ${k('papers')}`,
      ...documents.map(paper=>paper.author&&paper.year?bibliography(paper):paper.title),
    ].join('\n\n'))
    if(format==='bib'){
      const escape=(value:string)=>value.replace(/[\\{}%&_$#]/g,'\\$&')
      exportText(file,format,documents.map(paper=>{
        const values={title:paper.title,author:paper.author.replaceAll(';',' and '),year:paper.year,doi:paper.doi}
        const fields=Object.entries(values).filter(([,value])=>value).map(([key,value])=>`  ${key} = {${escape(value)}}`)
        return `@misc{paper${paper.id.slice(0,12)},\n${fields.join(',\n')}\n}`
      }).join('\n\n'))
    }
  }

  function compare() {
    setReview(false)
    void assist.run<Findings>(async ask=>{
      setAnalysis(await ask({task:'evidence',prompt:(proposition?.title ?? 'Compare these entries.').slice(0,1000),materials}))
    })
  }

  return <section className="workspace evidence-workspace">
    <WorkHeader kind="evidence" k={k} close={close}>
      <IconButton label={k(matrix?'grouping':'matrix')} aria-pressed={matrix} onClick={()=>setMatrix(!matrix)}>{matrix?<Columns3/>:<Table2/>}</IconButton>
      <button className="secondary" disabled={!ready||!materials.length||assist.busy} title={ready?undefined:k('modelRequired')}
        onClick={()=>setReview(true)}><Scale size={15}/>{k('compare')}</button>
      {relevant.length>0 && <ExportMenu k={k} formats={['md','csv','json','bib']} perform={exportScope}/>}
      <button className="primary" onClick={()=>edit(newItem('proposition',{order:claims.length}),project)}><Plus size={15}/>{k('newProposition')}</button>
    </WorkHeader>
    <div className="evidence-layout">
      <nav className="claim-rail" aria-label={k('claims')}>
        <div className="claim-project">
          <RelatedSelect items={allProjects} label="project" value={project} k={k} onSelect={id=>{setProject(id);setClaim('');setFocus('')}}/>
          <IconButton label={k('newProject')} onClick={()=>edit(newItem('project'))}><Plus/></IconButton>
          {project && <IconButton label={k('edit')} onClick={()=>{const item=allProjects.find(value=>value.id===project);if(item)edit(item)}}><Pencil/></IconButton>}
        </div>
        <button className="queue-row" aria-current={!claim} onClick={()=>{setClaim('');setFocus('')}}>{k('all')}</button>
        {!project && <button className="queue-row" aria-current={claim==='unfiled'}
          onClick={()=>{setClaim('unfiled');setFocus('')}}>{k('unfiled')}</button>}
        {claims.map((item,index)=><div className="claim-row" key={item.id}>
          <button className="queue-row" aria-current={claim===item.id} onClick={()=>{setClaim(item.id);setFocus('')}}>{item.title}</button>
          <IconButton label={k('moveUp')} disabled={index===0} onClick={()=>reorder(index,-1)}><ArrowUp/></IconButton>
          <IconButton label={k('moveDown')} disabled={index===claims.length-1} onClick={()=>reorder(index,1)}><ArrowDown/></IconButton>
        </div>)}
      </nav>
      <div className="evidence-content">
        {proposition && <div className="inspector-title"><h2>{proposition.title}</h2><IconButton label={k('edit')} onClick={()=>edit(proposition)}><Pencil/></IconButton></div>}
        {proposition?.text && <p className="work-prose">{proposition.text}</p>}
        <div className="work-filters">
          <input aria-label={k('find')} placeholder={k('find')} value={needle} onChange={e=>setNeedle(e.target.value)}/>
          <select aria-label={k('stack')} value={role} onChange={e=>setRole(e.target.value)}>
            <option value="">{k('stack')}</option>{evidenceRoles.map(key=><option key={key} value={key}>{k(key)}</option>)}
          </select>
        </div>
        {!shown.length && <div className="work-empty"><ListFilter/>{k(!claims.length?'noPropositions':'empty')}</div>}
        {matrix && shown.length>0 && <div className="matrix-scroll"><table className="evidence-matrix">
          <thead><tr>{['paper','stack','source','conditions','limits'].map(key=><th scope="col" key={key}>{k(key)}</th>)}</tr></thead>
          <tbody>{shown.flatMap(item=>item.anchors.flatMap(id=>{
            const source=sources.get(id)
            const edges=proposition?currentLinks.filter(link=>link.from_id===item.id):linkFor(item)
            const roles: (Link|undefined)[]=edges.length?edges:[undefined]
            return source?roles.map(edge=><tr key={`${item.id}:${id}:${edge?.to_id}`}>
              <td><button className="source-link" onClick={()=>jump(source)}>{paperById.get(source.paper)?.title} · {source.page}</button></td>
              <td>{k(edge?.relation ?? 'pending')}{!proposition && edge && <small>{allClaims.find(value=>value.id===edge.to_id)?.title}</small>}</td>
              <td><button className="matrix-quote" onClick={()=>setFocus(item.id)}>{source.quote}</button></td>
              <td>{item.conditions || '—'}</td><td>{item.limits || '—'}</td>
            </tr>):[]
          }))}</tbody></table></div>}
        {!matrix && evidenceRoles.map(group=>{
          const items=shown.filter(item=>roleOf(item.id)===group)
          if(!items.length && (!dragged || !proposition))return null
          return <section key={group} className="evidence-group"
            onDragOver={event=>{if(proposition&&dragged)event.preventDefault()}}
            onDrop={event=>{event.preventDefault();const item=entries.find(value=>value.id===dragged)
              if(item&&proposition)setRelation(item,proposition.id,group)
              setDragged('')
            }}>
            <h3>{k(group)} <small>{items.length}</small></h3>
            {items.map(item=>{
              const source=sources.get(item.anchors[0])
              return <button type="button" className="evidence-row" aria-current={focus===item.id} key={item.id}
                draggable={Boolean(proposition)} onDragStart={event=>{setDragged(item.id);event.dataTransfer.setData('text/plain',item.id)}}
                onDragEnd={()=>setDragged('')} onClick={()=>setFocus(item.id)}>
                <strong>{item.title || source?.quote.slice(0,138) || k('untitled')}</strong>
                <small>{source&&paperById.get(source.paper)?.title}{source&&` · ${k('pages')} ${source.page}`}</small>
              </button>
            })}
          </section>
        })}
        {selected && <section className="evidence-inspector">
          <div className="inspector-title"><h2>{displayTitle(selected,k)}</h2><IconButton label={k('edit')} onClick={()=>edit(selected)}><Pencil/></IconButton></div>
          <SourceCards item={selected} {...{snapshot,papers,k,jump}}/>
          <div className="inspector-actions">
            <button className="secondary" onClick={()=>convert(selected,'question')}>{k('contradiction')}</button>
            <RelatedSelect items={allClaims} label="link" k={k} onSelect={id=>setRelation(selected,id,'pending')}/>
          </div>
          {linkFor(selected).map(edge=><div className="related-row" key={edge.to_id}>
            <strong>{allClaims.find(item=>item.id===edge.to_id)?.title}</strong>
            <select aria-label={k('stack')} value={edge.relation} onChange={e=>setRelation(selected,edge.to_id,e.target.value)}>
              {evidenceRoles.map(key=><option key={key} value={key}>{k(key)}</option>)}</select>
            <button className="text-action" onClick={()=>void change(()=>knowledgeApi.unlink(edge))}>{k('unlink')}</button>
          </div>)}
          {(['text','context','conditions','limits'] as const).map(key=>selected[key]&&<p className="work-prose" key={key}>
            <b>{k(key==='text'?'user':key)} </b>{selected[key]}</p>)}
        </section>}
        {analysis && <section className="work-subsection"><h3>{k('ai')}</h3>
          {analysis.findings.map((finding,index)=><div className="ai-turn" key={index}><p>{finding.text}</p>
            <div className="inspector-actions">{finding.references.map(id=>{
              const entry=entries.find(item=>item.id===id), source=entry&&sources.get(entry.anchors[0])
              return source?<button className="text-action" key={id} onClick={()=>jump(source)}>
                {paperById.get(source.paper)?.title} · {source.page}</button>:null
            })}</div></div>)}
        </section>}
        <AnalysisState {...{assist,k}}/>
        {failure && <p role="alert" className="error">{k('failed')}</p>}
      </div>
    </div>
    {review && <Dialog title={k('compare')} closeLabel={k('close')} close={()=>setReview(false)}>
      <p>{k('confirmScope')}</p><p>{k('directSources')} · {materials.length}</p>
      <footer className="form-actions"><button className="primary" onClick={compare}>{k('start')}</button></footer>
    </Dialog>}
  </section>
}

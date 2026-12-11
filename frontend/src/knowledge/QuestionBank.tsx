import { useMemo, useState } from 'react'
import { BookmarkPlus, CheckCircle2, CircleHelp, Pencil, Plus } from 'lucide-react'
import { Dialog, IconButton } from '../UI'
import { useAssist, type Findings } from './assist'
import { AnalysisState, displayTitle, RelatedSelect, SourceCards, WorkHeader, type WorkProps } from './common'
import { knowledgeApi } from './store'
import { newItem, questionCategories, questionStates, type Item, type Turn } from './types'

export default function QuestionBank(props:WorkProps & {focus:string; setFocus:(id:string)=>void}) {
  const {snapshot,papers,k,ready,refresh,edit,jump,close,focus,setFocus,convert}=props
  const [needle,setNeedle]=useState('')
  const [paper,setPaper]=useState('')
  const [project,setProject]=useState('')
  const [category,setCategory]=useState('')
  const [status,setStatus]=useState('')
  const [newest,setNewest]=useState(true)
  const [failure,setFailure]=useState(false)
  const [follow,setFollow]=useState('')
  const [explain,setExplain]=useState('explain')
  const [answer,setAnswer]=useState<{entry:string; turn:Turn}>()
  const [gapPrompt,setGapPrompt]=useState(false)
  const [path,setPath]=useState<string>()
  const assist=useAssist()
  const questions=snapshot.items.filter(item=>item.kind==='question')
  const projects=snapshot.items.filter(item=>item.kind==='project')
  const sourceById=useMemo(()=>new Map(snapshot.sources.map(source=>[source.id,source])),[snapshot.sources])
  const categories=[...new Set([...questionCategories,...questions.map(q=>q.category).filter(Boolean)])]
  const visible=questions.filter(item=>(!paper || item.anchors.some(id=>sourceById.get(id)?.paper===paper))
    && (!project || snapshot.links.some(link=>link.from_id===item.id && link.to_id===project))
    && (!category || (item.category||'other')===category) && (!status || (item.status||'pending')===status)
    && (!needle || [item.title,item.text,item.answer].join(' ').toLocaleLowerCase().includes(needle.toLocaleLowerCase())))
    .sort((a,b)=>newest?b.created.localeCompare(a.created):a.created.localeCompare(b.created))
  const selected=visible.find(item=>item.id===focus) ?? visible[0]
  const done=questions.filter(item=>['understood','converted'].includes(item.status)).length
  const selectedAnswer=answer && selected?.id===answer.entry ? answer.turn : undefined
  const storedPath=snapshot.items.find(item=>item.kind==='template' && item.category==='learning-path')
  const selectedLinks=selected
    ? snapshot.links.filter(link=>link.from_id===selected.id || (link.to_id===selected.id && link.relation==='related'))
    : []

  async function save(item:Item) {
    setFailure(false)
    try {await knowledgeApi.save(item);await refresh()}
    catch {setFailure(true)}
  }

  function ask() {
    if (!selected || !ready) return
    const entry=selected
    const question=follow.trim() || displayTitle(entry,k)
    void assist.run<{answer:string}>(async askModel=>{
      const sources=entry.anchors.slice(0,10).flatMap(id=>{
        const source=sourceById.get(id)
        return source?[{id,text:source.quote.slice(0,3000),page:source.page}]:[]
      })
      const history=entry.ai_turns.slice(-3).map(turn=>`Q: ${turn.question}\nA: ${turn.response}`).join('\n').slice(-3000)
      const result=await askModel({task:'question',prompt:`${explain}\n${question}\n${history}`.slice(0,6000),materials:sources})
      setAnswer({entry:entry.id,turn:{question,response:result.answer}})
      setFollow('')
    })
  }

  function analyzeGaps() {
    setGapPrompt(false)
    void assist.run<Findings>(async askModel=>{
      const result=await askModel({task:'gaps',prompt:'Create a learning sequence.',materials:questions.slice(0,60)
        .filter(item=>item.title.trim()).map(item=>({id:item.id,text:`${item.title}\n${item.category}`}))})
      setPath(result.findings.map(({text,references})=>
        text+'\n'+references.map(id=>questions.find(item=>item.id===id)?.title).filter(Boolean).join(' · ')).join('\n\n'))
    })
  }

  function link(to:string,relation:string) {
    if (!selected || !to) return
    void knowledgeApi.link({from_id:selected.id,to_id:to,relation,origin:'user'}).then(refresh).catch(()=>setFailure(true))
  }

  return <section className="workspace question-workspace">
    <WorkHeader kind="questions" k={k} close={close}>
      <button className="secondary" disabled={!ready || !questions.some(item=>item.title.trim()) || assist.busy}
        title={ready?undefined:k('modelRequired')} onClick={()=>setGapPrompt(true)}>{k('gaps')}</button>
      <button className="primary" onClick={()=>edit(newItem('question',{status:'pending',category:'other'}))}><Plus size={15}/>{k('newQuestion')}</button>
    </WorkHeader>
    <div className="work-filters">
      <input aria-label={k('find')} placeholder={k('find')} value={needle} onChange={e=>setNeedle(e.target.value)}/>
      <select aria-label={k('paper')} value={paper} onChange={e=>setPaper(e.target.value)}><option value="">{k('papers')}</option>
        {papers.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select>
      <select aria-label={k('project')} value={project} onChange={e=>setProject(e.target.value)}><option value="">{k('project')}</option>
        {projects.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select>
      <select aria-label={k('category')} value={category} onChange={e=>setCategory(e.target.value)}><option value="">{k('category')}</option>
        {categories.map(value=><option key={value} value={value}>{k(value)}</option>)}</select>
      <select aria-label={k('status')} value={status} onChange={e=>setStatus(e.target.value)}><option value="">{k('status')}</option>
        {questionStates.map(value=><option key={value} value={value}>{k(value==='pending'?'questionReady':value)}</option>)}</select>
      <select aria-label={k('created')} value={newest?'new':'old'} onChange={e=>setNewest(e.target.value==='new')}>
        <option value="new">{k('created')}</option><option value="old">{k('oldest')}</option></select>
    </div>
    <div className="question-layout">
      <div className="question-queue">
        <div className="progress-line"><CheckCircle2 size={16}/>{k('resolve')} {done}/{questions.length}
          <progress max={questions.length || 1} value={done} aria-label={k('resolve')}/></div>
        {!visible.length && <div className="work-empty"><CircleHelp/>{k(questions.length?'empty':'noQuestions')}</div>}
        {visible.map(item=><button className="queue-row" aria-current={item.id===selected?.id} key={item.id} onClick={()=>setFocus(item.id)}>
          <span className="queue-glyph">?</span><span><strong>{displayTitle(item,k)}</strong>
            <small>{k(item.category || 'other')} · {k(!item.status || item.status==='pending'?'questionReady':item.status)}</small></span>
        </button>)}
      </div>
      <div className="question-detail">
        {selected && <>
          <div className="inspector-title"><h2>{displayTitle(selected,k)}</h2>
            <IconButton label={k('edit')} onClick={()=>edit(selected)}><Pencil/></IconButton></div>
          <div className="inspector-actions">
            <select aria-label={k('status')} value={selected.status || 'pending'} onChange={e=>void save({...selected,status:e.target.value})}>
              {questionStates.map(value=><option key={value} value={value}>{k(value==='pending'?'questionReady':value)}</option>)}</select>
            <button className="secondary" onClick={()=>convert(selected,'proposition')}>{k('convert')}</button>
          </div>
          {selected.text && <p className="work-prose">{selected.text}</p>}
          <SourceCards item={selected} {...{snapshot,papers,k,jump}}/>
          <section className="work-subsection"><h3>{k('answer')}</h3>
            <p className="work-prose">{selected.answer || '—'}</p></section>
          <details className="work-subsection"><summary>{k('relates')}</summary>
            <p className="quiet">{k('attachPaper')}</p>
            <RelatedSelect k={k} label="project" items={projects} onSelect={id=>link(id,'belongs')}/>
            <RelatedSelect k={k} label="relates" items={questions.filter(item=>item.id!==selected.id)} onSelect={id=>link(id,'related')}/>
            {selectedLinks.map(edge=>{
              const related=snapshot.items.find(item=>item.id===(edge.from_id===selected.id?edge.to_id:edge.from_id))
              return related?<div className="related-row" key={related.id}>
                <button onClick={()=>related.kind==='question'?setFocus(related.id):setProject(related.id)}>{displayTitle(related,k)}</button>
                <button className="text-action" onClick={()=>void knowledgeApi.unlink(edge).then(refresh).catch(()=>setFailure(true))}>{k('unlink')}</button>
              </div>:null
            })}
          </details>
          <section className="work-subsection"><h3>{k('aiAnswer')}</h3>
            {selected.ai_turns.map((turn,index)=><div className="ai-turn" key={index}><b>{turn.question}</b><p>{turn.response}</p></div>)}
            <div className="inspector-actions">
              <select value={explain} aria-label={k('explain')} onChange={e=>setExplain(e.target.value)}>
                {['explain','detailed','derive','examples','prerequisite'].map(key=><option key={key} value={key}>{k(key)}</option>)}</select>
              <button className="secondary" disabled={!ready || assist.busy} onClick={ask}
                title={ready?undefined:k('modelRequired')}>{k('send')}</button>
            </div>
            <input aria-label={k('followUp')} placeholder={k('followUp')} value={follow} onChange={e=>setFollow(e.target.value)}/>
            {selectedAnswer && <div className="ai-turn">
              <b>{selectedAnswer.question}</b><p>{selectedAnswer.response}</p>
              <button className="secondary" onClick={()=>{
                void save({...selected,ai_turns:[...selected.ai_turns,selectedAnswer].slice(-30)}).then(()=>setAnswer(undefined))
              }}><BookmarkPlus size={14}/>{k('analysisSaved')}</button>
            </div>}
          </section>
        </>}
        {(path!==undefined || storedPath) && <section className="work-subsection"><h3>{k('path')}</h3>
          <textarea rows={7} aria-label={k('path')} value={path ?? storedPath?.text ?? ''} onChange={e=>setPath(e.target.value)}/>
          <button className="secondary" onClick={()=>void save({...storedPath ?? newItem('template',{category:'learning-path'}),
            title:k('path'),text:path ?? storedPath?.text ?? ''})}>{k('save')}</button></section>}
        <AnalysisState {...{assist,k}}/>
        {failure && <p role="alert" className="error">{k('failed')}</p>}
      </div>
    </div>
    {gapPrompt && <Dialog title={k('gaps')} closeLabel={k('close')} close={()=>setGapPrompt(false)}>
      <p>{k('confirmScope')}</p><p>{k('questionTitles')} · {Math.min(questions.filter(item=>item.title.trim()).length,60)}</p>
      <footer className="form-actions"><button className="primary" onClick={analyzeGaps}>{k('start')}</button></footer>
    </Dialog>}
  </section>
}

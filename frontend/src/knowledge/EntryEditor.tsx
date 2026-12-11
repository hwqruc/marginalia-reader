import { useState } from 'react'
import { Dialog, IconButton } from '../UI'
import { Trash2 } from 'lucide-react'
import { knowledgeApi } from './store'
import type { K } from './strings'
import { evidenceRoles, newItem, nodeTypes, questionCategories, questionStates, type Item, type SourceInput } from './types'

const editLabels = {project:'newProject',proposition:'newProposition',node:'newNode',question:'newQuestion',evidence:'newEvidence',template:'newTemplate'}

export default function EntryEditor({item, sources=[], library, k, close, finish, initialTarget='', linked=[]}:
  {item:Item;sources?:SourceInput[];library:Item[];k:K;close:()=>void; finish:(item:Item)=>Promise<void>;initialTarget?:string;linked?:string[]}) {
  const [draft,setDraft] = useState(item)
  const [target,setTarget] = useState(initialTarget)
  const [existing,setExisting] = useState('')
  const [rel,setRel] = useState('pending')
  const [proposition,setProposition] = useState('')
  const [busy,setBusy] = useState(false)
  const [failed,setFailed] = useState(false)
  const [confirm,setConfirm] = useState(false)
  const editing = Boolean(item.created)
  const relatedKind = draft.kind === 'evidence' ? 'proposition' : draft.kind === 'proposition' ? 'project' : ''
  const options = library.filter(value=>value.kind===relatedKind)
  const attachOptions = library.filter(value=>value.id!==item.id && value.kind===draft.kind &&
    (draft.kind!=='node' || value.paper===draft.paper))
  const set = <T extends keyof Item>(key:T,value:Item[T]) => setDraft(current=>({...current,[key]:value}))
  const custom = draft.category && !questionCategories.includes(draft.category)
  const field = (key:'text'|'answer'|'conditions'|'limits'|'context',label:string, rows=2) =>
    <label>{k(label)}<textarea rows={rows} value={draft[key]} onChange={e=>set(key,e.target.value)}/></label>

  async function commit() {
    setBusy(true);setFailed(false)
    try {
      const base = library.find(value=>value.id===existing) ?? draft
      let to = target
      if (draft.kind==='evidence' && target==='new' && proposition.trim()) {
        to=(await knowledgeApi.save(newItem('proposition',{title:proposition.trim()}))).id
      }
      const saved = await knowledgeApi.save(
        {...base,anchors:[...new Set([...base.anchors,...draft.anchors])]},sources,
      )
      if (editing && existing && saved.id!==item.id) {
        await knowledgeApi.remove(item)
      }
      if (to && to!=='new') await knowledgeApi.link({from_id:saved.id,to_id:to,
        relation:draft.kind==='proposition'?'belongs':rel,origin:'user'})
      await finish(saved)
    } catch {setFailed(true)}
    finally {setBusy(false)}
  }

  return <Dialog title={k(editing?'edit':editLabels[draft.kind])} closeLabel={k('close')} close={close}>
    <form onSubmit={event=>{event.preventDefault();void commit()}}>
      {sources[0] && <blockquote>{sources[0].quote}</blockquote>}
      {(sources.length>0 || (!editing && item.anchors.length>0) || (editing && item.kind==='question' && !item.title)) &&
        attachOptions.length>0 && <label>{k('addSource')}
          <select value={existing} onChange={event=>setExisting(event.target.value)}>
            <option value="">{k(editLabels[draft.kind])}</option>
            {attachOptions.map(value=><option key={value.id} value={value.id}>{value.title || k('later')}{linked.includes(value.id)&&` · ${k('alreadyLinked')}`}</option>)}
          </select>
        </label>}
      {!existing && <>
        <label>{k(draft.kind==='question'?'question':'title')}
          <input autoFocus required={draft.kind!=='question' && draft.kind!=='evidence'} maxLength={500}
            placeholder={draft.kind==='question'?k('blankQuestion'):''} value={draft.title} onChange={e=>set('title',e.target.value)}/>
        </label>
        {draft.kind==='node' && <div className="form-grid">
          <label>{k('category')}<select value={draft.category || 'challenge'} onChange={e=>set('category',e.target.value)}>
            {nodeTypes.map(key=><option key={key} value={key}>{k(key)}</option>)}</select></label>
          {draft.origin!=='ai' && <label>{k('source')}<select value={draft.origin} onChange={e=>set('origin',e.target.value as 'author'|'user')}>
            <option value="user">{k('user')}</option><option value="author">{k('author')}</option></select></label>}
        </div>}
        {draft.kind==='question' && <>
          <div className="form-grid">
            <label>{k('category')}<select value={custom?'custom':draft.category || 'other'} onChange={e=>set('category',e.target.value)}>
              {[...questionCategories,'custom'].map(key=><option key={key} value={key}>{k(key==='custom'?'customCategory':key)}</option>)}</select></label>
            <label>{k('status')}<select value={draft.status || 'pending'} onChange={e=>set('status',e.target.value)}>
              {questionStates.map(key=><option key={key} value={key}>{k(key==='pending'?'questionReady':key)}</option>)}</select></label>
          </div>
          {custom && <label>{k('customCategory')}<input required value={draft.category==='custom'?'':draft.category}
            onChange={e=>set('category',e.target.value || 'custom')}/></label>}
          {field('answer','answer',3)}
        </>}
        {field('text','summary')}
        {draft.kind==='evidence' && <details><summary>{k('details')}</summary><div className="form-grid advanced-fields">
          {field('context','context')}{field('conditions','conditions')}{field('limits','limits')}
          <label>{k('tags')}<input value={draft.tags.join(', ')} onChange={e=>set('tags',e.target.value.split(/[,，]/))}/></label>
        </div></details>}
      </>}
      {relatedKind && <div className="form-grid">
        <label>{k(relatedKind)}<select value={target} onChange={e=>setTarget(e.target.value)}>
          <option value="">{k('unfiled')}</option>
          {options.map(value=><option key={value.id} value={value.id}>{value.title}</option>)}
          {draft.kind==='evidence' && <option value="new">{k('newProposition')}</option>}
        </select></label>
        {draft.kind==='evidence' && target && <label>{k('stack')}<select value={rel} onChange={e=>setRel(e.target.value)}>
          {evidenceRoles.map(value=><option key={value} value={value}>{k(value)}</option>)}</select></label>}
        {target==='new' && <label className="full">{k('newProposition')}<input required value={proposition} onChange={e=>setProposition(e.target.value)}/></label>}
      </div>}
      {failed && <p role="alert" className="error">{k('failed')}</p>}
      <footer className="form-actions">
        {editing && <IconButton label={k(confirm?'confirmDelete':'delete')} disabled={busy}
          onClick={()=>{
            if (!confirm) {setConfirm(true);return}
            void knowledgeApi.remove(item).then(()=>finish(item)).catch(()=>setFailed(true))
          }}><Trash2/></IconButton>}
        <button className="primary" disabled={busy}>{k('save')}</button>
      </footer>
    </form>
  </Dialog>
}

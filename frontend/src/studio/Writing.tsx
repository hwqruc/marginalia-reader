import { useEffect,useMemo,useRef,useState } from 'react'
import { EditorContent,useEditor,type Editor,type JSONContent } from '@tiptap/react'
import { Bold, Italic, Underline, Undo2, Redo2, PanelLeft, PanelRight, Maximize, Minimize, X } from 'lucide-react'
import { Dialog,IconButton } from '../UI'
import type { Paper,Settings } from '../types'
import { modelReady } from '../types'
import type { Item,Source } from '../knowledge/types'
import { availableStyles,formatCitations,walk,type Cite } from './citations'
import { studio,type Manuscript,type Profile,type Review,type Version } from './data'
import { writingExtensions } from './editor'
import type { W } from './text'

export type Drawer='library'|'evidence'|'notes'|'ai'|'usage'
export type WriterContext={
  citation:(ids?:string[])=>void;addEvidence:(id:string)=>void;removeEvidence:(id:string)=>void;
  linked:string[];cited:string[];paragraph:string;
}
type Selection={from:number;to:number;text:string}
type CitationDialog={from:number;to:number;cite:Cite;query:string}
type ReviewMode='argument'|'polish'|'translate'|'methods'|'consistency'|'peer-review'
const modes:ReviewMode[]=['argument','polish','translate','methods','consistency','peer-review']
const blankCitation=():Cite=>({id:crypto.randomUUID(),papers:[],page:'',prefix:'',suffix:'',narrative:false})

export default function Writing({initial,w,papers,profile,items,sources,settings,saveList,openSettings,renderDrawer}:
  {initial:Manuscript;w:W;papers:Paper[];profile:Profile;items:Item[];sources:Source[];settings:Settings;
  saveList:(saved:Manuscript)=>void;openSettings:()=>void;renderDrawer:(tab:Drawer,context:WriterContext)=>React.ReactNode}) {
  const [doc,setDoc]=useState(initial)
  const [saveState,setSaveState]=useState<'saved'|'saving'|'unsaved'>('saved')
  const [drawer,setDrawer]=useState<Drawer|'closed'>('library')
  const [nav,setNav]=useState(false)
  const [focusMode,setFocusMode]=useState(false)
  const [citation,setCitation]=useState<CitationDialog>()
  const [global,setGlobal]=useState(false)
  const [selection,setSelection]=useState<Selection>()
  const [review,setReview]=useState<{selection:Selection;result:Review}>()
  const [reviewMode,setReviewMode]=useState<ReviewMode>('argument')
  const [reason,setReason]=useState('')
  const [includeContext,setIncludeContext]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [versions,setVersions]=useState<Version[]>()
  const [comparison,setComparison]=useState<Manuscript>()
  const [append,setAppend]=useState(false)
  const [replace,setReplace]=useState(false)
  const [search,setSearch]=useState('')
  const [rep,setRep]=useState('')
  const [activeBlock,setActiveBlock]=useState({id:'',text:'',linked:[] as string[]})
  const current=useRef(initial)
  const count=useRef(0)
  const completed=useRef(0)
  const pending=useRef<Promise<void>>(Promise.resolve())
  const timer=useRef(0)
  const ctrl=useRef<AbortController|null>(null)
  const figureInput=useRef<HTMLInputElement>(null)
  const cursor=useRef({from:1,to:1})
  const live=useRef(true)
  const saveCallback=useRef(saveList)
  useEffect(()=>{saveCallback.current=saveList},[saveList])

  function flush() {
    window.clearTimeout(timer.current)
    const job=pending.current.catch(()=>{}).then(async()=>{
      if(count.current===completed.current)return
      const target=count.current
      try{
        const saved=await studio.save(current.current)
        current.current={...current.current,revision:saved.revision}
        completed.current=target
        if(live.current){
          saveCallback.current(saved)
          setSaveState(count.current===target?'saved':'saving')
        }
      }catch(error){
        if(live.current)setSaveState('unsaved')
        throw error
      }
    })
    pending.current=job
    void job.catch(()=>{})
    return job
  }

  function edit(changes:Partial<Manuscript>) {
    current.current={...current.current,...changes}
    count.current++
    setDoc(current.current)
    setSaveState('saving')
    window.clearTimeout(timer.current)
    timer.current=window.setTimeout(()=>void flush(),440)
  }
  const flushRef=useRef(flush)
  useEffect(()=>{flushRef.current=flush})
  useEffect(()=>{
    live.current=true
    function guard(event:BeforeUnloadEvent){
      if(count.current!==completed.current)event.preventDefault()
    }
    window.addEventListener('beforeunload',guard)
    return ()=>{
      live.current=false
      window.removeEventListener('beforeunload',guard)
      ctrl.current?.abort()
      void flushRef.current()
    }
  },[])

  function inspectCursor(ed:Editor,allowPicker=false) {
    const {from,to,$from}=ed.state.selection
    cursor.current={from,to}
    const block=$from.parent
    setActiveBlock({id:block.attrs.id||'',text:block.textContent,linked:block.attrs.evidence??[]})
    const text=ed.state.doc.textBetween(from,to,'\n')
    setSelection(from===to||!text.trim()?undefined:{from,to,text})
    if(!allowPicker||from!==to)return
    const before=block.textBetween(0,$from.parentOffset,'\n',' ')
    const typed=/(?:^|\s)@([^\s@]{0,60})$/.exec(before)
    if(typed){
      setGlobal(false)
      setCitation({from:from-typed[1].length-1,to,cite:blankCitation(),query:typed[1]})
    }
  }

  const editor=useEditor({extensions:writingExtensions,content:initial.content,
    editorProps:{attributes:{class:'studio-editor',role:'textbox','aria-multiline':'true','aria-label':w('manuscript')}},
    onUpdate:({editor:ed})=>{edit({content:ed.getJSON()});inspectCursor(ed,true)},
    onSelectionUpdate:({editor:ed})=>inspectCursor(ed),
    onFocus:({editor:ed})=>inspectCursor(ed),
  })
  const formatted=useMemo(()=>{
    try{return formatCitations(doc.content,papers,doc.style)}
    catch{return {citations:{},references:[],missing:[]}}
  },[doc.content,doc.style,papers])
  useEffect(()=>{
    if(!editor)return
    editor.view.dom.querySelectorAll<HTMLElement>('[data-cite]').forEach(span=>{
      span.textContent=formatted.citations[span.dataset.cite??'']??'[@]'
    })
  },[editor,formatted])
  const lists=useMemo(()=>{
    const cited=new Set<string>()
    const headings:{id:string;text:string;level:number}[]=[]
    const placeholders:{id:string;text:string}[]=[]
    let block=''
    let text=''
    walk(doc.content,node=>{
      if(node.type==='paragraph'||node.type==='heading')block=String(node.attrs?.id??'')
      if(node.type==='heading')headings.push({id:block,text:node.content?.map(child=>child.text??'').join('')??'',level:Number(node.attrs?.level??1)})
      if(node.type==='placeholder')placeholders.push({id:block,text:String(node.attrs?.label??'')})
      if(node.type==='citation')(node.attrs as Cite).papers.forEach(id=>cited.add(id))
      if(node.type==='text')text+=' '+node.text
    })
    const count=(text.match(/[\p{Script=Han}]|[\p{Letter}\p{Number}]+/gu)||[]).length
    return {headings,placeholders,cited:[...cited],count}
  },[doc.content])

  function openCitation(ids:string[]=[]){
    setGlobal(false)
    setCitation({...cursor.current,cite:{...blankCitation(),papers:ids},query:''})
  }
  function saveCitation() {
    if(!citation||!editor||!citation.cite.papers.length)return
    const {from,to,cite}=citation
    setCitation(undefined)
    editor.chain().focus().insertContentAt({from,to},{type:'citation',attrs:cite}).run()
  }

  function editCitation(event:React.MouseEvent) {
    if(!editor||!(event.target instanceof HTMLElement))return
    const id=event.target.closest<HTMLElement>('[data-cite]')?.dataset.cite
    if(!id)return
    editor.state.doc.descendants((node,pos)=>{
      if(node.type.name==='citation'&&node.attrs.id===id){
        setGlobal(true)
        setCitation({from:pos,to:pos+node.nodeSize,cite:node.attrs as Cite,query:''})
        return false
      }
      return true
    })
  }

  function linkEvidence(id:string,add:boolean) {
    if(!editor)return
    const found=editor.state.selection.$from.parent.attrs.id||activeBlock.id
    editor.state.doc.descendants((node,pos)=>{
      if(node.attrs.id!==found||!['paragraph','heading'].includes(node.type.name))return true
      const previous:string[]=node.attrs.evidence??[]
      const evidence=add?[...new Set([...previous,id])]:previous.filter(entry=>entry!==id)
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos,undefined,{...node.attrs,evidence}))
      setActiveBlock({...activeBlock,linked:evidence})
      return false
    })
  }

  function jump(id:string) {
    if(!editor)return
    const node=Array.from(editor.view.dom.querySelectorAll<HTMLElement>('[data-id]')).find(item=>item.dataset.id===id)
    node?.scrollIntoView({block:'center',behavior:'smooth'})
  }

  async function requestReview() {
    if(!selection||!editor||busy)return
    const anchor=selection
    if(anchor.text.length>5000){setMessage(w('limited'));return}
    const control=new AbortController()
    ctrl.current=control
    setBusy(true);setReview(undefined);setMessage('')
    try{
      const result=await studio.review(doc.project,{text:anchor.text,instructions:reason,mode:reviewMode,context:includeContext},control.signal)
      if(!control.signal.aborted)setReview({result,selection:anchor})
    }catch(error){
      if(!control.signal.aborted)setMessage(error instanceof Error&&error.message==='budget'?w('limited'):w('failed'))
    }finally{
      ctrl.current=null;setBusy(false)
    }
  }

  function applyReview(){
    if(!editor||!review)return
    const {from,to,text}=review.selection
    if(to>editor.state.doc.content.size||editor.state.doc.textBetween(from,to,'\n')!==text){
      setMessage(w('changed'));return
    }
    const replacement=review.result.replacement
    editor.chain().focus().command(({tr,dispatch})=>{
      if(dispatch){
        tr.insertText(replacement,from,to)
        dispatch(tr)
      }
      return true
    }).run()
    setReview(undefined)
  }

  async function snapshot() {
    const label=window.prompt(w('versionName'))?.trim()
    if(!label)return
    try{await flush();await studio.snapshot(doc.project,doc.id,label.slice(0,180));setVersions(await studio.versions(doc.project,doc.id))}
    catch{setMessage(w('failed'))}
  }

  async function restore(version:string) {
    if(!editor||!window.confirm(w('confirmRestore')))return
    try{
      await flush()
      const saved=await studio.version(doc.project,doc.id,version,true)
      current.current=saved;setDoc(saved);saveCallback.current(saved)
      editor.commands.setContent(saved.content,{emitUpdate:false})
      setVersions(await studio.versions(doc.project,doc.id))
      setComparison(undefined)
    }catch{setMessage(w('failed'))}
  }

  async function addFigure(file:File) {
    if(!editor||!['image/jpeg','image/png'].includes(file.type)||file.size>90000){setMessage(w('imageLimit'));return}
    try{
      const data = await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file)
      })
      const img=new Image()
      img.src=data
      await img.decode()
      const alt=window.prompt(w('caption'),file.name.slice(0,130))
      if(alt===null)return
      const ratio=Math.min(1,480/img.naturalWidth,500/img.naturalHeight)
      editor.chain().focus().insertContent({type:'figure',attrs:{src:data,alt:alt.slice(0,300),
        width:Math.round(img.naturalWidth*ratio),height:Math.round(img.naturalHeight*ratio)}}).run()
    }catch{setMessage(w('failed'))}
  }

  function replaceMatches(){
    if(!editor||!search)return
    const positions:number[]=[]
    editor.state.doc.descendants((node,pos)=>{
      if(node.isText&&node.text){
        for(let start=node.text.indexOf(search);start>=0;start=node.text.indexOf(search,start+search.length))positions.push(pos+start)
      }
    })
    const transaction=editor.state.tr
    for(const pos of positions.reverse())transaction.insertText(rep,pos,pos+search.length)
    editor.view.dispatch(transaction)
  }

  async function deliver(kind:'docx'|'md') {
    try{
      const appendix:string[]=[]
      if(append){
        const used=new Set<string>()
        walk(doc.content,node=>(node.attrs?.evidence??[]).forEach((id:string)=>used.add(id)))
        if(used.size)appendix.push(w('evidenceAppendix'))
        for(const item of items.filter(entry=>used.has(entry.id))){
          appendix.push(item.title,...sources.filter(source=>item.anchors.includes(source.id)).map(source=>
            [papers.find(paper=>paper.id===source.paper)?.title, 'p. '+source.page,source.quote].filter(Boolean).join(' · ')))
        }
      }
      const {exportManuscript}=await import('./export')
      await exportManuscript(doc,formatted,kind,w('references'),appendix)
    }catch{setMessage(w('failed'))}
  }

  const context:WriterContext={citation:openCitation,addEvidence:id=>linkEvidence(id,true),removeEvidence:id=>linkEvidence(id,false),
    linked:activeBlock.linked,cited:lists.cited,paragraph:activeBlock.text}
  const needle=citation?.query.trim().toLocaleLowerCase()??''
  const matches=papers.filter(paper=>(global||profile.papers.includes(paper.id)||citation?.cite.papers.includes(paper.id))&&
    [paper.title,paper.author,paper.year,paper.doi,...paper.tags].join(' ').toLocaleLowerCase().includes(needle))

  return <div className="studio-writing">
    <header className="studio-toolbar">
      <IconButton label={w('showNav')} aria-pressed={nav} onClick={()=>setNav(!nav)}><PanelLeft/></IconButton>
      <span className="studio-stat">{lists.count} {w('count')} · {w(saveState)}</span>
      {saveState==='unsaved'&&<button className="secondary" onClick={()=>void flush()}>{w('retry')}</button>}
      <div className="studio-spacer"/>
      <IconButton label={w('focus')} aria-pressed={focusMode} onClick={()=>setFocusMode(!focusMode)}>{focusMode?<Minimize/>:<Maximize/>}</IconButton>
      <IconButton label={w('drawer')} aria-pressed={!focusMode&&drawer!=='closed'} onClick={()=>{setFocusMode(false);setDrawer(drawer==='closed'?'library':'closed')}}><PanelRight/></IconButton>
      <details className="studio-export">
        <summary className="secondary">{w('export')}</summary>
        <div>
          <button className="secondary" onClick={()=>void deliver('docx')}>Word (.docx)</button>
          <button className="secondary" onClick={()=>void deliver('md')}>Markdown</button>
          <label><input type="checkbox" checked={append} onChange={e=>setAppend(e.target.checked)}/>{w('append')}</label>
          <small>{w('formatHint')}</small>
        </div>
      </details>
    </header>
    <div className="studio-writing-body">
      {nav&&!focusMode&&<aside className="studio-outline">
        <h3>{w('outline')}</h3>
        {lists.headings.map(head=>head.text&&<button key={head.id} className="studio-line" style={{paddingLeft:`${10+(head.level-1)*12}px`}}
          onClick={()=>jump(head.id)}>{head.text}</button>)}
        {lists.placeholders.length>0&&<h3>{w('marker')}</h3>}
        {lists.placeholders.map((node,index)=><button key={index} className="studio-line" onClick={()=>jump(node.id)}>{node.text}</button>)}
        <h3>{w('versions')}</h3>
        <button className="secondary" onClick={()=>void snapshot()}>{w('snapshot')}</button>
        <button className="studio-line" onClick={()=>void studio.versions(doc.project,doc.id).then(setVersions).catch(()=>setMessage(w('failed')))}>{w('versions')}</button>
        {versions?.map(version=><div key={version.id} className="studio-version">
          <strong>{version.label}</strong>
          <button className="text-action" onClick={()=>void studio.version(doc.project,doc.id,version.id).then(setComparison).catch(()=>setMessage(w('failed')))}>{w('compare')}</button>
          <button className="text-action" onClick={()=>void restore(version.id)}>{w('restore')}</button>
        </div>)}
      </aside>}
      <section className="studio-drafting">
        <div className="studio-format" onMouseDown={event=>{if((event.target as HTMLElement).closest('button'))event.preventDefault()}}>
          <select aria-label={w('heading')} defaultValue="0" onChange={e=>{
            const value=Number(e.target.value)
            if(!value)editor?.chain().focus().setParagraph().run()
            else editor?.chain().focus().setHeading({level:value as 1|2|3}).run()
          }}>
            <option value="0">{w('paragraph')}</option><option value="1">{w('heading')} 1</option>
            <option value="2">{w('heading')} 2</option><option value="3">{w('heading')} 3</option>
          </select>
          <IconButton label={w('bold')} onClick={()=>editor?.chain().focus().toggleBold().run()}><Bold/></IconButton>
          <IconButton label={w('italic')} onClick={()=>editor?.chain().focus().toggleItalic().run()}><Italic/></IconButton>
          <IconButton label={w('underline')} onClick={()=>editor?.chain().focus().toggleUnderline().run()}><Underline/></IconButton>
          <IconButton label={w('undo')} onClick={()=>editor?.chain().focus().undo().run()}><Undo2/></IconButton>
          <IconButton label={w('redo')} onClick={()=>editor?.chain().focus().redo().run()}><Redo2/></IconButton>
          <button className="text-action" onClick={()=>openCitation()}>{w('cite')}</button>
          <details><summary>{w('edit')}</summary><div className="studio-more">
            <button className="studio-line" onClick={()=>editor?.chain().focus().insertTable({rows:3,cols:3,withHeaderRow:true}).run()}>{w('table')}</button>
            <button className="studio-line" onClick={()=>{const latex=window.prompt(w('formula'));if(latex)editor?.chain().focus().insertContent({type:'formula',attrs:{latex:latex.slice(0,3000)}}).run()}}>{w('formula')}</button>
            <button className="studio-line" onClick={()=>{const label=window.prompt(w('marker'),w('needsSource'));if(label)editor?.chain().focus().insertContent({type:'placeholder',attrs:{label:label.slice(0,100)}}).run()}}>{w('marker')}</button>
            <button className="studio-line" onClick={()=>figureInput.current?.click()}>{w('figure')}</button>
            <button className="studio-line" onClick={()=>setReplace(!replace)}>{w('findReplace')}</button>
          </div></details>
        </div>
        {replace&&<div className="studio-inline">
          <input aria-label={w('search')} value={search} onChange={e=>setSearch(e.target.value)}/>
          <input aria-label={w('replace')} value={rep} onChange={e=>setRep(e.target.value)}/>
          <button className="secondary" onClick={replaceMatches}>{w('replaceAll')}</button>
        </div>}
        <div className="studio-page-scroll">
          <div className="studio-page">
            <input className="studio-title" aria-label={w('title')} value={doc.title} maxLength={500} onChange={e=>edit({title:e.target.value})}/>
            <EditorContent editor={editor} onClick={editCitation}/>
            {lists.cited.length>0&&<section className="studio-bibliography">
              <header><h2>{w('references')}</h2>
                <select aria-label={w('style')} value={doc.style} onChange={e=>edit({style:e.target.value})}>
                  {availableStyles.map(([id,label])=><option key={id} value={id}>{label}</option>)}
                </select>
              </header>
              {formatted.references.map((entry,index)=><p key={index}>{entry}</p>)}
              {formatted.missing.length>0&&<small>{w('metadata')} · {formatted.missing.map(item=>item.title).join(' · ')}</small>}
            </section>}
          </div>
        </div>
      </section>
      {!focusMode&&drawer!=='closed'&&<aside className="studio-drawer">
        <nav className="studio-tabs" aria-label={w('research')}>
          {(['library','evidence','notes','ai','usage'] as const).map(tab=><button key={tab} className="studio-tab"
            aria-pressed={drawer===tab} onClick={()=>{setDrawer(tab);setMessage('')}}>{w(tab)}</button>)}
        </nav>
        {drawer==='ai'?<div className="studio-pane-section">
          <label>{w('ai')}<select value={reviewMode} onChange={e=>setReviewMode(e.target.value as ReviewMode)}>
            {modes.map(mode=><option key={mode} value={mode}>{w(mode)}</option>)}
          </select></label>
          <label>{w('reviewPrompt')}<textarea value={reason} maxLength={700} onChange={e=>setReason(e.target.value)}/></label>
          <label className="studio-check"><input type="checkbox" checked={includeContext} onChange={e=>setIncludeContext(e.target.checked)}/>{w('includeContext')}</label>
          {review||selection?<><h3>{w('selected')}</h3><blockquote>{review?.selection.text??selection?.text}</blockquote></>:<p className="quiet">{w('selectText')}</p>}
          {!modelReady(settings)&&<button className="text-action" onClick={openSettings}>{w('noModel')}</button>}
          {busy?<button className="secondary" onClick={()=>ctrl.current?.abort()}>{w('stop')}</button>:
            <button className="primary" disabled={!selection||!modelReady(settings)} onClick={()=>void requestReview()}>{w('analyze')}</button>}
          {review&&<article className="studio-review"><h3>{w('replacement')}</h3><p>{review.result.replacement}</p>
            <h3>{w('reason')}</h3><p>{review.result.reason}</p>
            <div className="studio-inline"><button className="primary" onClick={applyReview}>{w('accept')}</button>
              <button className="secondary" onClick={()=>setReview(undefined)}>{w('reject')}</button></div>
          </article>}
        </div>:renderDrawer(drawer,context)}
      </aside>}
    </div>
    <input type="file" ref={figureInput} hidden accept="image/png,image/jpeg" aria-label={w('figure')}
      onChange={e=>{const file=e.target.files?.[0];if(file)void addFigure(file);e.target.value=''}}/>
    {message&&<div className="studio-alert" role="status">{message}<IconButton label={w('close')} onClick={()=>setMessage('')}><X/></IconButton></div>}
    {citation&&<Dialog title={w('citation')} closeLabel={w('close')} close={()=>setCitation(undefined)}>
      <div className="studio-stack">
        <input aria-label={w('findPaper')} placeholder={w('findPaper')} value={citation.query} autoFocus onChange={e=>setCitation({...citation,query:e.target.value})}/>
        <label className="studio-check"><input type="checkbox" checked={global} onChange={e=>setGlobal(e.target.checked)}/>{w('global')}</label>
        <div className="studio-cite-options">
          {matches.map(paper=><label className="studio-check" key={paper.id}>
            <input type="checkbox" checked={citation.cite.papers.includes(paper.id)} onChange={e=>setCitation({...citation,cite:{...citation.cite,
              papers:e.target.checked?[...citation.cite.papers,paper.id]:citation.cite.papers.filter(id=>id!==paper.id)}})}/>
            <span>{paper.title} <small>{[paper.author,paper.year].filter(Boolean).join(' · ')}</small></span>
          </label>)}
          {!matches.length&&<p>{w('unknown')}</p>}
        </div>
        <div className="form-grid">{(['page','prefix','suffix'] as const).map((field,index)=><label key={field}>{w((['locator','prefix','suffix'] as const)[index])}
          <input maxLength={80} value={citation.cite[field]} onChange={e=>setCitation({...citation,cite:{...citation.cite,[field]:e.target.value}})}/></label>)}</div>
        <label className="studio-check"><input type="checkbox" checked={citation.cite.narrative} onChange={e=>setCitation({...citation,cite:{...citation.cite,narrative:e.target.checked}})}/>{w('narrative')}</label>
        <button className="primary" disabled={!citation.cite.papers.length} onClick={saveCitation}>{w('cite')}</button>
      </div>
    </Dialog>}
    {comparison&&<Dialog title={w('compare')} closeLabel={w('close')} close={()=>setComparison(undefined)}>
      <div className="studio-comparison">{[comparison,doc].map((value,index)=>{
        const lines:string[]=[]
        walk(value.content,(node:JSONContent)=>{if(node.type==='paragraph'||node.type==='heading')lines.push(node.content?.map(child=>child.text??'').join('')??'')})
        return <section key={index}><h3>{value.title} · {value.revision}</h3><pre>{lines.join('\n')}</pre></section>
      })}</div>
    </Dialog>}
  </div>
}

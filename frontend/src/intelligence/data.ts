import { json, stream } from '../api'
import { getPageText, openPdf } from '../pdf'
import type { Capture, Paper } from '../types'
import type { SourceInput } from '../knowledge/types'

export type Screen = 'home'|'smart'|'inbox'|'skills'|'ideas'|'help'|'studio'
export type Scope = 'selection'|'page'|'section'|'paper'|'metadata'|'annotations'|'map'|'questions'|'evidence'|'project'|'library'
export type Destination = 'summary'|'note'|'node'|'question'|'evidence'|'idea'|'term'|'prerequisite'|'tag'
export type Turn = {role:'user'|'assistant';text:string;sources?:SourceInput[]}
export type Kind = 'session'|'summary'|'skill'|'idea'
export type Record = {
  id:string;kind:Kind;paper:string|null;title:string;updated?:string;created?:string;
  text?:string;turns?:Turn[];tags?:string[];stage?:string;related?:string[];enabled?:boolean;
  prompt?:string;scenario?:string;scopes?:Scope[];output?:'markdown'|'review';model?:string;destination?:Destination;revisions?:string[]
}
export type Draft={destination:Destination;paper:string|null;title:string;text:string;reason?:string;category?:string;sources:SourceInput[];unverified?:number}
export type InboxRow=Omit<Draft,'sources'> & {id:string;sources:string[];state:string;created:string}
export type Builtin={slug:string;title:string;prompt:string;destination:Destination;scopes:Scope[]}
export type Snapshot={records:Record[];inbox:InboxRow[];builtins:Builtin[]}
export type SourceRow=SourceInput & {id:string;created:string;updated:string}
export type ScopePick={scopes:Scope[];papers:string[];project:string}
export type AssistantResult={text:string;sources:SourceInput[];unverified:number}
export type Section={category:string;text:string;sources:SourceInput[];unverified:number}
export type SmartResult={sections:Section[];proposals:Omit<Draft,'paper'>[]}
export type Material=SourceInput & {id:string}
export type AnalysisRequest={
  task:'smart'|'copilot'|'propose';prompt:string;language:'en'|'zh'|'bilingual';purpose?:string;
  paper?:string;papers:string[];scopes:Scope[];project?:string; sources:Material[];history?:Turn[];
  targets?:Destination[];skill?:string;refresh?:boolean
}

export const allScopes:Scope[]=['selection','page','section','paper','metadata','annotations','map','questions','evidence','project','library']
export const destinations:Destination[]=['summary','note','node','question','evidence','idea','term','prerequisite','tag']
export const sections=['background','framework','challenge','insight','method','finding','contribution','limitation','inspiration']

export const intelligence={
  snapshot:()=>json<Snapshot>('/intelligence'),
  sources:()=>json<SourceRow[]>('/intelligence/sources'),
  save:(record:Record)=>{
    const data={...record}
    delete data.created;delete data.updated
    return json<Record>('/intelligence/records/'+record.id,'PUT',data)
  },
  remove:(record:Record)=>json('/intelligence/records/'+record.id,'DELETE'),
  queue:(items:Draft[])=>json<{queued:number}>('/intelligence/queue','POST',{items}),
  decide:(id:string,body:{action:'accept'|'undo'|'reject'|'defer';title?:string;text?:string;existing?:string;proposition?:string;role?:string})=>
    json<{state:string;applied?:string}>('/intelligence/inbox/'+id,'PUT',body),
  async analyze<T>(body:AnalysisRequest,signal:AbortSignal,delta:(value:string)=>void,usage:(count:number)=>void) {
    let result:unknown
    await stream('/intelligence/analyze',body,signal,part=>{
      if(part.text)delta(part.text)
      if(part.result)result=part.result
      if(part.usage?.total_tokens)usage(part.usage.total_tokens)
    })
    if(!result)throw new Error('Incomplete analysis')
    return result as T
  },
}

export function record(kind:Kind,title:string,partial:Partial<Record>={}):Record {
  return {id:crypto.randomUUID(),kind,title,paper:null,...partial}
}

export async function intervals(paper:Paper,scope:Scope) {
  if(scope==='paper')return {start:1,end:paper.pages}
  if(scope!=='section')return {start:paper.page,end:paper.page}
  const task=openPdf({url:`/api/papers/${paper.id}/pdf`})
  try {
    const doc=await task.promise
    const outline=await doc.getOutline() ?? []
    if(!outline.length)return {start:paper.page,end:paper.page}
    const marks=[1,doc.numPages+1]
    for(const item of outline) {
      const destination=typeof item.dest==='string'?await doc.getDestination(item.dest):item.dest
      const ref=destination?.[0]
      if(ref!=null)marks.push((typeof ref==='number'?ref:await doc.getPageIndex(ref))+1)
    }
    const ordered=[...new Set(marks)].sort((a,b)=>a-b)
    const index=ordered.findIndex(number=>number>paper.page)
    return index>0?{start:ordered[index-1],end:ordered[index]-1}:{start:paper.page,end:paper.page}
  } catch {
    return {start:paper.page,end:paper.page}
  } finally {await task.destroy().catch(()=>{})}
}

export async function* paperBatches(papers:Paper[],mode:Scope,signal:AbortSignal,only?:{start:number;end:number}) {
  let batch:Material[]=[]
  let size=0
  let sequence=0
  for(const paper of papers) {
    if(signal.aborted)return
    const range=only && papers.length===1?only:await intervals(paper,mode)
    const task=openPdf({url:`/api/papers/${paper.id}/pdf`})
    try {
      const doc=await task.promise
      for(let page=range.start;page<=range.end&&!signal.aborted;page++) {
        const text=await getPageText(doc,page)
        for(let at=0;at<text.length;at+=8500) {
          const quote=text.slice(at,at+8500)
          if(size+quote.length>28000 || batch.length>=30){
            yield batch
            batch=[];size=0
            if(signal.aborted)return
          }
          batch.push({id:`S${++sequence}`,paper:paper.id,page,quote,rects:[]})
          size+=quote.length
        }
      }
    } finally {await task.destroy().catch(()=>{})}
  }
  if(batch.length&&!signal.aborted)yield batch
}

export function selectionSources(paper:Paper|undefined,capture:Capture|undefined):Material[] {
  return paper && capture ? capture.segments.map((segment,index)=>({...segment,paper:paper.id,id:`C${index+1}`})) : []
}

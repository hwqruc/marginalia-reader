import type { JSONContent } from '@tiptap/react'
import { json, stream } from '../api'
import type { Lang } from '../types'
import type { Source } from '../knowledge/types'

export type Manuscript={id:string;project:string;title:string;kind:string;style:string;archived:boolean
  content:JSONContent;revision:number;updated?:string}
export type DocEntry=Omit<Manuscript,'content'|'project'>
export type Decision={title:string;reason:string}
export type Profile={idea:string|null;context:string;decisions:Decision[];papers:string[];items:string[];documents:DocEntry[]}
export type Version={id:string;label:string;created:string}
export type Review={replacement:string;reason:string}
export type UsageRow={provider:string;model:string;task:string;requests:number;cached:number;today:number
  input:number|null;output:number|null;cost:number|null;currency:string|null}
export type Budget={daily:number;monthly:number;project:number;max_chars:number;concurrent:number}
export type TextPair=[string,string]

const projectPath=(project:string)=>'/studio/projects/'+project
const docPath=(project:string,id:string)=>projectPath(project)+'/documents/'+id
export const studio={
  create:(title:string,idea?:string)=>json<{id:string}>('/studio/projects','POST',{title,idea}),
  search:(project:string,text:string,global_scope:boolean)=>json<Source[]>(projectPath(project)+'/sources','POST',{text,global_scope}),
  profile:(project:string)=>json<Profile>(projectPath(project)),
  saveProfile:(project:string,context:string,decisions:Decision[])=>json(projectPath(project)+'/profile','PUT',{context,decisions}),
  member:(project:string,kind:'paper'|'item',id:string,add=true)=>
    json(projectPath(project)+'/members/'+kind+'/'+id,add?'PUT':'DELETE'),
  document:(project:string,id:string)=>json<Manuscript>(docPath(project,id)),
  save:({project,updated,...doc}:Manuscript)=>{void updated;return json<Manuscript>(docPath(project,doc.id),'PUT',doc)},
  versions:(project:string,id:string)=>json<Version[]>(docPath(project,id)+'/versions'),
  snapshot:(project:string,id:string,label:string)=>json(docPath(project,id)+'/versions','POST',{label}),
  version:(project:string,id:string,version:string,restore=false)=>
    json<Manuscript>(docPath(project,id)+'/versions/'+version,restore?'POST':'GET'),
  usage:(project?:string)=>json<{budget:Budget;rows:UsageRow[]}>('/usage'+(project?'?project='+project:'')),
  budget:(budget:Budget)=>json<Budget>('/usage/budget','PUT',budget),
  review:async(project:string,data:{text:string;instructions:string;mode:string;context:boolean},signal:AbortSignal)=>{
    let result:Review|undefined
    await stream(projectPath(project)+'/review',data,signal,event=>{
      if(event.error)throw new Error(event.error)
      if(event.done)result=event.result as Review
    })
    if(!result)throw new Error('No review')
    return result
  },
}

const templates:Record<string,TextPair[]> = {
  paper:[['Introduction','引言'],['Methods','方法'],['Results','结果'],['Discussion','讨论']],
  social:[['Research question','研究问题'],['Theory and hypotheses','理论与假设'],['Research design','研究设计'],['Findings','研究发现'],['Discussion','讨论']],
  proposal:[['Research problem','研究问题'],['Literature and theory','文献与理论'],['Research design','研究设计'],['Feasibility','可行性']],
  review:[['Scope','范围'],['Debates','争论'],['Research gaps','研究空白']],
  thesis:[['Introduction','绪论'],['Literature review','文献综述'],['Research design','研究设计'],['Findings','研究发现'],['Conclusion','结论']],
}
export function newDocument(project:string,title:string,kind:string,language:Lang):Manuscript {
  const headings=templates[kind]??[]
  return {id:crypto.randomUUID(),project,title,kind,style:'apa',archived:false,revision:0,content:{
    type:'doc',content:[{type:'paragraph',attrs:{id:crypto.randomUUID()}},...headings.flatMap(pair=>[
      {type:'heading',attrs:{level:1,id:crypto.randomUUID()},content:[{type:'text',text:pair[language==='zh'?1:0]}]},
      {type:'paragraph',attrs:{id:crypto.randomUUID()}},
    ])],
  }}
}

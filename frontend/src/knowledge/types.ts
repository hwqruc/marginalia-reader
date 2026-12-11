import type { Segment } from '../types'

export type Workspace = 'read' | 'map' | 'questions' | 'evidence'
export type Kind = 'node' | 'question' | 'evidence' | 'project' | 'proposition' | 'template'
export type CaptureKind = Extract<Kind,'node'|'question'|'evidence'>
export type Origin = 'user' | 'author' | 'ai'
export type Analysis = 'map' | 'question' | 'gaps' | 'evidence'
export type Turn = {question:string; response:string}
export type SourceInput = Segment & {paper:string; context?:string; translation?:string; printed_page?:string}
export type Source = SourceInput & {id:string; pdf_hash:string; created:string; updated:string}
export type Link = {from_id:string; to_id:string; relation:string; origin:Origin; explicit?:boolean}
export type Item = {
  id:string; kind:Kind; paper:string|null; title:string; text:string; category:string; status:string
  origin:Origin; edited:boolean; verification:'manual'|'verified'|'unverified'; unverified_quote:string; generation_key:string
  answer:string; ai_turns:Turn[]; context:string; conditions:string; limits:string; tags:string[]
  x:number; y:number; order:number; collapsed:boolean; anchors:string[]; created:string; updated:string
}
export type Snapshot = {items:Item[]; sources:Source[]; links:Link[]}
export type CaptureEntry = {kind:CaptureKind; paper:string; sources?:SourceInput[]; anchors?:string[]}
export type SourceJump = {source:Source; sequence:number}

export const nodeTypes = ['background','framework','challenge','insight','method','evidence','finding','contribution','limitation','openQuestion','existing','evaluation','mechanism']
export const nodeRelations = ['raises','explains','supports','verifies','qualifies','rebuts','derives','extends']
export const questionCategories = ['concept','prerequisite','method','mathematics','algorithm','logic','criticism','research','other']
export const questionStates = ['pending','studying','understood','unresolved','converted']
export const evidenceRoles = ['supports','challenges','theory','method','definition','qualifies','background','pending']
export const builtInTemplates: Record<string,string[]> = {
  social:['background','framework','challenge','mechanism','method','finding','contribution'],
  computing:['background','existing','challenge','insight','method','evaluation','contribution'],
  free:[],
}

export function newItem(kind:Kind, patch:Partial<Item> = {}): Item {
  return {
    id:crypto.randomUUID(),kind,paper:null,title:'',text:'',category:'',status:'',
    origin:'user',edited:false,verification:'manual',unverified_quote:'',generation_key:'',answer:'',ai_turns:[],
    context:'',conditions:'',limits:'',tags:[],x:24,y:24,order:0,collapsed:false,anchors:[],
    created:'',updated:'',...patch,
  }
}

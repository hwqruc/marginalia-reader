import CSL from 'citeproc'
import type { JSONContent } from '@tiptap/react'
import type { Paper } from '../types'

const xml=import.meta.glob('./csl/*',{eager:true,query:'?raw',import:'default'}) as Record<string,string>
const styles={
  apa:'APA 7',
  'china-national-standard-gb-t-7714-2015-numeric':'GB/T 7714 (2015)',
  'chicago-author-date':'Chicago author–date',
  ieee:'IEEE',
  'harvard-cite-them-right':'Harvard',
  'modern-language-association':'MLA',
}
export const availableStyles=Object.entries(styles).filter(([id])=>xml['./csl/'+id+'.csl'])
export type Cite={id:string;papers:string[];page:string;prefix:string;suffix:string;narrative:boolean}
export type Formatted={citations:Record<string,string>;references:string[];missing:Paper[]}

export function walk(node:JSONContent, visit:(node:JSONContent)=>void) {
  visit(node)
  node.content?.forEach(child=>walk(child,visit))
}

export function metadata(paper:Paper) {
  return {
    id:paper.id, type:paper.doi?'article-journal':'document', title:paper.title,
    author:paper.author.split(/;|\s+and\s+/).map(name=>name.trim()).filter(Boolean).map(name=>({literal:name})),
    ...(String(paper.year).match(/^\d{4}$/)?{issued:{'date-parts':[[Number(paper.year)]]}}:{}),
    ...(paper.doi?{DOI:paper.doi.replace(/^https?:\/\/doi.org\//,'')}:{}),
  }
}

export function formatCitations(doc:JSONContent,papers:Paper[],style:string):Formatted {
  const clusters:Cite[]=[]
  walk(doc,node=>{if(node.type==='citation')clusters.push(node.attrs as Cite)})
  if(!clusters.length)return {citations:{},references:[],missing:[]}
  const source=new Map(papers.map(paper=>[paper.id,paper]))
  const ids=[...new Set(clusters.flatMap(cluster=>cluster.papers))]
  const missing=ids.map(id=>source.get(id)).filter((paper):paper is Paper=>Boolean(paper&&(!paper.author||!paper.year)))
  const system={
    retrieveLocale:(language:string)=>xml[`./csl/locales-${language}.xml`]||xml['./csl/locales-en-US.xml'],
    retrieveItem:(id:string)=>{const paper=source.get(id);return paper?metadata(paper):{id,type:'document',title:'[Missing library item]'}},
  }
  const engine=new CSL.Engine(system,xml[`./csl/${style}.csl`]||xml['./csl/apa.csl'],'en-US')
  engine.setOutputFormat('text')
  engine.updateItems(ids)
  const citations:Record<string,string>={}
  for(const cluster of clusters){
    const items=cluster.papers.map(id=>({id,...(cluster.page?{locator:cluster.page,label:'page'}:{}),
      ...(cluster.prefix?{prefix:cluster.prefix}:{}),...(cluster.suffix?{suffix:cluster.suffix}:{})}))
    for(const [index,value] of engine.appendCitationCluster({citationID:cluster.id,citationItems:items,properties:{noteIndex:0}})){
      const current=clusters[index]
      if(!current)continue
      const author=current.narrative&&current.papers.length===1?source.get(current.papers[0])?.author.split(';')[0]?.trim():''
      const narrative=author&&value.startsWith('('+author+',')?author+' ('+value.slice(author.length+2).trimStart():value
      citations[current.id]=narrative
    }
  }
  const bibliography=engine.makeBibliography()
  return {citations,references:bibliography?bibliography[1].map(entry=>entry.trim()):[],missing}
}

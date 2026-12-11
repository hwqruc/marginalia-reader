import { useCallback, useEffect, useRef, useState } from 'react'
import { json } from '../api'
import type { Item, Link, Snapshot, Source, SourceInput } from './types'

export const empty:Snapshot = {items:[], sources:[],links:[]}

export const knowledgeApi = {
  load: () => json<Snapshot>('/knowledge'),
  async save(item:Item,sources:SourceInput[] = []) {
    const fields: Partial<Item> = {...item}
    delete fields.created
    delete fields.updated
    return json<Item>('/knowledge/items/'+item.id,'PUT',{...fields,sources})
  },
  source: (source:SourceInput) => json<Source>('/knowledge/anchors','POST',source),
  remove: (item:Item) => json('/knowledge/items/'+item.id,'DELETE'),
  link: (link:Link) => json<Link>('/knowledge/links','PUT',link),
  unlink: (link:Link) => json('/knowledge/links/'+link.from_id+'/'+link.to_id,'DELETE'),
}

export function useKnowledge(onError:()=>void) {
  const [snapshot,setSnapshot] = useState(empty)
  const generation=useRef(0)
  const refresh = useCallback(async () => {
    const revision=++generation.current
    const data=await knowledgeApi.load()
    if(revision===generation.current)setSnapshot(data)
  },[])
  useEffect(() => {void refresh().catch(onError)},[refresh,onError])
  return {snapshot,refresh}
}

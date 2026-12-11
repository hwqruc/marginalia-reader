import { useEffect, useRef, useState } from 'react'
import { stream } from '../api'
import type { Analysis } from './types'

export type Material = {id:string; text:string; page?:number}
export type AnalysisRequest = {task:Analysis; prompt:string; materials:Material[]}
export type MapResult = {
  nodes:{id:string;title:string;text:string;category:string;material:string;quote:string;page:number|null;verified:boolean}[]
  links:{start:string;end:string;relation:string;explicit:boolean}[]
}
export type Findings = {findings:{text:string;references:string[]}[]}

export function useAssist() {
  const [busy,setBusy] = useState(false)
  const [usage,setUsage] = useState(0)
  const [cost,setCost] = useState<Record<string,number>>({})
  const [error,setError] = useState('')
  const [progress,setProgress] = useState('')
  const request = useRef<AbortController | undefined>(undefined)
  useEffect(()=>()=>request.current?.abort(),[])
  async function run<T>(work:(ask:(body:AnalysisRequest)=>Promise<T>,signal:AbortSignal)=>Promise<void>) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true);setError('');setUsage(0);setCost({});setProgress('')
    try {
      await work(async body=>{
        let result:unknown
        await stream('/knowledge/analyze',body,controller.signal,event=>{
          if (event.text) setProgress(value=>(value+event.text).slice(-3000))
          if (event.result) result=event.result
          const currency=event.usage?.currency
          const fee=event.usage?.cost
          if(currency && fee!==undefined)setCost(value=>({...value,[currency]:(value[currency] ?? 0)+fee}))
          if (event.usage?.total_tokens) setUsage(value=>value+event.usage!.total_tokens!)
        })
        if (!result || controller.signal.aborted) throw new Error('Incomplete analysis')
        return result as T
      },controller.signal)
    } catch (reason) {
      setError(controller.signal.aborted ? 'cancelled' : reason instanceof Error ? reason.message : 'failed')
    } finally {
      request.current=undefined
      setBusy(false)
    }
  }
  return {busy,usage,cost,error,progress,run,cancel:()=>request.current?.abort()}
}

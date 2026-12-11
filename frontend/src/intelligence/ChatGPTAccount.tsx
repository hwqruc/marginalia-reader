import { useEffect,useState } from 'react'
import { json } from '../api'
import type { T } from '../i18n'
import type { Settings } from '../types'
import { researchText } from './labels'

type Status={available:boolean;connected:boolean;sharing:boolean;account?:string;pending?:boolean;error?:string}
type Model={id:string;name:string}
const signInErrors:Record<string,[string,string]>={
  authorization_failed:['Browser authorization did not complete. Try signing in again.','浏览器授权未完成，请重新登录。'],
  exchange_failed:['OpenAI could not complete the token exchange. Try signing in again.','OpenAI 未能完成令牌交换，请重新登录。'],
  openai_unreachable:['Marginalia could not complete its request to OpenAI. Check your network and try again.','Marginalia 未能完成与 OpenAI 的连接，请检查网络后重试。'],
  identity_failed:['Marginalia could not verify the returned ChatGPT identity.','Marginalia 无法验证返回的 ChatGPT 账号身份。'],
  keychain_failed:['Marginalia could not save the ChatGPT session. Check for a macOS Keychain prompt.','Marginalia 无法保存登录状态，请查看 macOS 钥匙串是否有授权提示。'],
}
const blank:Status={available:false,connected:false,sharing:false}

export default function ChatGPTAccount({draft,change,t}:{draft:Settings;change:(draft:Settings)=>void;t:T}) {
  const [status,setStatus]=useState<Status>(blank)
  const [models,setModels]=useState<Model[]>([])
  const [feedback,setFeedback]=useState('')
  const [loading,setLoading]=useState(false)
  const [welcome,setWelcome]=useState(()=>!localStorage.getItem('marginalia-plan-welcome'))
  const k=researchText(draft.language,key=>t(key as Parameters<T>[0]) ?? key)
  const signInError=status.error && signInErrors[status.error]?.[draft.language==='zh'?1:0]
  useEffect(()=>{
    let current=true
    const read=()=>json<Status>('/chatgpt').then(result=>{if(current)setStatus(result)}).catch(()=>{})
    void read()
    const timer=status.pending?window.setInterval(read,1300):0
    return ()=>{current=false;window.clearInterval(timer)}
  },[status.pending])
  useEffect(()=>{
    if(!status.sharing)return
    let current=true
    void json<Model[]>('/chatgpt/models').then(result=>{if(current)setModels(result)}).catch(()=>{})
    return ()=>{current=false}
  },[status.sharing,status.account])

  async function action(name:'start'|'signout'|'usage'|'models') {
    setFeedback('');setLoading(true)
    try {
      if(name==='models')setModels(await json<Model[]>('/chatgpt/models'))
      else {
        const result=await json<{revoked?:boolean}>('/chatgpt/'+name,'POST',{})
        if(name==='signout'){
          change({...draft,ai_route:'byok',plan_model:''})
          setModels([])
          if(!result.revoked)setFeedback(k('remotePending'))
        }
        setStatus(await json<Status>('/chatgpt'))
      }
    } catch {setFeedback(k('failed'))}
    finally {setLoading(false)}
  }

  return <section className="chatgpt-account">
    <strong>{k('connectPlan')}</strong>
    {!status.available && <p className="privacy">{k('macOnly')}</p>}
    {status.available && <>
      {status.connected && <p>{k('account')} · {status.account || 'ChatGPT'}</p>}
      {status.connected && <p className="privacy">{k(status.sharing?'planOn':'planOff')}</p>}
      <div className="inspector-actions">
        <button type="button" className="secondary" data-oai-siwc-button="" disabled={loading||status.pending}
          onClick={()=>void action('start')}>{k(status.connected?'reconnect':'continueChatGPT')}</button>
        {status.connected && <>
          <button type="button" className="secondary" onClick={()=>void action('usage')}>{k('manage')}</button>
          <button type="button" className="secondary" onClick={()=>void action('signout')}>{k('signout')}</button>
        </>}
      </div>
      {status.pending && <p role="status">{k('waiting')}</p>}
      {status.sharing&&welcome&&<div className="chatgpt-account">
        <p>{k('planOn')}</p><p className="privacy">{k('planWelcome')}</p>
        <button type="button" className="secondary" onClick={()=>{localStorage.setItem('marginalia-plan-welcome','seen');setWelcome(false)}}>{k('finish')}</button>
      </div>}
      {status.sharing && <div className="form-grid">
        <label>{k('model')}<select value={draft.plan_model} aria-label={k('planModel')}
          onChange={event=>change({...draft,plan_model:event.target.value,ai_route:event.target.value?'chatgpt':'byok'})}>
          <option value="">{k('choose')}</option>
          {draft.plan_model&&!models.some(model=>model.id===draft.plan_model)&&<option>{draft.plan_model}</option>}
          {models.map(model=><option value={model.id} key={model.id}>{model.name}</option>)}
        </select></label>
        <button className="text-action" type="button" onClick={()=>void action('models')}>{k('discover')}</button>
        <label className="full">{k('settings')}<select value={draft.ai_route} onChange={event=>
          change({...draft,ai_route:event.target.value as Settings['ai_route']})}>
          <option value="byok">{k('viaByok')}</option>
          <option value="chatgpt" disabled={!draft.plan_model}>{k('viaPlan')}</option>
        </select></label>
      </div>}
    </>}
    {(feedback||status.error)&&<p role="status" className="error">{feedback||signInError||k('failed')}</p>}
  </section>
}

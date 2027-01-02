import {cleanTurn,cleanResult,rulesFor} from '../public/preview/creative.js'
import {compileFunction} from 'node:vm'

export function createCreativeAPI(env,request=fetch,{useMemoryLimit=true}={}){
  const key=env.AZURE_OPENAI_API_KEY
  const chat=env.AZURE_CHAT_URL
  const artKey=env.AZURE_IMAGE_API_KEY||key
  const img=env.ENABLE_PRO_IMAGES==='1'&&env.AZURE_IMAGE_URL
  const configured=url=>typeof url==='string'&&url.startsWith('https://')
  const ready=!!key&&configured(chat)
  const enabledImages=!!artKey&&configured(img)
  const limit=(v,n)=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):n
  let texts=limit(env.TEXT_REQUEST_LIMIT,20),images=limit(env.IMAGE_REQUEST_LIMIT,3)
  const capabilities=()=>({text:ready&&(!useMemoryLimit||texts>0),image:enabledImages&&images>0,remainingImages:enabledImages?images:0})
  const fail=code=>{throw Object.assign(Error('Director unavailable'),{code})}
  const rate=v=>v!=null&&v!==''&&Number.isFinite(+v)&&+v>=0?+v:null
  async function send(url,secret,payload,signal){
    const deadline=AbortSignal.timeout(120000)
    const r=await request(url,{method:'POST',redirect:'error',headers:{'api-key':secret,'content-type':'application/json'},
      body:JSON.stringify(payload),signal:signal?AbortSignal.any([signal,deadline]):deadline})
    if(!r.ok)fail(r.status===429?429:502)
    return r.json()
  }
  async function run(body,signal){
    if(body?.action==='generate_image'){
      if(!enabledImages)fail(403)
      const sizes={'9:16':'1024x1536','16:9':'1536x1024','1:1':'1024x1024'}
      if(!Object.hasOwn(sizes,body.ratio)||typeof body.prompt!=='string'||!body.prompt.trim()||body.prompt.length>2500)fail(400)
      if(!images)fail(429)
      images--
      const response=await send(img,artKey,{model:env.AZURE_IMAGE_DEPLOYMENT,prompt:body.prompt,n:1,size:sizes[body.ratio],output_format:'png'},signal)
      const image=response.data?.[0]?.b64_json
      if(typeof image!=='string'||!image.startsWith('iVBORw0KGgo')||image.length>32000000)fail(502)
      return {image,meter:{kind:'image',images:1,usd:rate(env.IMAGE_USD)}}
    }
    if(body?.action!=='direct')fail(400)
    if(!ready)fail(403)
    let input
    try{input=cleanTurn(body.input)}catch{fail(400)}
    const code=input.mode==='animate'
    const separate=code&&configured(env.AZURE_CODE_URL)
    const model=separate?env.AZURE_CODE_DEPLOYMENT:env.AZURE_CHAT_DEPLOYMENT
    const url=separate?env.AZURE_CODE_URL:chat
    if(useMemoryLimit){
      if(!texts)fail(429)
      texts--
    }
    const response=await send(url,key,{model,messages:[{role:'system',content:rulesFor(input)},{role:'user',content:JSON.stringify(input)}],
      response_format:{type:'json_object'},max_completion_tokens:code?Math.min(16000,4200*input.shots.length):input.mode==='chat'?3200:Math.min(16000,Math.max(4000,1200+input.shots.length*600))},signal)
    const usage=response.usage
    const prefix=separate?'CODE':'CHAT'
    const a=rate(env[prefix+'_INPUT_USD_PER_MILLION']),b=rate(env[prefix+'_OUTPUT_USD_PER_MILLION'])
    const tokensIn=rate(usage?.prompt_tokens),tokensOut=rate(usage?.completion_tokens)
    const usd=[a,b,tokensIn,tokensOut].includes(null)?null:(tokensIn*a+tokensOut*b)/1e6
    const meter={kind:input.mode,tokensIn,tokensOut,usd}
    try{
      let parsed
      try{parsed=JSON.parse(response.choices[0].message.content)}
      catch{throw Object.assign(Error('Invalid JSON'),{detail:'json_parse'})}
      const answer=cleanResult(parsed,input)
      // Parse the same function body the player expects. Never run model code on the server.
      if(code)for(const clip of answer.clips){
        if(clip.js){
          try{compileFunction(clip.js,['root','tl','gsap','D','accent'])}
          catch{throw Object.assign(Error('Invalid JS'),{detail:'js_syntax'})}
        }
      }
      return {answer,meter}
    }
    catch(err){
      const detail=err?.detail||'invalid'
      const finishReason=response?.choices?.[0]?.finish_reason||null
      console.error('Director invalid_response',detail,finishReason)
      return {error:'invalid_response',detail,finishReason,meter}
    }
  }
  return {capabilities,run}
}

// Private, single-creator preview. Keys and model endpoints live on the server only.
// Start with node server/reelcraft-preview.mjs. Never expose this dev host publicly.
import {createCreativeAPI} from './director-api.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {editRules,cleanResponse} from '../public/preview/plan-engine.js'
import {briefRules,validateBrief} from '../public/preview/direction.js'
import {checkPlan,planRules,canDirect} from '../public/preview/director.js'
import {motions,validatePatch} from '../public/preview/project.js'

const base=new URL('../public/preview/',import.meta.url)
const types={html:'text/html',css:'text/css',js:'text/javascript',woff:'font/woff',webp:'image/webp',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg'}
const ratioList=['9:16','1:1','16:9']
const rules='Edit only the selected scene as instructed. Keep language, timing and movement unless explicitly changed. Return a JSON object of changed fields only. Allowed keys are text (string), sec (number), color (#rrggbb), motion (Push in, Pull back, Pan left, Pan right, Still, Dolly, Rack focus, Handheld, Crash zoom, Parallax), captions (boolean). Never include HTML, code, other scenes, or commentary.'
function requireInput(ok,code=400){
  if(!ok)throw Object.assign(Error('Cannot process the request.'),{code})
}
function bounded(s,n){requireInput(typeof s==='string'&&s.trim()&&s.length<=n);return s}
function address(url,key){
  if(!url||!key)return null
  const u=new URL(url)
  if(u.protocol!=='https:'||u.username||u.password)throw Error('Set the full HTTPS Azure endpoint URL.')
  return u.href
}
function allowance(value,fallback){
  if(value===undefined)return fallback
  const n=Number(value)
  return Number.isSafeInteger(n)&&n>=0?n:0
}
export function createDirector(env={},request=fetch){
  const creative=createCreativeAPI(env,request)
  const textKey=env.AZURE_OPENAI_API_KEY, imageKey=env.AZURE_IMAGE_API_KEY||textKey
  const chat=address(env.AZURE_CHAT_URL,textKey)
  const images=env.ENABLE_PRO_IMAGES==='1'&&address(env.AZURE_IMAGE_URL,imageKey)
  let remainingText=allowance(env.TEXT_REQUEST_LIMIT,20),remainingImages=allowance(env.IMAGE_REQUEST_LIMIT,3)
  const capabilities=()=>({text:!!chat&&remainingText>0&&creative.capabilities().text,image:!!images&&remainingImages>0,remainingImages:images?remainingImages:0})
  async function call(url,key,payload,signal,timeout){
    const deadline=AbortSignal.timeout(timeout)
    const response=await request(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','api-key':key},
      body:JSON.stringify(payload),signal:signal?AbortSignal.any([signal,deadline]):deadline})
    requireInput(response.ok,502)
    return response.json()
  }
  async function run(body,signal){
    requireInput(body&&typeof body==='object')
    const {action}=body
    if(action==='direct'){
      requireInput(chat,403)
      requireInput(remainingText>0,429)
      remainingText--
      return creative.run(body,signal)
    }
    if(action==='generate_image'){
      requireInput(images,403)
      const prompt=bounded(body.prompt,2500)
      requireInput(ratioList.includes(body.ratio))
      const size={'9:16':'1024x1536','1:1':'1024x1024','16:9':'1536x1024'}[body.ratio]
      requireInput(remainingImages>0,429)
      remainingImages--
      const result=await call(images,imageKey,{model:env.AZURE_IMAGE_DEPLOYMENT,prompt,size,n:1,output_format:'png'},signal,150000)
      const image=result?.data?.[0]?.b64_json
      requireInput(typeof image==='string'&&image.startsWith('iVBORw0KGgo')&&image.length<32000000,502)
      return {image,meter:{kind:'image',images:1,usd:env.IMAGE_USD&&Number(env.IMAGE_USD)>=0?Number(env.IMAGE_USD):null}}
    }
    requireInput(['plan_story','update_scene','direct_shots','revise_plan'].includes(action))
    requireInput(chat,403)
    let data,system,scene
    if(action==='direct_shots'){
      const {lines,style,ratio}=body
      requireInput(ratioList.includes(ratio)&&Array.isArray(lines)&&lines.every(t=>typeof t==='string')&&canDirect(lines))
      data={style:bounded(style,64),ratio,lines:lines.map((text,id)=>({id,text}))}
      system=briefRules
    }else if(action==='update_scene'||action==='revise_plan'){
      const c=body.context,s=c?.scene
      requireInput(s&&motions.includes(s.motion)&&Number.isFinite(s.sec)&&ratioList.includes(c.ratio))
      requireInput(typeof s.text==='string'&&s.text.length<=8000&&/^#[\da-f]{6}$/i.test(s.color))
      scene={key:bounded(c.sceneId,128),text:s.text,sec:s.sec,motion:s.motion,color:s.color}
      data={instruction:bounded(body.instruction,600),ratio:c.ratio,scene:{text:s.text,sec:s.sec,motion:s.motion,color:s.color}}
      if(c.memory){
        requireInput(typeof c.memory==='object'&&!Array.isArray(c.memory))
        data.memory={}
        for(const [key,n] of Object.entries({style:64,palette:32,note:240,role:32,visual:32,type:32,transition:32,sound:32})){
          const value=c.memory[key]
          if(value!==undefined){
            requireInput(typeof value==='string'&&value.length<=n)
            data.memory[key]=value
          }
        }
      }
      if(action==='revise_plan')requireInput(s.text.length<=1200)
      system=action==='revise_plan'?editRules:rules
    }else{
      requireInput(ratioList.includes(body.ratio)&&Number.isFinite(body.length)&&body.length>=1&&body.length<=120)
      data={topic:bounded(body.topic,8000),style:bounded(body.style,64),ratio:body.ratio,duration:body.length}
      system=planRules
    }
    requireInput(remainingText>0,429)
    remainingText--
    const response=await call(chat,textKey,{model:env.AZURE_CHAT_DEPLOYMENT,messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(data)}],
      response_format:{type:'json_object'},max_completion_tokens:scene?512:action==='direct_shots'?Math.min(4800,400+body.lines.length*265):1800},signal,60000)
    const result=JSON.parse(response.choices[0].message.content)
    if(action==='revise_plan')return cleanResponse(result)
    if(action==='direct_shots')return {shots:validateBrief(result,body.lines)}
    if(!scene)return {scenes:checkPlan(result)}
    const fields=validatePatch({scenes:[scene]},scene.key,result)
    return {fields}
  }
  return {capabilities,run}
}

async function parseBody(req){
  const parts=[]
  let size=0
  for await(const chunk of req){size+=chunk.length;requireInput(size<65536,413);parts.push(chunk)}
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{requireInput(false)}
}

export function makeServer(env=process.env,request=fetch){
  const director=createDirector(env,request)
  const server=createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const json=(status,body)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body))
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    try{
      requireInput(req.headers.host===host,403)
      if(req.url==='/api/director'||req.url==='/preview/api/director'){
        if(req.method==='GET')return json(200,director.capabilities())
        requireInput(req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['content-type']?.split(';')[0]==='application/json',403)
        const controller=new AbortController()
        res.on('close',()=>{if(!res.writableEnded)controller.abort()})
        return json(200,await director.run(await parseBody(req),controller.signal))
      }
      requireInput(req.method==='GET',405)
      if(['/preview','/preview/'].includes(req.url))return res.writeHead(302,{Location:'/'}).end()
      const name=req.url==='/'?'index.html':req.url.match(/^\/(?:preview\/)?((?:assets\/)?[A-Za-z0-9_.-]+\.[a-z0-9]+)$/)?.[1]
      const ext=name?.split('.').pop()
      requireInput(name&&Object.hasOwn(types,ext),404)
      const buf=await readFile(new URL(name,base))
      res.writeHead(200,{'Content-Type':types[ext]}).end(buf)
    }catch(e){
      if(!res.destroyed)json(e.code==='ENOENT'?404:Number.isInteger(e.code)&&e.code>=400&&e.code<600?e.code:502,{error:'Request unavailable. Check input, credentials and limits.'})
    }
  })
  return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||4178)
  makeServer().listen(port,'127.0.0.1',()=>console.log('ReelCraft Studio at http://127.0.0.1:'+port+'/'))
}

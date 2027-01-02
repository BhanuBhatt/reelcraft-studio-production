// The renderer reads the scene list. Patches and history address individual IDs.
// Images are immutable references. A replacement never edits the original bytes.
export const uid=()=>crypto.randomUUID()
export const total=p=>p.scenes.reduce((n,s)=>n+s.sec,0)
export const start=(p,i)=>p.scenes.slice(0,i).reduce((n,s)=>n+s.sec,0)
export const label=(p,i)=>i===0?'Hook':i===p.scenes.length-1?'Outro':'Scene '+String(i+1).padStart(2,'0')
import { cameras } from './motion.js'
export const motions=cameras
export const fonts=['Bebas Neue','DM Sans','Fraunces']
export const presets=['Highlight','Classic','Boxed']
export const catalog=(id,variant=0)=>'assets/'+id+(variant?'-'+variant:'')+'.webp'
export const visual=s=>s.asset||(s.art===''?null:catalog(s.art,s.variant))
export const sampleDuration=12
export const sourceLabel=s=>s.assetName||s.art+(s.variant?' '+s.variant:'')
// Keep the brief editable. Compose shared lighting and framing only on output.
export function promptFor(p,s,slot='asset'){
  const b=s.fx?.bible||p.direction?.bible
  const i=slot.startsWith('part')?Number(slot.slice(4)):-1
  const part=s.fx?.parts?.[i]
  const cut=slot!=='asset'
  const brief=part?.prompt||(i>=0?({Balance:['Left comparison object','Right comparison object'],Seats:['One chair'],Salute:['One cannon'],Throne:['One chair']}[s.fx?.action]?.[i]):'')||s.prompt||('Illustrate “'+s.text+'” with one specific subject in action.')
  if(!p.studio?.agent&&!b&&!cut&&!s.fx?.parts)return s.prompt||('Create a '+p.ratio+' editorial photograph for this line — “'+s.text+'”. One clear focal point, cinematic light, realistic textures, space in the lower third for captions, no lettering or watermarks.')
  const lock=b?['Art direction — '+b.direction,'Key light — '+b.light,'Lens and perspective — '+b.lens,'Surface detail — '+b.material,'Grade — '+b.grade+' ('+b.ground+', '+b.ink+', '+b.accent+')','Continuity — '+b.continuity].join('. '):'Consistent perspective, directional studio light and realistic surface detail'
  const framing=cut?'Single isolated object. Center the entire silhouette with clear margins. Pure solid #FFFFFF background, no floor, background shadows or reflections. Preserve subject shading and clean edges for cutout.':
    p.ratio+' frame. Separate foreground and background depth. Reserve the lower third for captions.'+(s.fx?.parts?.length?' Background plate only. Leave action space clear and exclude these separately composited objects — '+s.fx.parts.map(v=>v.name).join(', ')+'.':'')
  return [brief.slice(0,650),lock,framing,'No lettering, numerals, logos, watermarks, border or baked-in graphics.'].join('\n')
}
export function promptSheet(p){
  return p.scenes.flatMap((s,i)=>s.text?[['Scene '+(i+1)+' · Background',promptFor(p,s)].join('\n'),
    ...(s.fx?.parts||[]).map((v,j)=>'Scene '+(i+1)+' · '+v.name+' · part'+j+'.png\n'+promptFor(p,s,'part'+j))]:[]).join('\n\n')
}
export function cut(input){
  return input.split(/(?<=[?!.।])\s+|\n+/).flatMap(text=>{
    const words=text.trim().split(/\s+/)
    if(words.length<=22)return [text.trim()]
    const out=[]
    while(words.length)out.push(words.splice(0,16).join(' '))
    return out
  }).filter(Boolean)
}
export function distribute(length,lines){
  const weights=lines.map(t=>Math.max(3,t.trim().split(/\s+/).length))
  let remaining=Math.max(Math.round(length*10),lines.length*5)-lines.length*5
  let sum=weights.reduce((a,b)=>a+b,0)
  return weights.map(w=>{
    const n=Math.round(remaining*w/sum)
    remaining-=n;sum-=w
    return (n+5)/10
  })
}
export function newProject(t,options,brand){
  const {name=t.name,lines=t.lines,ratio='9:16',length=t.length}=options
  const sample=lines.join(' ')===t.lines.join(' ')?t.id:''
  const times=options.times|| (sample?distribute(length,lines.map(()=>'')):distribute(length,lines))
  return {id:uid(),kind:'storyboard',schema:2,revision:0,name,ratio,sample,brand:{...brand},captions:true,captionStyle:'Highlight',volume:80,sfx:false,code:'',assets:[],
    scenes:lines.map((text,i)=>({key:uid(),art:t.id,variant:i%3,text,...(!sample?{fx:{type:['Word rise','Line mask','Focus'][i%3],cut:i%3===1?'Curtain':'Cut',cue:'Whoosh',plate:'Photo'}}:{}),sec:times[i],prompt:options.prompts?.[i]||'',motion:motions[i%3],locked:false}))}
}
export function upgrade(p){
  p.kind='storyboard';p.schema=2;p.revision??=0;p.assets??=[]
  p.history??=[];p.future??=[];p.messages??=[]
  for(const scene of p.scenes){scene.key??=uid();scene.locked??=false}
  return p
}
export function sceneContext(p,s){
  // Never send other scenes, uploaded images, project HTML or chat history.
  const memory=p.memory?{
    style:String(p.memory.style||'').slice(0,64),palette:String(p.memory.palette||'').slice(0,32),
    note:String(p.memory.note||'').slice(0,240),role:String(s.direction?.intent||'').slice(0,32),
    visual:String(s.direction?.look||'').slice(0,32),type:String(s.fx?.type||'').slice(0,32),
    transition:String(s.fx?.cut||'').slice(0,32),sound:String(s.fx?.cue||'').slice(0,32)
  }:null
  return {sceneId:s.key,revision:p.revision,ratio:p.ratio,...(memory?{memory}:{}),scene:{text:s.text,sec:s.sec,motion:s.motion,asset:sourceLabel(s),color:s.color||p.brand.color}}
}
export function validatePatch(p,id,fields){
  const s=p.scenes.find(x=>x.key===id)
  if(!s)throw Error('Scene not found.')
  if(s.locked)throw Error('Unlock the scene first.')
  const rules={text:v=>typeof v==='string'&&v.length<=8000,sec:v=>Number.isFinite(v)&&v>=.5&&v<=3600,
    motion:v=>motions.includes(v),color:v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v),font:v=>fonts.includes(v),captions:v=>typeof v==='boolean',
    captionStyle:v=>presets.includes(v)}
  const patch={}
  for(const [k,v] of Object.entries(fields)){
    if(!Object.hasOwn(rules,k)||!rules[k](v))throw Error('That change needs a different value.')
    patch[k]=v
  }
  if('text' in patch&&patch.text!==s.text&&s.prompt)patch.prompt=''
  if(!Object.keys(patch).length)throw Error('No scene change found.')
  return patch
}

// History stores only changed scenes and their list positions, never full video snapshots.
export function commit(p,description,ops,{merge='',allowLock=false}={}){
  if(!ops.length)return false
  const scenes=p.scenes.slice(),meta={},steps=[]
  for(const op of ops){
    if(op.meta){
      const before={}
      for(const k of Object.keys(op.meta))before[k]=p[k]??null
      steps.push({before,after:op.meta,meta:true});Object.assign(meta,op.meta);continue
    }
    const i=scenes.findIndex(s=>s.key===op.key),old=scenes[i]
    if(!old&&!op.add)throw Error('Scene no longer exists.')
    if(old?.locked&&!(allowLock&&Object.keys(op.set||{}).join()==='locked'))throw Error('Unlock this scene to edit it.')
    const after=op.remove?null:op.add||{...old,...op.set}
    if(after && old && after.key!==old.key)throw Error('Scene identity changed.')
    if(after && (!Number.isFinite(after.sec)||after.sec<=0))throw Error('Choose a positive duration.')
    if(old && op.to===undefined && JSON.stringify(old)===JSON.stringify(after))continue
    if(old)scenes.splice(i,1)
    const to=op.to??(old?i:scenes.length)
    if(after)scenes.splice(to,0,after)
    steps.push({before:old||null,after,from:i,to})
  }
  if(!steps.length)return false
  if(!scenes.length)throw Error('Keep at least one scene.')
  const prev=p.history.at(-1)
  const now=Date.now()
  if(merge&&prev?.merge===merge&&now-prev.time<1200&&!p.future.length&&steps.length===1){
    prev.steps[0].after=steps[0].after;prev.time=now
  }else p.history.push({description,steps,merge,time:now})
  p.history=p.history.slice(-60)
  p.future=[];p.scenes=scenes;Object.assign(p,meta);p.revision++
  return true
}
export function travel(p,redo=false){
  const change=(redo?p.future:p.history).pop()
  if(!change)return
  for(const step of redo?change.steps:[...change.steps].reverse()){
    const target=redo?step.after:step.before
    if(step.meta){Object.assign(p,target);continue}
    const key=(step.before||step.after).key
    const index=p.scenes.findIndex(s=>s.key===key)
    if(index>=0)p.scenes.splice(index,1)
    if(target)p.scenes.splice(redo?step.to:step.from,0,target)
  }
  ;(redo?p.history:p.future).push(change)
  p.revision++
  return change
}
export function targetIndex(p,selected,text){
  text=text.replace(/["“].*?["”]/g,'')
  const n=text.match(/(?:scene|shot|सीन)\s*#?\s*(\d+)|(\d+)(?:st|nd|rd|th)?\s*(?:scene|shot)/i)
  if(n)return Number(n[1]||n[2])-1
  if(/\b(hook|intro|opening|pehla|first)\b/i.test(text))return 0
  if(/\b(outro|ending|last|aakhri)\b/i.test(text))return p.scenes.length-1
  if(/\b(this|selected|current|yahi)\b/i.test(text))return selected
  const normalize=str=>str.toLowerCase().replace(/bakr[aie]|बकर[ाे]/g,'goat')
  const keywords=normalize(text).split(/\W+/).filter(w=>w.length>=4&& !['change','scene','image','photo','make','remove','replace','karo','wala','wali','text','visual','motion','color','with','this','that','only','karna','kar','caption'].includes(w))
  const scores=p.scenes.map(s=>keywords.filter(word=>normalize(s.text+' '+(s.assetName||'')+' '+(s.art==='goat'&&!s.variant?'goat mala garland':'')).includes(word)).length)
  const best=Math.max(...scores)
  return best>0&&scores.filter(x=>x===best).length===1?scores.indexOf(best):selected
}

export function parseLocal(input,s){
  const q=input.toLowerCase().trim()
  const quoted=input.match(/["“](.+?)["”]/)
  if(quoted&&/text|caption|title|likh|line|replace|rename/i.test(input))return {text:quoted[1]}
  const patch={}
  const seconds=q.match(/(\d+(?:\.\d+)?)\s*(?:s\b|sec|second)/)
  if(seconds)patch.sec=+seconds[1]
  const movements={'Push in':/push in|zoom in|paas lao/,'Pull back':/zoom out|pull back/,'Pan left':/pan left|left pan/,'Pan right':/pan right|right pan/,Still:/still|no motion|stop motion|static/}
  for(const [motion,re] of Object.entries(movements))if(re.test(q))patch.motion=motion
  for(const name of motions.slice(5))if(q.includes(name.toLowerCase()))patch.motion=name
  const colors={red:'#ff4444',blue:'#38a5ff',yellow:'#ffd43d',orange:'#ff5a27',white:'#ffffff',green:'#60ec9b',pink:'#ff72ca',purple:'#ba9bff',laal:'#ff4444',peela:'#ffd43d'}
  const color=q.match(/#[a-f0-9]{6}/)?.[0]||Object.entries(colors).find(([k])=>q.split(/\W+/).includes(k))?.[1]
  if(color)patch.color=color
  if(/uppercase|all caps|capital|bade akshar/.test(q))patch.text=s.text.toUpperCase()
  if(/shorten|shorter|chota|chhota|kam words|short kar/.test(q))patch.text=s.text.trim().split(/\s+/).slice(0,Math.max(1,Math.min(6,s.text.split(/\s+/).length-1))).join(' ')
  if(/caption|subtitle/.test(q)){
    if(/\b(hide|off|remove|hata|band)\b/.test(q))patch.captions=false
    if(/\b(on|show|enable)\b/.test(q))patch.captions=true
  }
  return patch
}


// Caption files supply real boundaries. Keep silent gaps instead of shifting later lines.
export function fromSRT(text){
  const seconds=s=>s.split(':').reduce((t,n)=>60*t+Number(n.replace(',','.')),0)
  const lines=[],times=[]
  let end=0
  for(const block of text.replace(/\r/g,'').trim().split(/\n\s*\n/)){
    const match=block.match(/^(?:\d+\s+)?(\d\d:\d\d:\d\d[.,]\d{3})\s*-->\s*(\d\d:\d\d:\d\d[.,]\d{3})[^\n]*\n([\s\S]+)/)
    if(!match)return null
    const a=seconds(match[1]),b=seconds(match[2])
    if(b<=a||a<end-.001)return null
    if(a-end>.001){lines.push('');times.push(+(a-end).toFixed(3))}
    lines.push(match[3].replace(/<[^>]*>/g,'').trim())
    times.push(+(b-a).toFixed(3))
    end=b
  }
  return lines.length?{lines,times}:null
}

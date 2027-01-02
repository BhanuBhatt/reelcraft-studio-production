import {motionBatchSize} from './creative.js'
import {styleShot,choreograph,bindAssets} from './art-direction.js'
import {localArt} from './local-art.js'
import {compile,recording,reviewIssues,inspect,planShots,assemble,schedule} from './direction.js'
import {localEdit,revise,explainChange,isApproval,shotIndex,memoryOf} from './plan-engine.js'
import {features,turn} from './director.js'
import {total} from './project.js'
import {auditArtwork,agentVerifier} from './art-check.js'
import {checkFrames} from './frame-check.js'
import {adviceOnly,readStory,narrative,withBeat,naturalPacing,hitTime} from './story.js'
import {effect} from './motion.js'

const spoken=p=>p.scenes.map((s,i)=>s.text.trim()?i:-1).filter(i=>i>=0)
const ai=()=>features().text||features().local
const invalid=t=>/^(?:[bcdfghjklmnpqrstvwxyz]{7,}|(.)\1{5,}|[^\p{L}\p{N}]+)$/iu.test(t.trim())
const srcName=s=>s.overlay?'cutout':s.fx?.plate==='Photo'?s.asset?'uploaded photo':s.art:'typography'
const hindi=t=>/[\u0900-\u097f]|\b(?:ye|hai|kya|ki|ka|mere|se|bhai|aur|mein|bhi|tum|agar|agr|hain|kaise)\b/i.test(t)
const short=(t,n=240)=>String(t||'').slice(0,n)
export async function createDraft(input){
  if(invalid(input.topic||input.lines.join(' ')))throw Error('Add a topic or a line of narration to start.')
  if(input.voice){
    try{
      const track=await recording(input.voice.file,new AbortController().signal)
      input.length=track.length;input.pauses=track.pauses
    }catch{
      if(!input.voice.duration)throw Error('Couldn’t open the recording. Choose a playable audio file.')
      input.length=input.voice.duration
    }
  }
  const p=compile(input.lines,input)
  p.studio={phase:'new',topic:input.topic||'',length:input.length,theme:input.theme,locked:!!(input.length||input.times),locale:hindi(input.lines.join(' '))?'hi':'en'}
  p.memory=memoryOf(p,'')
  p.messages=[{user:true,text:short(input.topic||input.lines.join('\n'),450)+(input.lines.join(' ').length>450?'…':'')}]
  // The first frame is a live draft. Reuse visual depth for photos, avoid distracting type-only loops.
  p.scenes.forEach((s,i)=>{
    const clip=localArt(s)
    if(clip){
      s.fx={...s.fx,clip,plate:'Ink',layout:'Caption',ground:'#171b22',ink:'#fff9ea',rule:false}
      s.direction.look='Motion'
    }
    if(s.direction.look==='Headline'&&s.fx.rule&&!s.fx.autoAction&&s.text&&i%2===0){
      s.fx.detail='index';s.fx.rule=false
    }
  })
  const read=readStory(input.lines)
  if(read.story)p.direction.story=read.story
  p.scenes=p.scenes.map((s,i)=>withBeat(naturalPacing(s,read.beats[i]),read.beats[i]))
  p.sfx=p.scenes.some(s=>s.fx.cue!=='Off')
  return p
}
export function meter(p,item){
  if(!item)return
  const row=p.usage??={requests:0,images:0,input:0,output:0,usd:0,unknown:0,byKind:{}}
  row.requests++;row.images+=item.images||0;row.input+=item.tokensIn||0;row.output+=item.tokensOut||0
  if(Number.isFinite(item.usd))row.usd+=item.usd
  else row.unknown++
  row.byKind[item.kind]=(row.byKind[item.kind]||0)+1
}
function item(p,i,code=false){
  const s=p.scenes[i],f=effect(s)
  const beat=s.direction?.beat
  const hit=hitTime(s.text,s.sec,beat?.trigger)??+(s.sec*.52).toFixed(3)
  return {beat,hit,id:i+1,text:short(s.text,1400),sec:s.sec,role:beat?.role||s.direction?.intent||'',motion:s.motion,cut:f.cut,type:f.type,cue:f.cue,
    layout:f.layout,look:s.direction?.look||'',object:f.object,color:s.color||p.brand.color,asset:f.background&&!s.asset?'background placeholder':srcName(s),
    ...(f.parts?.length?{parts:f.parts,rig:f.action}:{}),
    concept:short(s.concept,code?300:230),prompt:short(s.prompt,code?180:120),
    band:s.overlay?'10–30%':f.layout==='Caption'?'15–58%':f.layout==='Cover'?'65–83%':'45–80%'}
}
function request(p,mode,indices,instruction,signal,charge,bible=p.direction?.bible){
  if(mode!=='plan'&&indices.length===1)bible=p.scenes[indices[0]].fx?.bible||bible
  const lines=p.scenes.map(s=>s.text)
  const read=readStory(lines,instruction)
  const first=indices[0],last=indices.at(-1)
  return turn({mode,bible,agent:p.studio?.agent,discuss:mode==='chat'&&adviceOnly(instruction),story:p.direction?.story||read.story,
    narrative:first==null?undefined:narrative(lines,read,first,last,p.scenes[first-1]?.direction?.beat?.link),
    ratio:p.ratio,style:p.direction?.style||'Auto style',duration:total(p),
    shots:indices.map(i=>item(p,i,mode==='animate')),instruction,
    memory:p.memory?short([p.memory.style,p.memory.palette,p.memory.note].filter(Boolean).join(' · '),400):'',
    recent:mode==='chat'||mode==='clarify'?p.messages.slice(1,-1).filter(m=>!m.status).slice(-4).map(m=>(m.user?'Creator ':'Director ')+short(m.text,330)):[]},signal,charge)
}
function applyArt(s,o,i){
  const fx={...s.fx}
  for(const key of ['cut','type','cue','object'])if(o[key])fx[key]=o[key]
  if(!i)fx.cut='Cut'
  if(o.cue)fx.cueAt=o.cue==='Impact'?7:0
  if(o.concept){
    if(fx.layout==='Cover')fx.layout='Editorial'
    fx.rule=false;delete fx.detail
  }
  if(o.look==='Headline'&&!s.asset&&!s.overlay&&(!fx.action||fx.action==='None')){
    fx.plate='Ink';fx.layout=o.concept?'Editorial':'Cover';fx.chart='None';fx.ground='#191d20';fx.ink='#fffaf0'
  }
  const shot={...s,fx,...(o.motion?{motion:o.motion}:{}),...(o.prompt?{prompt:o.prompt}:{}),
    ...(o.concept?{concept:o.concept}:{}),...(o.color?{color:o.color}:{}),...(o.captions!=null?{captions:o.captions}:{}),
    direction:{...s.direction,...(o.reason?{reason:o.reason}:{}),...(o.look==='Headline'&&fx.plate==='Ink'?{look:'Headline'}:{})}}
  const result=bindAssets(choreograph(shot,o))
  return o.beat?withBeat(result,{...s.direction?.beat,...o.beat}):result
}
export function makePlan(p,answer,idea){
  const byId=new Map(answer.shots.map(o=>[o.id,o]))
  const lines=idea?answer.shots.map(o=>o.text):p.scenes.map(s=>s.text)
  const options={name:p.name,brand:p.brand,style:p.direction.style,ratio:p.ratio,length:p.studio.length,theme:p.studio.theme,engine:features().text?'AI':'On-device AI'}
  const beats=inspect(lines)
  const shots=planShots(beats,options.style,lines.map((_,i)=>byId.get(i+1)),options.theme)
  const timing=idea?schedule(lines,options):{...p.direction,times:p.scenes.map(s=>s.sec)}
  const plan=assemble(beats,shots,timing,options)
  const read=readStory(lines)
  if(answer.story||read.story)plan.direction.story=answer.story||read.story
  plan.scenes=plan.scenes.map((s,i)=>{
    if(!idea)s.key=p.scenes[i].key
    const o=byId.get(i+1)
    if(!o)return withBeat(naturalPacing(s,read.beats[i]),read.beats[i])
    const beat={...read.beats[i],...o.beat}
    // Topic heuristics are for offline drafts. The approved shot chooses its own mechanics.
    if(s.fx.autoAction)s.fx={...shots[i].fx,action:'None',autoAction:false}
    if(o.look==='Cutout'&&!s.overlay&&!o.parts?.length&&!o.rig){
      return applyArt(s,{...o,beat,rig:'Layers',parts:[{name:'Subject',prompt:short(o.prompt||s.text,360)}]},i)
    }
    return applyArt(s,{...o,beat})
  })
  if(answer.bible){
    plan.direction.bible=answer.bible
    plan.scenes=plan.scenes.map(s=>styleShot(s,answer.bible))
  }
  const themed=!answer.bible&&answer.palette?revise(plan,{index:0,fields:{},overall:answer.palette},true):plan
  return {scenes:themed.scenes,direction:themed.direction,sfx:themed.scenes.some(s=>s.fx.cue!=='Off')}
}
export async function initialPlan(p,signal,charge){
  if(!ai())return {phase:'offline'}
  const idea=!!p.studio.topic,indices=spoken(p)
  if(!idea&&indices.some(i=>p.scenes[i].text.length>1400)||idea&&p.studio.topic.length>8000)throw Error('The draft is ready. Shorten the very long line to use AI planning.')
  const results=[]
  if(idea)results.push(await request(p,'idea',[],p.studio.topic,signal,charge))
  else for(let i=0;i<indices.length;i+=16){
    const batch=indices.slice(i,i+16)
    const result=await request(p,'plan',batch,'Plan the supplied script. Part '+(i/16+1)+' of '+Math.ceil(indices.length/16)+'. Use the supplied IDs. '+short(results[0]?.reply),signal,charge,results[0]?.bible)
    results.push(result)
    if(!result.shots.length)return {phase:'questions',reply:result.reply}
  }
  if(!results[0]?.shots.length)return {phase:'questions',reply:results[0]?.reply||'What should this reel explain?'}
  const combined={...results[0],shots:results.flatMap(r=>r.shots)}
  return {phase:'plan',reply:combined.reply,plan:makePlan(p,combined,idea)}
}
function operations(p,next){
  const ops=[]
  next.scenes.forEach((s,i)=>{
    if(s===p.scenes[i]||p.scenes[i].locked)return
    if(JSON.stringify(s)!==JSON.stringify(p.scenes[i]))ops.push({key:p.scenes[i].key,set:s})
  })
  if(ops.length){
    const sound=next.scenes.some((s,i)=>((p.scenes[i].locked?p.scenes[i]:s).fx?.cue||'Off')!=='Off')
    const meta={}
    if(sound!==p.sfx&&next.scenes.some((s,i)=>!p.scenes[i].locked&&s.fx?.cue!==p.scenes[i].fx?.cue))meta.sfx=sound
    if(p.direction&&(next.direction?.palette!==p.direction.palette||next.direction?.bible!==p.direction.bible)){
      meta.direction=next.direction
      if(p.memory)meta.memory={...p.memory,palette:next.direction.palette}
    }
    if(Object.keys(meta).length)ops.push({meta})
  }
  return ops
}
const exact=/^(?:(?:scene|shot|सीन)\s*#?\d+\s+|(?:hook|intro|outro|last|all scenes|all|this scene)\s+)?(?:(?:text|title|caption|accent|color|colour|theme|camera|sfx|captions|sound|subtitles)\s+)?(?:#[a-f\d]{6}|red|yellow|blue|white|green|orange|pink|purple|peela|laal|dark red|golden|emerald|paper|graphite|zoom in|zoom out|push in|pull back|pan left|pan right|still|parallax|crash zoom|dolly|rack focus|off|on|impact|whoosh|click|uppercase|all caps|[0-9.]+s|["“].{1,500}["”])(?: theme)?(?: (?:kar|kr|karo|rakh|do|de|dalo)){0,3}[.!]?$/i
export async function respond(p,selected,input,signal,charge){
  const phase=p.studio?.phase
  if(phase==='questions'&&ai()){
    const result=await request(p,p.studio.topic?'clarify':'plan',p.studio.topic?[]:spoken(p).slice(0,20),short((p.studio.topic||p.scenes.map(s=>s.text).join(' ')),6000)+'\n'+input,signal,charge)
    return {reply:result.reply,...(result.shots.length?{phase:'plan',plan:makePlan(p,result,!!p.studio.topic)}:{})}
  }
  const i=shotIndex(p,selected,input)
  if(!p.scenes[i])throw Error('Choose a scene between 1 and '+p.scenes.length+'.')
  const locked=p.studio?.locked||!!p.voiceRef
  if(exact.test(input)||!ai()&&/^(?:scene\s*\d+\s+)?(?:slow reveal|punch in|paper tear|bakre ki mala hata do|zoom in aur text yellow kar do|sfx off)$/i.test(input)){
    const op=localEdit(p,selected,input)
    if(op){
      if(!op.all&&!op.overall&&p.scenes[op.index]?.locked)throw Error('Unlock this scene first.')
      return {index:op.index,ops:operations(p,revise(p,op,locked)),reply:explainChange(op),status:true}
    }
  }
  if(!ai())throw Error('AI is offline. You can still adjust the selected shot in Scenes or Assets.')
  const broad=/\b(?:all scenes|entire|whole|overall|storyboard|full script|puri|poori|saare|sare|sabhi|sab scenes|whole reel|entire reel|reel-wide|project-wide|global)\b/i.test(input)
  const targets=broad?spoken(p).slice(0,20):[i]
  const answer=await request(p,'chat',targets,input,signal,charge)
  if(answer.proposal)return {proposal:answer.proposal,reply:answer.reply}
  let next=p
  const restyle=broad||(!/\b(scene|shot|hook|intro|outro)\b/i.test(input)&&/theme|style|palette|look|aesthetic|visual direction/i.test(input))
  if(answer.bible&&restyle){
    next={...p,direction:{...p.direction,bible:answer.bible,palette:'Custom'},scenes:p.scenes.map(s=>s.locked?s:styleShot(s,answer.bible))}
  }else if(answer.palette&&restyle)next=revise(p,{index:i,fields:{},overall:answer.palette},true)
  const custom=[]
  const global=restyle||/\b(all|sab|every|each)\b/i.test(input)
  if(answer.all||answer.shots.length||answer.bible&&!restyle||answer.palette&&!restyle){
    const changes=new Map(answer.shots.map(o=>[o.id-1,o]))
    if(!restyle&&(answer.bible||answer.palette)&&!changes.has(i))changes.set(i,{})
    next={...next,scenes:next.scenes.map((s,k)=>{
      if(s.locked||(!changes.has(k)&&!(answer.all&&(global||k===i)))||!s.text)return s
      const fields={...answer.all,...changes.get(k)}
      let shot=applyArt(s,fields,k)
      if(answer.palette&&!restyle&&changes.has(k))shot=revise({...next,scenes:[shot]},{index:0,fields:{palette:answer.palette}},true).scenes[0]
      if(answer.bible&&!restyle&&changes.has(k))shot=styleShot(shot,answer.bible)
      if(fields.text&&s.text!==fields.text){
        shot=revise({...next,scenes:[shot]},{index:0,fields:{text:fields.text}},true).scenes[0]
        if(fields.prompt)shot.prompt=fields.prompt
        if(shot.direction?.beat)shot=withBeat(shot,{...shot.direction.beat,...fields.beat})
      }
      if(fields.concept)custom.push(k)
      return shot
    })}
  }
  return {index:i,reply:answer.reply,ops:operations(p,next),custom}
}
export const approval=isApproval
export function motionBatches(p,indices){
  const selected=[...new Set(indices)].filter(i=>{
    const s=p.scenes[i],fx=s?.fx||{}
    return s?.concept&&(!fx.clip||fx.renderedConcept!==s.concept)&&!s.locked&&(p.studio?.agent||s.sec>.6)&&
      (!fx.action||['None','Layers'].includes(fx.action))&&(!fx.chart||fx.chart==='None')
  }).sort((a,b)=>a-b)
  const batches=[]
  for(let i=0;i<selected.length;i+=motionBatchSize)batches.push(selected.slice(i,i+motionBatchSize))
  return batches
}

export function requestMotion(p,indices,brief,signal,charge){
  return request(p,'animate',indices,brief,signal,charge)
}
function motionBrief(p,batch){
  const adjacent=i=>{
    const scene=p.scenes[i]
    return scene?short(scene.concept||scene.text,140):'Timeline boundary'
  }
  const notes=batch.map(i=>({
    id:i+1,exit:p.scenes[i].direction?.beat?.link,
    previous:batch.includes(i-1)?'See prior shot':adjacent(i-1),
    next:batch.includes(i+1)?'See following shot':adjacent(i+1)
  }))
  return 'Build the approved concepts with independently timed motion. Adjacent shot notes (context only): '+JSON.stringify(notes)
}

// The caller decides whether a failed batch can be repaired. Never swallow cancellation.
export async function generateMotion(p,batches,signal,progress,send,verify){
  const next={...p,scenes:p.scenes.slice()}
  let generated=0
  for(const [n,batch] of batches.entries()){
    signal.throwIfAborted()
    progress('Animating scenes '+batch.map(i=>i+1).join(', ')+' (batch '+(n+1)+' of '+batches.length+')')
    let result
    try{
      result=await send(batch,motionBrief(p,batch))
    }catch(error){
      signal.throwIfAborted()
      return {next,generated,failed:batch,pending:batches.slice(n+1).flat(),reason:error.message,repair:error.repair||error.detail}
    }
    signal.throwIfAborted()
    const failed=batch.filter(i=>!result.clips.some(c=>c.id===i+1)),reasons=new Set()
    if(failed.length)reasons.add('Missing or invalid clip. Check HTML, CSS, JS syntax and every layer track.')
    for(const {id,...clip} of result.clips){
      const s=p.scenes[id-1]
      const trigger=s.direction?.beat?.trigger
      const hit=hitTime(s.text,s.sec,trigger)
      clip.hitFraction=hit==null ? .52 : hit/s.sec
      const candidate={...s,fx:{...s.fx,clip,renderedConcept:s.concept}}
      if(verify){
        progress('Checking motion in scene '+id+'…')
        const {error}=await verify(candidate,id-1)
        signal.throwIfAborted()
        if(error){
          failed.push(id-1)
          reasons.add(error)
          continue
        }
      }
      next.scenes[id-1]=candidate
      generated++
    }
    if(failed.length)return {next,generated,failed,repair:[...reasons].join(' '),pending:batches.slice(n+1).flat(),reason:[...reasons].join(' ')+(p.studio?.agent?'':' Kept the previous visuals.')}
  }
  return {next,generated,failed:[],pending:[]}
}

export async function buildMotion(p,indices,signal,charge,progress){
  const batches=motionBatches(p,indices)
  const artwork=new Map()
  const verify=p.studio?.agent?agentVerifier(p):auditArtwork
  const {next,...report}=await generateMotion(p,batches,signal,progress,
    (batch,brief)=>requestMotion(p,batch,brief,signal,charge),
    async(scene,index)=>{
      const result=await verify(p.ratio,scene,signal)
      artwork.set(index,result)
      return result
    })
  progress('Checking timing and layout…')
  const changed=new Set(indices.filter(i=>!p.scenes[i].locked))
  const checked=await checkFrames(next,signal,()=>{},changed,artwork)
  signal.throwIfAborted()
  checked.scenes=checked.scenes.map((s,k)=>p.scenes[k].locked||!indices.includes(k)?p.scenes[k]:s)
  const ops=operations(p,checked)
  ops.push({meta:{direction:checked.direction,studio:{...p.studio,phase:'ready'}}})
  return {ops,...report}
}
export function summary(p){
  const spokenScenes=p.scenes.filter(s=>s.text)
  const visuals=spokenScenes.filter(s=>s.overlay||s.fx?.plate==='Photo'||s.fx?.clip||s.fx?.action&&s.fx.action!=='None'||s.fx?.chart&&s.fx.chart!=='None')
  return {duration:total(p).toFixed(1)+'s',shots:spokenScenes.length,visuals:visuals.length,animated:spokenScenes.filter(s=>s.fx?.clip||s.overlay&&s.fx?.object!=='Still'||s.fx?.action&&s.fx.action!=='None').length,
    warnings:reviewIssues(p).filter(w=>!w.message.startsWith('Type only')).length}
}

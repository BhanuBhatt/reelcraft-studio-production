// Until approval the only source of truth is a list of lines and visual notes.
// No project IDs, clips, media writes or timeline history are created here.
import {schedule,splitScript} from './direction.js'
import {fromSRT} from './project.js'
import {turn} from './director.js'
import {createDraft,makePlan} from './director-plan.js'
import {adviceOnly,readStory,narrative} from './story.js'
import {memoryOf} from './plan-engine.js'

export function greeting(text){
  return text.length<100&&/^(?:h+i+|he+y+|he*l+[ou]+|hi+ya|yo+|namaste|namaskar|hola|hello+|sup|good (?:morning|evening|afternoon)|नमस्ते|हेलो|kaise ho|how are you|bhai|bro)(?:[\s.,!?]+(?:bhai|bro|there|director))?[\s.,!?👋]*$/iu.test(text.trim())
}

export function looksLikeScript(text){
  if(text.length>8000||text.includes('-->')||/^(?:new script|script|narration|voiceover)\s*:/i.test(text))return true
  if(/^(?:edit|change|rewrite|make|add|remove|replace|move|delete|update|keep|please|can you|could you|sirf|scene\s*#?\d+\s+\w+\s+(?:kar|kr))\b/i.test(text))return false
  return /\S[^\n]*\n+\s*\S/.test(text)||
    (text.length>160&&text.split(/[.!?।]\s+/).length>2)
}

export function scriptPlan(text,opts){
  text=text.replace(/^(?:new script|script|narration|voiceover)\s*:\s*/i,'')
  const srt=fromSRT(text)
  if(!srt&&text.includes('-->'))throw Error('Check the subtitle timestamps.')
  const lines=srt?.lines||splitScript(text)
  if(!lines.some(Boolean))throw Error('Add a spoken line first.')
  const timing=schedule(lines,{...opts,times:srt?.times})
  return {lines,times:srt?.times,seconds:timing.times,script:true}
}

// A clearly scoped instruction is sent with just that ID. Keep the rest of
// the plan locally even if the model tries to redesign a different shot.
function target(plan,text){
  if(!plan||/\b(?:all|whole|every|saare|sab|puri|poori|entire)\b/i.test(text))return
  const ids=[...text.matchAll(/(?:\bscene|\bshot|सीन)\s*#?\s*(\d+)/gi)]
  if(ids.length===1&&!/\d\s*(?:,|&|and|aur|to|-)\s*\d/i.test(text))return Number(ids[0][1])
  if(!ids.length&&/^(?:(?:only|sirf|just) )?(?:the )?(?:hook|intro|opening)\b/i.test(text))return plan.lines.findIndex(Boolean)+1
  if(!ids.length&&/^(?:(?:only|sirf|just) )?(?:the )?(?:ending|outro|payoff)\b/i.test(text))return plan.lines.findLastIndex(Boolean)+1
}
export function planningCalls(plan,text){
  if(!plan?.script||adviceOnly(text)||target(plan,text)!=null)return 1
  return Math.ceil(plan.lines.filter(Boolean).length/16)
}
export function swapHook(plan){
  const {answer}=plan
  const alt=answer?.altHook
  if(!alt)return plan
  const main=answer.shots.find(s=>s.id===alt.id)
  if(!main)return plan
  const shots=answer.shots.map(s=>s===main?{...alt,text:plan.lines[s.id-1]}:s)
  return {...plan,answer:{...answer,shots,altHook:main}}
}
function mergeShots(prior,updates){
  const map=new Map(prior?.map(s=>[s.id,s]))
  for(const shot of updates){
    const old=map.get(shot.id)
    const next={...old,...shot}
    if(old?.beat&&shot.beat)next.beat={...old.beat,...shot.beat}
    if(shot.rig==='None')delete next.parts
    if(shot.rig&&!['None','Layers'].includes(shot.rig))delete next.concept
    map.set(shot.id,next)
  }
  return [...map.values()].sort((a,b)=>a.id-b.id)
}

export async function propose(opts,previous,instruction,recent,signal,charge,send=turn){
  signal.throwIfAborted()
  const {style,ratio,length:duration}=opts
  const prior=previous?.answer,lines=previous?.lines||[]
  const read=readStory(lines,instruction)
  const notes=new Map(prior?.shots.map(s=>[s.id,s]))
  const scope=target(previous,instruction)
  if(scope!=null&&!lines[scope-1])throw Error('Choose a spoken scene from the current plan.')
  const shots=lines.map((text,i)=>{
    const shot=notes.get(i+1)
    return {id:i+1,text,sec:previous.seconds[i],concept:shot?.concept?.slice(0,300),
      beat:shot?.beat||read.beats[i],motion:shot?.motion,look:shot?.look,rig:shot?.rig,parts:shot?.parts}
  }).filter(s=>s.text&&(scope==null||s.id===scope))
  const common={style,ratio,duration,recent,instruction,story:prior?.story||read.story,bible:prior?.bible}
  if(previous&&adviceOnly(instruction)){
    const context=shots.length<=12?shots:[...shots.slice(0,6),...shots.slice(-6)]
    const result=await send({...common,mode:'chat',discuss:true,shots:context,
      narrative:narrative(lines,read,shots[0].id-1,shots.at(-1).id-1)},signal,charge)
    return {reply:result.reply}
  }
  if(!previous?.script&&scope==null){
    if(instruction.length>8000)throw Error('Paste long narration as a script.')
    const answer=await send({...common,mode:recent.length||shots.length?'clarify':'idea',shots},signal,charge)
    if(!answer.shots.length)return {reply:answer.reply}
    if(prior?.bible&&!answer.bible)answer.bible=prior.bible
    if(prior?.story&&!answer.story)answer.story=prior.story
    const revised=answer.shots.map(s=>s.text)
    return {reply:answer.reply,plan:{lines:revised,answer,seconds:schedule(revised,opts).times}}
  }
  // Preserve narration and subtitle gaps. Neighboring shots are read-only.
  if(shots.some(s=>s.text.length>1400))throw Error('Split long lines before requesting AI direction.')
  const batches=[]
  for(let offset=0;offset<shots.length;offset+=16){
    signal.throwIfAborted()
    const batch=shots.slice(offset,offset+16)
    const first=batch[0].id-1,last=batch.at(-1).id-1
    const exit=batches.at(-1)?.shots.find(s=>s.id===first)||notes.get(first)
    const result=await send({...common,mode:'plan',shots:batch,bible:batches[0]?.bible||common.bible,
      story:batches[0]?.story||common.story,narrative:narrative(lines,read,first,last,exit?.beat?.link||exit?.concept),
      instruction:('Preserve narration and supplied IDs. '+instruction).slice(0,8000)},signal,charge)
    signal.throwIfAborted()
    if(!result.shots.length)return {reply:result.reply}
    batches.push(result)
  }
  const answer={...batches[0],shots:mergeShots(prior?.shots,batches.flatMap(r=>r.shots))}
  answer.bible??=prior?.bible
  if(scope!=null&&prior?.story)answer.story=prior.story
  else answer.story??=prior?.story
  if(scope!=null&&scope!==read.start+1)answer.altHook=prior?.altHook
  return {reply:answer.reply,plan:{...previous,answer}}
}

export async function approvedProject(opts,plan,messages,usage){
  if(!plan?.lines.some(s=>s.trim()))throw Error('Add a script or ask for a scene plan first.')
  const name=opts.voice?.name||plan.lines.find(Boolean).slice(0,70)
  const p=await createDraft({...opts,name,lines:plan.lines,times:plan.times})
  if(plan.answer)Object.assign(p,makePlan(p,plan.answer,false))
  p.memory=memoryOf(p,'')
  p.messages=messages.slice(-24).map(({user,text})=>({user,text:text.slice(0,1200)}))
  if(usage)p.usage=structuredClone(usage)
  p.studio.phase='ready'
  return p
}

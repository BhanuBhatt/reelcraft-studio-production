// Until approval the only source of truth is a list of lines and visual notes.
// No project IDs, clips, media writes or timeline history are created here.
import {schedule,splitScript} from './direction.js'
import {fromSRT} from './project.js'
import {turn} from './director.js'
import {createDraft,makePlan} from './director-plan.js'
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

export async function propose(opts,previous,instruction,recent,signal,charge,send=turn){
  const {style,ratio,length:duration}=opts
  const common={style,ratio,duration,recent,instruction}
  if(!previous?.script){
    if(instruction.length>8000)throw Error('Paste long narration as a script.')
    const shots=previous?.lines.map((text,i)=>({id:i+1,text,sec:previous.seconds[i],
      concept:previous.answer?.shots[i]?.concept?.slice(0,300)}))||[]
    const answer=await send({...common,mode:recent.length||shots.length?'clarify':'idea',shots,
      bible:previous?.answer?.bible},signal,charge)
    if(!answer.shots.length)return {reply:answer.reply}
    if(previous?.answer?.bible&&!answer.bible)answer.bible=previous.answer.bible
    const lines=answer.shots.map(s=>s.text)
    return {reply:answer.reply,plan:{lines,answer,seconds:schedule(lines,opts).times}}
  }
  // Preserve the original narration, including gaps in timestamped subtitles.
  const notes=new Map(previous.answer?.shots.map(s=>[s.id,s.concept]))
  const shots=previous.lines.map((text,i)=>({text,id:i+1,sec:previous.seconds[i],
    concept:notes.get(i+1)?.slice(0,300)})).filter(s=>s.text)
  if(shots.some(s=>s.text.length>1400))throw Error('Split long lines before requesting AI direction.')
  const batches=[]
  for(let offset=0;offset<shots.length;offset+=16){
    signal.throwIfAborted()
    const batch=shots.slice(offset,offset+16)
    const result=await send({...common,mode:'plan',shots:batch,bible:batches[0]?.bible||previous.answer?.bible,
      instruction:('Direct the supplied lines, keeping their IDs. '+instruction).slice(0,8000)},signal,charge)
    if(!result.shots.length)return {reply:result.reply}
    batches.push(result)
  }
  const answer={...batches[0],shots:batches.flatMap(r=>r.shots)}
  if(previous.answer?.bible&&!answer.bible)answer.bible=previous.answer.bible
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

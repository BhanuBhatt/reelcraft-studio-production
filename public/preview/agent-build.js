// The browser owns the run. The model proposes data and code, never approval,
// request limits, asset identifiers, or the next action to execute.
import {motionBatchSize} from './creative.js'
import {motionBatches,generateMotion,requestMotion} from './director-plan.js'
import {auditArtwork,agentVerifier} from './art-check.js'
import {checkFrames} from './frame-check.js'
import {approvedProject,propose,planningCalls} from './planning.js'
import {promptFor} from './project.js'
import {withBeat} from './story.js'

export function buildCommand(text){
  const words=text.trim().toLowerCase().replace(/[,!.।]+/gu,' ').replace(/\s+/g,' ').trim()
  return /^(?:(?:ha+n?|ok(?:ay)?|yes|abb?|bhai|chalo?|theek hai|iss?i pe|हाँ|अब) )*(?:(?:(?:video|reel|animation|वीडियो|रील) )?(?:bana|bna) ?(?:de|do|dijiye)|(?:वीडियो |रील )?बना (?:दो|दे)|(?:build|generate|create|animate)(?: (?:the |my |this )?(?:video|reel|it|this))?|approve & build reel)(?: bhai| please)?$/iu.test(words)
}

const direct='Plan original motion for every supplied beat. Keep narration. Photos and cutouts come after playback.'
const all=p=>p.scenes.map((_,i)=>i)
const pending=p=>motionBatches(p,all(p))
export function estimateBuild(plan,checkpoint){
  if(!plan)return null
  const planning=plan.answer||checkpoint?0:planningCalls(plan,direct)
  const motion=checkpoint?pending(checkpoint).length:Math.ceil(plan.lines.filter(Boolean).length/motionBatchSize)
  return {planning,motion,total:planning+motion}
}

// Build a fresh stage from the approved text, timing and art notes. Only
// explicit photo requests get a slot. No preset, sample photo or rig survives.
export function prepareStage(p,plan){
  const notes=new Map(plan.answer?.shots.map(s=>[s.id,s]))
  p.studio={...p.studio,agent:true,theme:''}
  p.scenes=p.scenes.map((s,i)=>{
    const hint=notes.get(i+1)||{}
    const parts=(hint.parts||[]).map(({name,prompt})=>({name,prompt}))
    if(hint.look==='Cutout'&&!parts.length)parts.push({name:'Subject',prompt:(hint.prompt||s.text).slice(0,600)})
    const background=!!s.text&&(hint.background??(hint.look==='Photo'))
    const fx={...s.fx,plate:'Ink',chart:'None',action:parts.length?'Layers':'None',
      rule:false,autoAction:false,autoCounter:false,layout:'Caption',background}
    for(const k of ['parts','clip','renderedConcept','detail','contrast'])delete fx[k]
    if(parts.length)fx.parts=parts
    const scene={...s,fx,overlay:null,asset:null,assetName:null,art:'',variant:0,
      direction:{...s.direction,matched:false,look:parts.length?'Cutout':background?'Photo':s.text?'Motion':'Pause'},
      prompt:hint.prompt||'Cinematic photograph with physical depth and realistic lighting for “'+s.text.slice(0,300)+'”',
      concept:s.text?hint.concept||[hint.reason,hint.beat?.frame,hint.prompt,s.text].filter(Boolean).join(' · ').slice(0,300):''}
    delete scene.part0
    delete scene.part1
    return withBeat(scene,scene.direction.beat)
  })
  return p
}

// Recompute from stable scene keys on every edit, including undo and reorder.
// Never put file bytes, uploads, or generated code into the conversation.
export function imageTasks(p){
  if(!p.studio?.agent)return []
  return p.scenes.flatMap((scene,index)=>{
    const layers=scene.fx?.parts||[]
    const slots=layers.map((part,i)=>({slot:'part'+i,name:part.name}))
    if(scene.fx?.background)slots.unshift({slot:'asset',name:'Background'})
    return slots.map(({slot,name})=>({slot,name,index,id:scene.key+':'+slot,
      done:!!scene[slot],locked:!!scene.locked,prompt:promptFor(p,scene,slot)}))
  })
}

function readyMessage(p,failed,reason){
  const done=p.scenes.filter(s=>s.text&&s.fx.clip).length
  const total=p.scenes.filter(s=>s.text).length
  const text=failed.length
    ? done+' of '+total+' shots animated. Unfinished scenes: '+failed.map(i=>i+1).join(', ')+'. '+reason
    : 'Preview ready. '+done+' animated shot'+(done===1?'':'s')+'.'
  return {status:true,imageBrief:true,text,...(failed.length?{action:'retryMotion',label:'Retry unfinished shots',
    value:failed.map(i=>p.scenes[i].key).join(',')}:{})}
}

export async function runAgent({opts,plan,checkpoint,messages,signal,charge,progress,savePlan,saveProgress,
  remaining,repair=false,planTurn,send=requestMotion,verify=auditArtwork,layout=checkFrames}){
  signal.throwIfAborted()
  const estimate=estimateBuild(plan,checkpoint)
  if(!estimate)throw Error('Share an idea or script first.')
  if(Number.isFinite(remaining)&&remaining<estimate.total)
    throw Error('This build needs '+estimate.total+' AI requests. You have '+remaining+' left. You can open a manual draft or resume later.')
  let canRepair=repair&&(!Number.isFinite(remaining)||remaining>estimate.total)
  let p=checkpoint
  if(!p){
    progress(0,plan.answer?'Reading the approved direction…':'Planning shots and visual continuity…')
    if(!plan.answer){
      const recent=messages.slice(0,-1).slice(-4).map(m=>(m.user?'Creator ':'Director ')+m.text.slice(0,330))
      const result=await propose(opts,plan,direct,recent,signal,charge,planTurn)
      signal.throwIfAborted()
      if(!result.plan)return {question:result.reply}
      plan=result.plan
      savePlan(plan)
    }
    progress(1,'Preparing timed scenes and image slots…')
    p=prepareStage(await approvedProject(opts,plan,messages),plan)
    signal.throwIfAborted()
    saveProgress(p)
  }
  const batches=pending(p),artwork=new Map()
  let reason=''
  const diagnostics={...p.studio.diagnostics}
  const inspect=agentVerifier(p,verify)
  for(const [n,batch] of batches.entries()){
    let group=batch,feedback=''
    while(group.length){
      signal.throwIfAborted()
      const mark=t=>progress(2,t,n,batches.length)
      const result=await generateMotion(p,[group],signal,t=>{
        if(t.startsWith('Checking'))mark(t)
      },(ids,brief)=>{
        mark((feedback?'Repairing':'Animating')+' scene'+(ids.length>1?'s ':' ')+ids.map(i=>i+1).join(', ')+'…')
        return send(p,ids,brief+feedback,signal,charge)
      },async(scene,i)=>{
        const audit=await inspect(p.ratio,scene,signal)
        diagnostics[i]=audit
        return audit
      })
      signal.throwIfAborted()
      p={...result.next,studio:{...result.next.studio,diagnostics:{...diagnostics}}}
      saveProgress(p)
      if(!result.failed.length)break
      reason=result.reason||'Check the unfinished shots.'
      // One explicitly budgeted correction per run. No retries on transport,
      // quota, sign-in, cancellation or unknown errors.
      if(!result.repair||!canRepair||result.failed.some(i=>diagnostics[i]?.unavailable))break
      canRepair=false
      group=result.failed
      feedback=' Repair only these IDs. Previous validation: '+String(result.repair).slice(0,320)+'. Regenerate concise self-contained artwork with working selectors, complete tracks and visible motion.'
    }
    if(group.some(i=>!p.scenes[i].fx.clip))break
  }
  signal.throwIfAborted()
  progress(3,'Checking layout, timing and captions…')
  for(const [key,value] of Object.entries(diagnostics))artwork.set(+key,value)
  p=await layout(p,signal,()=>{},null,artwork)
  signal.throwIfAborted()
  p.studio={...p.studio,phase:'ready'}
  delete p.studio.diagnostics
  const failed=pending(p).flat()
  p.messages=[...messages.slice(-24).map(({user,text})=>({user,text:text.slice(0,1200)})),readyMessage(p,failed,reason)]
  return {project:p,failed}
}

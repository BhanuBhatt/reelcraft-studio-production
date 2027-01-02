// Local hints are provisional. The model and the creator can override them.
// They also work for signed-out drafts and cost no generation requests.
import {captionPages} from './motion.js'

const reversal=/\b(?:but|instead|until|actually|lekin|magar|par|asli|phir bhi|jabki|sach toh|plot twist)\b|लेकिन|मगर|असली|जबकि|फिर भी/iu
const ironic=/\b(?:wa+h|kya hi|haan haan|kya baat hai|sa?la+mi|bilkul sahi|yeah right|so much for|how convenient|sarcas\w*|satir\w*|tanz)\b|वाह|सलामी|व्यंग्य|कटाक्ष/iu
const quiet=/\b(?:grief|loss|akela|dard|khamoshi|udaas|guilt|dukh|regret|lonely)\b|दर्द|दुख|उदास|खामोश/iu
const tense=/\b(?:danger|risk|fear|darr|scam|fraud|anxiety|anxious|khatra|suspense)\b|डर|खतरा|धोखा/iu
const soft=/\b(?:hope|umeed|khushi|relief|finally|sukoon)\b|उम्मीद|खुशी|सुकून/iu
const noComedy=/\b(?:no|without|avoid|not) (?:sarcas\w*|humou?r|comedy|satire)|\b(?:sarcas\w*|comedy|mazaak) (?:mat|mt|nahi|nhi)|\b(?:serious|sincere)\b|गंभीर/iu
const short=(s,n=160)=>s?.trim().slice(0,n)
export function readStory(lines,request=''){
  const text=lines.join(' ')
  const start=lines.findIndex(Boolean),end=lines.findLastIndex(Boolean)
  const pivot=lines.findIndex((v,i)=>i>start&&reversal.test(v))
  const solemn=noComedy.test(request)||quiet.test(text)
  const satire=!solemn&&(ironic.test(text)||ironic.test(request))
  const tone=solemn?'Reflective':satire?'Possible dry irony':tense.test(text)?'Tension':soft.test(text)?'Warm':''
  const beats=lines.map((v,i)=>{
    if(!v)return {}
    const role=i===start?'Hook':i===end?'Payoff':i===pivot?'Turn':/[?？]$/.test(v)?'Question':'Setup'
    const emotion=solemn?'Restraint':satire&&(ironic.test(v)||i===pivot)?'Deadpan':
      soft.test(v)?'Relief':tense.test(v)?'Unease':role==='Question'?'Curiosity':''
    return {role,...(emotion?{emotion}:{})}
  })
  return {start,end,pivot,beats,story:tone?{tone}:undefined}
}

// Supply global stakes across batches without resending every scene or upload.
export function narrative(lines,read,first,last,exit=''){
  const {start,end,pivot}=read
  return {opening:short(lines[start]),turn:short(lines[pivot]),ending:short(lines[end]),
    before:short(exit||lines[first-1],240),after:short(lines[last+1]),
    position:'Shots '+(first+1)+'–'+(last+1)+' of '+lines.length}
}

const tokens=text=>text.toLowerCase().split(/\s+/u).map(w=>w.replace(/[^\p{L}\p{N}\p{M}]/gu,''))
// Estimate the spoken accent inside its actual caption page. This isn't forced
// audio alignment. Keep time on either side for anticipation and a final hold.
export function landing(text,trigger){
  if(!trigger||!text)return
  const words=tokens(text),match=tokens(trigger.trim())
  if(!match.length||match.length>3||match.some(v=>!v))return
  const at=words.findIndex((_,i)=>match.every((word,j)=>words[i+j]===word))
  return at<0?undefined:at
}
export function hitTime(text,seconds,trigger){
  const at=landing(text,trigger)
  if(at==null)return
  let offset=0
  for(const page of captionPages(text,seconds)){
    const length=tokens(page.text).length
    if(at<offset+length){
      const t=page.start+(page.end-page.start)*(at-offset+.38)/length
      return +((Math.min(.82,Math.max(.15,t)))*seconds).toFixed(3)
    }
    offset+=length
  }
}

// Avoid timing effects to invented words, including text left over after edits.
export function withBeat(scene,beat){
  if(!scene.text||!beat)return scene
  const {trigger,...rest}=beat
  const hit=hitTime(scene.text,scene.sec,trigger)
  const fx={...scene.fx}
  if(hit!=null){
    rest.trigger=trigger
    if(['None','Layers',undefined].includes(fx.action)&&['Impact','Click','Shutter'].includes(fx.cue))
      fx.cueAt=Math.round(hit/scene.sec*100)
  }
  if(scene.sec<.72)Object.assign(fx,{type:'Static',cut:'Cut',cue:'Off'})
  return {...scene,fx,direction:{...scene.direction,beat:rest}}
}

export function naturalPacing(scene,beat){
  if(!scene.text||scene.sec<.72||!beat?.emotion)return scene
  const fx={...scene.fx}
  if(beat.emotion==='Deadpan'||beat.emotion==='Restraint'){
    const dry=beat.emotion==='Deadpan'
    Object.assign(fx,{power:dry?36:26,speed:dry?105:78,type:dry?'Static':'Line mask',cut:'Cut',cue:'Off'})
    return {...scene,fx,motion:dry?'Still':'Push in'}
  }
  if(beat.emotion==='Unease')return {...scene,fx:{...fx,power:48,speed:86},motion:'Dolly'}
  if(beat.emotion==='Relief')return {...scene,fx:{...fx,power:42,cut:'Cut',cue:'Off'},motion:'Pull back'}
  return scene
}

// A review or comparison must not mutate the plan even if a provider emits edits.
export function adviceOnly(input){
  const q=input.trim().replace(/^(?:scene|shot|सीन)\s*#?\d+[\s,:-]*/iu,'')
  return /^(?:why\b|what if\b|what do you think\b|would it\b|should (we|i)\b|how (is|does|would)\b|explain\b|feedback\b|review\b|kyu+n?\b|kaisa\b|kaisi\b)|\b(?:just discuss|only suggest|no edits?|don’t change|don't change|change mat|edit mat|bas bata|bss bta|kaisa (?:hai|h|rahega|lagega)|kyu lagaya)\b|कैसा है|क्यों/iu.test(q)
}

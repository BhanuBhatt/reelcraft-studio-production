import test from 'node:test'
import assert from 'node:assert/strict'
import {readStory,hitTime,withBeat,adviceOnly} from '../public/preview/story.js'
import {cleanTurn,cleanResult,rulesFor} from '../public/preview/creative.js'
import {planningCalls,propose,scriptPlan,swapHook,approvedProject} from '../public/preview/planning.js'
import {generateMotion,motionBatches} from '../public/preview/director-plan.js'
import {dominoArt} from '../public/preview/local-art.js'
import {createCreativeAPI} from '../server/director-api.mjs'

const opts={style:'Documentary',ratio:'9:16',brand:{name:'',font:'DM Sans',color:'#ff4400'}}
const bible={direction:'desk',light:'window',lens:'50mm',material:'brass',grade:'warm',rhythm:'pause',
  continuity:'coin',ground:'#121316',ink:'#ffffff',accent:'#ffcc77',font:'DM Sans'}
const story={tone:'Deadpan',audience:'Students',subtext:'The money has already gone.',arc:'Relief to disbelief',motif:'A coin'}
const lines=['Waah, salary aa gayi!','Par rent bhi toh hai.','Ab party kaun dega?']
const draft=()=>scriptPlan(lines.join('\n'),opts)
const beat={trigger:'salary',emotion:'Hope',frame:'Macro',link:'Cut on a circular shadow'}
const concept='Coin lands on the desk'
const alternate='Tilt down to follow the coin'
const raw=()=>({reply:'What about this opening?',story,bible,shots:[
  {id:1,concept,beat,cue:'Click'},{id:2,concept:'The bill slides in.'},{id:3,concept:'Hold on silence.'}
],altHook:{id:1,text:'Unrequested copy',concept:alternate,beat:{...beat,frame:'Wide'}}})
const noop=()=>{}
const signal=()=>new AbortController().signal
const ask=(plan,text,send)=>propose(opts,plan,text,[],signal(),noop,send)
const direct=()=>ask(draft(),'Plan visuals',payload=>cleanResult(raw(),cleanTurn(payload)))

test('Hinglish irony is a hint, respects serious direction and keeps silent gaps',()=>{
  const read=readStory(['',...lines,''])
  assert.equal(read.pivot,2)
  assert.deepEqual(read.beats.map(b=>b.role),[undefined,'Hook','Turn','Payoff',undefined])
  assert.equal(read.beats[2].emotion,'Deadpan')
  assert.equal(readStory(lines,'Sarcasm mat daalna').beats[1].emotion,'Restraint')
  assert.equal(readStory(['उसका दर्द','लेकिन फिर उम्मीद जगी']).pivot,1)
  assert.equal(readStory(['Just a sunny day']).story,undefined)
})

test('gateway preserves creative notes, filters unknown fields and keeps alternate text inert',async()=>{
  let calls=0
  const gateway=createCreativeAPI({AZURE_CHAT_URL:'https://example.invalid',AZURE_OPENAI_API_KEY:'stub'},async(_,opts)=>{
    const [system,user]=JSON.parse(opts.body).messages
    const input=JSON.parse(user.content)
    assert.match(system.content,/irony/)
    assert.equal(input.narrative.ending,lines.at(-1))
    const answer=structuredClone(raw())
    answer.story.arbitrary={unsafe:true}
    answer.shots[0].beat.frame='A'.repeat(300)
    calls++
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(answer)}}]})}
  })
  const {plan}=await ask(draft(),'Plan visuals',async payload=>{
    const input=cleanTurn(payload)
    const {answer}=await gateway.run({action:'direct',input})
    return cleanResult(answer,input)
  })
  assert.deepEqual(plan.answer.story,story)
  assert.equal(plan.answer.shots[0].beat.frame.length,120)
  assert.equal(plan.answer.altHook.text,undefined)
  const revised=swapHook(plan)
  assert.equal(swapHook(revised).answer.shots[0].concept,concept)
  const p=await approvedProject(opts,revised,[])
  assert.deepEqual(p.scenes.map(s=>s.text),lines)
  assert.deepEqual(p.scenes.map(s=>s.sec),plan.seconds)
  assert.equal(p.scenes[0].concept,alternate)
  assert.equal(p.scenes[0].direction.beat.frame,'Wide')
  assert.deepEqual(p.direction.story,story)
  assert.equal(calls,1)
})

test('optional bad alternate never breaks a valid primary or targets another shot',()=>{
  const input=cleanTurn({...opts,mode:'idea',shots:[]})
  for(const altHook of [{id:2,concept:'Other'},{id:1,concept:'Other',motion:'invalid'}]){
    const answer=cleanResult({...raw(),altHook,shots:[{id:1,text:'Opening',concept}]},input)
    assert.equal(answer.altHook,undefined)
    assert.equal(answer.shots[0].concept,concept)
  }
})

test('a scoped revision preserves unrequested shots, story, hook options, pacing and words',async()=>{
  const {plan}=await direct()
  const {plan:updated}=await ask(plan,'Sirf scene 2 ka visual badal',payload=>{
    const input=cleanTurn(payload)
    assert.deepEqual(input.shots.map(s=>s.id),[2])
    assert.equal(input.narrative.before,beat.link)
    assert.equal(input.narrative.after,lines[2])
    return cleanResult({reply:'Done',shots:[{id:2,text:'Changed',concept:'A single receipt.'}]},input)
  })
  assert.equal(updated.answer.shots[0],plan.answer.shots[0])
  assert.equal(updated.answer.shots[1].concept,'A single receipt.')
  assert.equal(updated.answer.shots[2],plan.answer.shots[2])
  assert.deepEqual(updated.answer.story,story)
  assert.deepEqual(updated.answer.altHook,plan.answer.altHook)
  assert.deepEqual(updated.lines,lines)
  assert.deepEqual(updated.seconds,plan.seconds)
  await assert.rejects(ask(plan,'scene 8 slow karo',assert.fail),/spoken scene/)
})

test('questions cannot silently edit a plan, even with unsolicited provider patches',async()=>{
  assert.equal(adviceOnly('Scene 3 kaisa lagega?'),true)
  assert.equal(adviceOnly('Make the ending quieter'),false)
  const {plan}=await direct()
  const result=await ask(plan,'What if we held the last shot?',payload=>{
    const input=cleanTurn(payload)
    assert.ok(input.discuss)
    assert.match(rulesFor(input),/Do not edit/)
    const answer=cleanResult({...raw(),all:{motion:'Still'}},input)
    assert.deepEqual(answer,{reply:raw().reply,shots:[]})
    return answer
  })
  assert.equal(result.plan,undefined)
})

test('long scripts share stakes and exit pose across batches, with no extra passes',async()=>{
  const script=[...lines,...Array.from({length:14},(_,i)=>'Line '+(i+4))]
  const plan=scriptPlan(script.join('\n'),opts)
  assert.equal(planningCalls(plan,'Plan'),2)
  assert.equal(planningCalls(plan,'Review the ending'),1)
  assert.equal(planningCalls(plan,'Sirf scene 16 ka zoom hatao'),1)
  const calls=[]
  await ask(plan,'Plan',payload=>{
    const input=cleanTurn(payload)
    calls.push(input)
    return cleanResult({reply:'OK',bible,story,shots:input.shots.map(s=>({id:s.id,beat}))},input)
  })
  assert.equal(calls.length,2)
  assert.equal(calls[0].narrative.ending,script.at(-1))
  assert.equal(calls[1].narrative.turn,lines[1])
  assert.equal(calls[1].narrative.before,beat.link)
  assert.deepEqual(calls[1].story,story)
})

test('spoken triggers follow caption timing, preserve rig contacts and scale with retiming',()=>{
  const t=hitTime(lines[1],3,'rent')
  assert.ok(t>0&&t<1.5)
  assert.equal(hitTime(lines[1],6,'RENT!'),2*t)
  assert.equal(hitTime(lines[1],3,'invented'),undefined)
  assert.ok(hitTime('पैसा आते ही गायब हो गया।',3,'गायब')>1)
  const scene={text:lines[1],sec:3,fx:{cue:'Impact',action:'Drop',cueAt:46}}
  assert.equal(withBeat(scene,{trigger:'rent'}).fx.cueAt,46)
  assert.equal(withBeat(scene,{trigger:'fake'}).direction.beat.trigger,undefined)
  assert.equal(withBeat({...scene,sec:.5},{trigger:'rent'}).fx.cue,'Off')
})

test('runtime rejection preserves old artwork and successful siblings, stops before billing the next batch',async()=>{
  const p={scenes:Array.from({length:5},(_,i)=>({text:lines[0],sec:2,concept:'New '+i,direction:{beat},fx:{clip:{html:'Old'}}}))}
  const all=[0,1,2,3,4]
  let calls=0
  const result=await generateMotion(p,motionBatches(p,all),signal(),noop,async batch=>{
    calls++
    return {clips:batch.map(i=>({id:i+1,html:'Clip '+i}))}
  },async(s,i)=>i===1?{error:'Broken'}:{})
  assert.equal(calls,1)
  assert.equal(result.next.scenes[1],p.scenes[1])
  assert.equal(result.next.scenes[0].fx.clip.hitFraction,hitTime(lines[0],2,'salary')/2)
  assert.equal(result.generated,2)
  assert.deepEqual(result.failed,[1])
  assert.deepEqual(result.pending,[3,4])
  assert.deepEqual(motionBatches(result.next,all),[[1,3,4]])
})

test('domino pivots advance at contact and are stable on reverse seeks',()=>{
  const clip=dominoArt()
  const slabs=Array.from({length:7},()=>({setAttribute(k,v){this[k]=v}}))
  const shadows=slabs.map(()=>({setAttribute(){}}))
  const root={querySelectorAll:q=>q==='.slab'?slabs:shadows}
  let seek
  const tl={to(clock,options){seek=t=>{clock.t=t;options.onUpdate();return slabs.map(s=>Number(s.transform.slice(7,-1)))}}}
  // Only the checked-in local animation is executed in this unit test.
  Function('root','tl','D',clip.js)(root,tl,3)
  const early=seek(.15)
  assert.ok(early[0]>0&&early[1]===0)
  const mid=seek(.47)
  const end=seek(1)
  assert.ok(end[0]>60&&end[0]<end[5]&&end[6]===90)
  assert.deepEqual(seek(.47),mid)
})

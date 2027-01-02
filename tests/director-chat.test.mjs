import test from 'node:test'
import assert from 'node:assert/strict'
import {greeting,looksLikeScript,scriptPlan,propose,approvedProject} from '../public/preview/planning.js'
import {chatTitle,serializeChatDraft} from '../public/preview/director-chat.js'
import {cleanResult,cleanTurn} from '../public/preview/creative.js'

const opts={style:'Auto style',ratio:'9:16',brand:{name:'',font:'DM Sans',color:'#ff4400'}}
const bible={direction:'noir',light:'morning',lens:'35mm',material:'paper',grade:'deep',rhythm:'fast',
  continuity:'one tile',ground:'#111111',ink:'#eeeeee',accent:'#ff5500',font:'DM Sans'}
const chat=cleanTurn({...opts,mode:'chat',shots:[{id:1,text:'Original',sec:4}]})
const signal=()=>new AbortController().signal
const ask=(plan,send)=>propose(opts,plan,'Domino effect',[],signal(),()=>{},send)

test('a greeting or clarification needs no project and cannot build an empty timeline',async()=>{
  for(const word of ['hloo','Hey bhai!','hello 👋','नमस्ते'])assert.ok(greeting(word))
  assert.equal(greeting('Hello world. Here is my story.'),false)
  const result=await ask(null,async()=>({reply:'What is the subject?',shots:[]}))
  assert.equal(result.plan,undefined)
  await assert.rejects(approvedProject(opts,result.plan,[]),/Add a script/)
})

test('pasted narration and targeted edit instructions take distinct paths',()=>{
  assert.ok(looksLikeScript('One domino falls.\nA hundred follow.'))
  assert.ok(looksLikeScript('Script: A single line.'))
  assert.equal(looksLikeScript('Edit scene 1\nmake it warmer.'),false)
  assert.equal(looksLikeScript('zoom in aur text yellow kar do'),false)
})

test('multiple new shot IDs become an inert proposal through both validation passes',()=>{
  const raw={reply:'New idea',shots:[{id:1,text:'First',color:'#ef4321'},{id:2,text:'Second'}],all:{motion:'Still'}}
  const proposal=cleanResult(raw,chat)
  assert.deepEqual(proposal,{reply:'New idea',shots:[],proposal:['First','Second']})
  assert.deepEqual(cleanResult(proposal,chat),proposal)
  assert.equal(chat.shots[0].text,'Original')
})

test('out-of-scope IDs never apply partial changes and motion validation stays strict',()=>{
  for(const shots of [[{id:3,text:'Unknown'}],[{id:1,text:'Changed'},{id:2,motion:'Still'}]]){
    const result=cleanResult({reply:'Done',shots,all:{motion:'Still'}},chat)
    assert.deepEqual(result.shots,[])
    assert.equal(result.all,undefined)
    assert.equal(result.proposal,undefined)
  }
  assert.throws(()=>cleanResult({clips:[{id:3}]},{...chat,mode:'animate'}),{detail:'shot.id'})
  const edit={reply:'Updated',shots:[{id:1,text:'Revised'}]}
  assert.deepEqual(cleanResult(edit,chat),edit)
})

test('idea revisions carry prior notes and compile the latest plan only on approval',async()=>{
  const modes=[]
  const send=async payload=>{
    const input=cleanTurn(payload)
    modes.push(input.mode)
    const revision=input.mode==='clarify'
    if(revision){
      assert.deepEqual(input.bible,bible)
      assert.equal(input.shots[0].concept,'Tilt the first tile')
    }
    return cleanResult({reply:'Ready',bible,shots:[
      {id:1,text:'One domino falls.',concept:'Tilt the first tile'},
      {id:2,text:revision?'Who started it?':'Another falls.'}
    ]},input)
  }
  const first=await ask(null,send)
  const next=await ask(first.plan,send)
  assert.deepEqual(modes,['idea','clarify'])
  assert.equal(first.plan.lines[1],'Another falls.')
  assert.equal(next.plan.scenes,undefined)
  const project=await approvedProject(opts,next.plan,[{user:true,text:'New ending'}],{requests:2})
  assert.deepEqual(project.scenes.map(s=>s.text),next.plan.lines)
  assert.equal(project.scenes[0].concept,'Tilt the first tile')
  assert.deepEqual(project.direction.bible,bible)
  assert.equal(project.usage.requests,2)
})

test('subtitle pauses keep their IDs and exact timing through AI review and build',async()=>{
  const plan=scriptPlan('1\n00:00:00,000 --> 00:00:01,500\nHello\n\n2\n00:00:02,250 --> 00:00:04,000\nWorld',opts)
  const result=await ask(plan,async payload=>{
    const input=cleanTurn(payload)
    assert.deepEqual(input.shots.map(s=>s.id),[1,3])
    return cleanResult({reply:'Reviewed',bible,shots:[{id:3,text:'Do not replace',concept:'Slow reveal'}]},input)
  })
  const project=await approvedProject(opts,result.plan,[])
  assert.deepEqual(project.scenes.map(s=>s.text),['Hello','','World'])
  assert.deepEqual(project.scenes.map(s=>s.sec),[1.5,.75,1.75])
  assert.equal(project.scenes[2].concept,'Slow reveal')
  assert.throws(()=>scriptPlan('bad --> timestamps',opts),/timestamps/)
})

test('long scripts use ordered batches with consistent art direction and support cancellation',async()=>{
  const plan=scriptPlan(Array.from({length:17},(_,i)=>'Line '+i).join('\n'),opts)
  const batches=[]
  const result=await ask(plan,async payload=>{
    const input=cleanTurn(payload)
    batches.push(input.shots.length)
    if(batches.length===2)assert.deepEqual(input.bible,bible)
    return cleanResult({reply:'OK',bible,shots:input.shots.map(({id})=>({id,concept:'Beat '+id}))},input)
  })
  assert.deepEqual(batches,[16,1])
  assert.equal(result.plan.answer.shots.at(-1).id,17)
  await assert.rejects(propose(opts,plan,'Plan',[],AbortSignal.abort(),()=>{},assert.fail),{name:'AbortError'})
})

test('director chat drafts persist without fake clips or non-serializable voice files',()=>{
  const greetingOnly=[{user:true,text:'hello'},{user:false,text:'Hey! What is your reel about?'}]
  assert.equal(chatTitle(greetingOnly),'hello')
  const withTopic=[...greetingOnly,{user:true,text:'Schopenhauer domino effect reel\nwith strong twist'}]
  assert.equal(chatTitle(withTopic),'Schopenhauer domino effect reel with strong twist')
  const draft=serializeChatDraft({
    id:'chat-1',
    opts:{...opts,voice:{name:'vo.mp3',file:{}}},
    back:'#create',
    messages:withTopic,
    plan:null,
    usage:{requests:1},
    buffer:'unsent note'
  },1234)
  assert.equal(draft.kind,'chat')
  assert.equal(draft.scenes,undefined)
  assert.equal(draft.opts.voice,undefined)
  assert.equal(draft.name,'Schopenhauer domino effect reel with strong twist')
  assert.equal(draft.messages.length,3)
  assert.equal(draft.buffer,'unsent note')
  assert.equal(serializeChatDraft({id:'chat-2',messages:[]}),null)
})

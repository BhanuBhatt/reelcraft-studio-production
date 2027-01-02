import {readStory,hitTime} from './story.js'
import {swapHook,planningCalls,greeting,looksLikeScript,scriptPlan,propose,approvedProject} from './planning.js'
import {discover,features} from './director.js'
import {getCloudUser,isCloudMode} from './cloud-auth.js'
import {checkFrames} from './frame-check.js'
import {meter} from './director-plan.js'
import {runAgent,buildCommand,estimateBuild} from './agent-build.js'

const digits=n=>String(n).padStart(2,'0')
const busyNote='Working on the scene plan…'

export function chatTitle(messages=[]){
  const userMsgs=messages.filter(m=>m?.user&&typeof m.text==='string'&&m.text.trim())
  const meaningful=userMsgs.find(m=>!greeting(m.text))||userMsgs[0]
  if(!meaningful)return 'Director chat'
  const line=meaningful.text.replace(/\s+/g,' ').trim()
  return line.length>60?line.slice(0,59).trimEnd()+'…':line
}

export function serializeChatDraft(session,now=Date.now()){
  if(!session?.id||!session.messages?.length)return null
  const {voice,...savedOpts}=session.opts||{}
  return {
    id:session.id,
    kind:'chat',
    name:chatTitle(session.messages),
    ratio:savedOpts.ratio||'9:16',
    opts:savedOpts,
    back:session.back||'#create',
    messages:session.messages.map(m=>({user:!!m.user,text:String(m.text||'')})),
    plan:session.plan||null,
    checkpoint:session.checkpoint||null,
    usage:session.usage||null,
    buffer:session.buffer||'',
    updatedAt:now
  }
}

export function directorChat({main,$,I,esc,action,logo,avatar,toast,create,state,save,uid}){
  let session,job
  const newId=()=>uid?uid():crypto.randomUUID()
  function persist(){
    if(!state?.projects||!save||!session||session.promoted)return
    const draft=serializeChatDraft(session)
    if(!draft)return
    state.projects=[draft,...state.projects.filter(x=>x.id!==draft.id)]
    save('projects',state.projects)
  }
  function dropDraft(id){
    if(!id||!state?.projects||!save)return
    const next=state.projects.filter(x=>x.id!==id)
    if(next.length!==state.projects.length){
      state.projects=next
      save('projects',state.projects)
    }
  }
  function restoreSession(id){
    const saved=state?.projects?.find(x=>x.id===id&&x.kind==='chat')
    if(!saved)return null
    return {
      id:saved.id,
      opts:{...(saved.opts||{ratio:saved.ratio||'9:16',style:'Auto style',brand:{name:'',color:'#ff5a27',font:'Bebas Neue'}})},
      back:saved.back||'#create',
      messages:Array.isArray(saved.messages)?saved.messages.map(m=>({user:!!m.user,text:String(m.text||'')})):[],
      first:null,
      plan:saved.plan||null,
      checkpoint:saved.checkpoint||null,
      usage:saved.usage||null,
      buffer:saved.buffer||''
    }
  }
  function start(text,opts,script=false){
    const back=location.hash.startsWith('#studio/')?location.hash:'#create'
    session={id:newId(),opts,back,messages:[],first:{text,script},plan:null,buffer:''}
    location.hash='director/chat/'+session.id
  }
  function leave(){
    persist()
    if(session)session.building=false
    job?.abort()
    job=null
  }
  function mount(id){
    if(id&&(!session||session.id!==id))session=restoreSession(id)
    if(!session){location.replace('#create');return}
    const {opts}=session
    const format={'9:16':'phone','16:9':'wide','1:1':'square'}[opts.ratio]
    main.innerHTML=`<div class="brief">
      <div class="brief-top">${logo}<div class="brief-format">${I(format,15)} ${esc(opts.ratio)} <span>·</span> ${esc(opts.style)} <span>·</span> ${opts.length?opts.length+'s':'Auto length'}</div>
        <div class="brief-actions"><a href="${esc(session.back)}">${I('back',16)} Back</a>${action('profile',avatar(),'avatar','','Workspace menu')}</div></div>
      <div class="brief-scroll"><section class="brief-page">
        <div class="brief-title"><span>${I('sparkle',22)}</span><div><h1>AI Director</h1><p>Plan your story, then say “bana de” to build it. Add images after preview.</p></div></div>
        <div id="conversation" role="log" aria-label="Director conversation"></div>
        <div id="review"></div>
      </section></div>
      <div class="brief-bottom"><form id="briefForm">
        <textarea rows="2" maxlength="60000" id="briefText" aria-label="Message Director"></textarea>
        <div class="brief-tools"><div id="briefStatus"></div>
          <button class="brief-send" type="submit" aria-label="Send message">${I('send',19)}</button></div>
      </form></div></div>`
    const input=$('#briefText')
    input.value=session.buffer
    input.oninput=()=>{session.buffer=input.value;sizeInput()}
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#briefForm').requestSubmit()}
    }
    $('#briefForm').onsubmit=e=>{
      e.preventDefault()
      if(job||!input.value.trim())return
      const text=input.value.trim()
      input.value=session.buffer=''
      sizeInput()
      submit(text,session.editing||(!session.opts.voice&&looksLikeScript(text)))
    }
    function sizeInput(){
      input.style.height='auto'
      input.style.height=Math.min(input.scrollHeight,145)+'px'
    }
    if(session.first){
      const {text,script}=session.first
      session.first=null
      submit(text,script)
    }else paint()
    if(!job&&!isCloudMode())discover().then(status)
    sizeInput()
  }
  function status(){
    if(!session||!$('#briefStatus'))return
    $('.brief-actions .avatar').innerHTML=avatar()
    if(session.editing){
      $('#briefStatus').innerHTML=action('cancelEdit',I('close',14)+'Cancel edit')
      return
    }
    const {remainingRequests,text,local}=features()
    const signIn=isCloudMode()&&!getCloudUser()
    $('#briefStatus').innerHTML=job?action('stopPlan',I('close',14)+'Stop'):
      signIn?action('cloudSignIn',I('user',15)+'Sign in for AI'):
      Number.isFinite(remainingRequests)?remainingRequests+' AI requests left today':
      text||local?'Director connected':'Manual planning'
  }
  function review(plan){
    const notes=new Map(plan.answer?.shots.map(s=>[s.id,s]))
    const read=readStory(plan.lines)
    const {story,altHook}=plan.answer||{}
    const description=story?.subtext||story?.arc
    const extra=[story?.arc!==description&&story?.arc,story?.motif&&'Motif · '+story.motif,story?.audience&&'Audience · '+story.audience].filter(Boolean)
    const take=story?`<div class="brief-take"><b>Director’s take</b>${story.tone?'<span>'+esc(story.tone)+'</span>':''}
      ${description?'<p>'+esc(description)+'</p>':''}
      ${extra.length?'<details><summary>Visual direction</summary>'+extra.map(t=>'<p>'+esc(t)+'</p>').join('')+'</details>':''}</div>`:''
    const duration=+plan.seconds.reduce((a,b)=>a+b,0).toFixed(1)
    const scenes=plan.lines.map((line,i)=>{
      const shot=notes.get(i+1),note=shot?.concept||shot?.reason||shot?.prompt
      const beat={...read.beats[i],...shot?.beat}
      const at=hitTime(line,plan.seconds[i],beat.trigger)
      const intent=[beat.role,beat.emotion,beat.frame].filter(Boolean).join(' · ')
      const alternate=altHook?.id===i+1?`<div class="brief-alt"><b>Alternate opening</b><p>${esc(altHook.concept)}</p>
        ${action('swapOpening',I('shuffle',14)+'Use this opening','outline')}</div>`:''
      return `<li><span>${digits(i+1)}</span><div>${intent?'<strong>'+esc(intent)+'</strong>':''}${esc(line)||'<i>Pause</i>'}
        ${note?'<small>'+esc(note)+'</small>':''}
        ${at!=null?'<small class="brief-hit">Action on “'+esc(beat.trigger)+'” · ~'+at.toFixed(2)+'s into shot</small>':''}
        ${alternate}</div><time>${+plan.seconds[i].toFixed(2)}s</time></li>`
    }).join('')
    const canEdit=!plan.times&&!session.opts.voice
    const {total}=estimateBuild(plan,session.checkpoint)
    const canRepair=total>0&&(!Number.isFinite(features().remainingRequests)||features().remainingRequests>total)
    const resume=!!session.checkpoint
    return `<section class="brief-plan" aria-label="Scene plan">
      <div class="brief-heading"><div><h2>Scene plan</h2><small>${plan.lines.length} scene${plan.lines.length===1?'':'s'} · ${session.opts.voice?'Synced on build':(plan.times?'':'~')+duration+'s'}</small></div>
      ${canEdit?action('editPlan',I('edit',15)+'Edit script'):''}</div>
      ${take}<ol>${scenes}</ol>
      <div class="run-budget">
        <span>${I('sparkle',15)} ${total} AI request${total===1?'':'s'} to ${resume?'resume':'build'} · Images optional</span>
        ${canRepair?'<label><input id="autoFix" type="checkbox" '+(session.repair?'checked':'')+'> Allow one extra AI request to fix failed motion</label>':''}
      </div>
      <div class="brief-approval">${plan.answer?'':action('directPlan',I('sparkle',16)+'Plan visuals')}
      ${action('manualBuild','Manual draft')}
      ${action('approvePlan',I('play',16)+(resume?'Resume build':'Approve &amp; Build Reel'),'primary')}</div>
      </section>`
  }
  function tracker(){
    const {stage=0,note='Getting ready…',batch,size}=session.run||{}
    const steps=['Story','Staging','Motion','Review']
    return `<section class="agent-run" role="status" aria-live="polite">
      <header>${I('sparkle',19)} Building your reel ${size?'<small>Batch '+(batch+1)+' / '+size+'</small>':''}</header>
      <ol>${steps.map((label,i)=>'<li class="'+(i===stage?'now':i<stage?'done':'')+'">'+label+'</li>').join('')}</ol>
      <p>${esc(note)}</p></section>`
  }
  function paint(){
    if(!$('#conversation'))return
    const {messages,plan,building,retry}=session
    $('#conversation').innerHTML=messages.map(m=>`<div class="brief-msg ${m.user?'author':''}">
      ${m.user?'':'<b>'+I('sparkle',15)+'Director</b>'}<div>${esc(m.text)}</div></div>`).join('')+
      (job?building?tracker():'<div role="status" class="rc-progress">'+I('repeat',16)+busyNote+'</div>':'')+
      (retry&&!job?'<div class="brief-retry">'+action('retryBrief','Try again','outline')+
        (session.manual?action('manualPlan','Use as script','outline'):'')+'</div>':'')
    $('#review').innerHTML=plan&&!job?review(plan):''
    if($('#autoFix'))$('#autoFix').onchange=e=>{session.repair=e.target.checked}
    $('.brief-send').disabled=!!job
    $('#briefText').readOnly=!!building
    if(building)$('#briefText').blur()
    $('#briefText').placeholder=plan?'Ask for a change or paste a new script…':'Describe your idea or paste your script…'
    if(building)$('#briefText').placeholder='Building your preview…'
    else if(session.editing)$('#briefText').placeholder='One line per scene…'
    else if(session.opts.voice)$('#briefText').placeholder='Describe the visuals for your voiceover…'
    for(const button of document.querySelectorAll('#review button,.brief-retry button'))button.disabled=!!session.editing
    status()
    persist()
    const box=$('.brief-scroll')
    const height=$('#review').offsetHeight
    box.scrollTop=height<=box.clientHeight+12?box.scrollHeight:
      box.scrollHeight-height-Math.min(110,box.clientHeight*.22)
  }
  function submit(text,script){
    session.retry=session.manual=null
    session.editing=false
    session.messages.push({user:true,text})
    if(!script&&buildCommand(text)){
      if(!session.plan){
        const topic=session.messages.slice(0,-1).find(m=>m.user&&!greeting(m.text)&&!buildCommand(m.text))
        if(topic)return ask('Use our discussion to propose a complete scene plan for approval. Original request: '+topic.text.slice(0,2000))
        session.messages.push({text:'Pehle topic ya script bhejo. Phir main uske scenes animate karunga.'})
        return paint()
      }
      return approve()
    }
    if(greeting(text)){
      session.messages.push({text:session.plan?'Hey! What would you like to change in the plan?':'Hey! What’s your reel about? Send me a topic or paste your script and we’ll shape the opening together.'})
      return paint()
    }
    if(script)return addScript(text)
    ask(text)
  }
  function addScript(text){
    session.retry=session.manual=null
    try{
      session.plan=scriptPlan(text,session.opts)
      session.checkpoint=null
      session.repair=false
      const {story}=readStory(session.plan.lines)
      const note=story?.tone==='Possible dry irony'?'I’d play the setup straight and hold on the reaction. ':story?.tone==='Reflective'?'I’d keep the camera quiet and let the reaction breathe. ':''
      session.messages.push({text:note+'Say “bana de” for a working preview, or choose Plan visuals to review my shot ideas first.'})
    }catch(e){session.messages.push({text:e.message})}
    paint()
  }
  async function ask(text){
    if(job)return
    const current=session,token=job=new AbortController()
    const {signal}=token
    current.retry=text
    paint()
    try{
      if(!features().text&&!features().local)await discover()
      signal.throwIfAborted()
      if(!features().text&&!features().local){
        const note=isCloudMode()&&!getCloudUser()?'Sign in below and try again for AI direction.':
          features().remainingRequests===0?'You’ve used today’s AI requests.':'AI is offline.'
        current.messages.push({text:note+(current.plan?' You can still build the current plan.':' Paste a script with one scene per line, or use your message as the script.')})
        if(!current.plan)current.manual=text
        return
      }
      const previous=current.plan
      const count=planningCalls(previous,text)
      const remaining=features().remainingRequests
      if(features().text&&Number.isFinite(remaining)&&count>remaining){
        current.messages.push({text:'This plan needs '+count+' AI requests. You have '+remaining+' left today. You can still build with manual visuals.'})
        current.retry=null
        return
      }
      if(count>1&&features().text&&
        !confirm('Planning this script uses up to '+count+' AI requests. Continue?'))return
      const recent=current.messages.slice(0,-1).slice(-4).map(m=>(m.user?'Creator ':'Director ')+m.text.slice(0,330))
      const result=await propose(current.opts,previous,text,recent,signal,item=>meter(current,item))
      signal.throwIfAborted()
      current.messages.push({text:result.reply})
      if(result.plan){current.plan=result.plan;current.checkpoint=null;current.repair=false}
      current.manual=current.retry=null
    }catch(e){
      if(!signal.aborted)current.messages.push({text:e.message||'Planning failed. Please try again.'})
    }finally{
      if(job===token){job=null;paint()}
    }
  }
  async function approve(manual=false){
    if(job||!session.plan)return
    if($('#briefText').value.trim())return toast('Send or clear your message before building.')
    const token=job=new AbortController(),current=session
    const {signal}=token
    current.retry=current.manual=null
    const repair=!manual&&!!$('#autoFix')?.checked
    current.repair=false
    current.building=true
    current.run={stage:0,note:manual?'Preparing a manual draft…':'Checking Director availability…'}
    paint()
    function progress(stage,note,batch,size){
      signal.throwIfAborted()
      current.run={stage,note,batch,size}
      const box=$('.agent-run')
      if(box)box.outerHTML=tracker()
    }
    try{
      let project
      if(manual){
        project=await approvedProject(current.opts,current.plan,current.messages,current.usage)
        project=await checkFrames(project,signal)
      }else{
        if(isCloudMode()||!features().text&&!features().local)await discover()
        signal.throwIfAborted()
        const needsAI=estimateBuild(current.plan,current.checkpoint).total>0
        if(needsAI&&!features().text&&!features().local)throw Error(isCloudMode()&&!getCloudUser()?
          'Sign in below, then resume your build. Manual draft works without AI.':
          features().remainingRequests===0?'Daily AI limit reached. Resume later or choose Manual draft.':
          'AI is offline. Try again or open a manual draft.')
        const result=await runAgent({opts:current.opts,plan:current.plan,checkpoint:current.checkpoint,
          messages:current.messages,signal,progress,remaining:features().remainingRequests,repair,
          charge:item=>{meter(current,item);if(job===token)persist()},
          savePlan:plan=>{current.plan=plan;persist()},
          saveProgress:checkpoint=>{current.checkpoint=checkpoint;persist()}})
        signal.throwIfAborted()
        if(result.question){current.messages.push({text:result.question});return}
        project=result.project
        if(current.usage)project.usage=structuredClone(current.usage)
      }
      signal.throwIfAborted()
      await create(null,{project,voice:current.opts.voice,signal})
      if(location.hash==='#studio/'+project.id&&current===session&&!signal.aborted){
        current.promoted=true
        dropDraft(current.id)
        session=null
        job=null
      }
    }catch(e){
      if(!signal.aborted)current.messages.push({text:e.message||'Could not finish. Your plan is saved.'})
    }finally{
      current.building=false
      if(job===token){job=null;paint()}
    }
  }
  return {start,mount,leave,status,actions:{
    approvePlan:()=>approve(),
    manualBuild:()=>approve(true),
    swapOpening(){
      if(job||!session.plan?.answer?.altHook)return
      const box=$('.brief-scroll'),top=box.scrollTop
      session.plan=swapHook(session.plan)
      session.checkpoint=null
      session.repair=false
      paint()
      box.scrollTop=top
      toast('Opening updated. Narration and timing kept.')
    },
    stopPlan(){
      if(session.building)session.messages.push({text:'Build stopped. Your plan and completed batches are saved.'})
      leave()
      paint()
    },
    manualPlan(){addScript(session.manual)},
    cancelEdit(){
      session.editing=false
      $('#briefText').value=''
      $('#briefText').dispatchEvent(new Event('input'))
      paint()
    },
    retryBrief(){ask(session.retry)},
    directPlan(){
      const text='Plan visuals and motion for this script.'
      session.messages.push({user:true,text})
      ask(text)
    },
    editPlan(){
      if($('#briefText').value.trim())return toast('Send or clear your current message first.')
      session.editing=true
      paint()
      $('#briefText').value=session.plan.lines.join('\n')
      $('#briefText').dispatchEvent(new Event('input'))
      $('#briefText').focus()
    }
  }}
}

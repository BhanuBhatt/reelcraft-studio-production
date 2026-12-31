import {planRoom} from './director-plan.js'
import {cutRoom} from './cut-room.js'
import {splitScript,demoScript} from './direction.js'
import { icon as I } from './icons.js'
import { library, styles, topics, plans, faq } from './library.js'
import { discover,storyboard } from './director.js'
import { cut,fromSRT } from './project.js'
import { clearProject,source,restore } from './media.js'
import { poster } from './render.js'
import { openLab } from './motion-lab.js'
import { workspace } from './workspace.js'

const $=s=>document.querySelector(s)
const main=$('#main'), dlg=$('#dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const read=(name,fallback)=>{try{return JSON.parse(localStorage.getItem('rc-preview:'+name))??fallback}catch{return fallback}}
function save(name,data){
  if(name==='projects')data=data.map(project=>{
    if(!project.storedSource||project.kind!=='code')return project
    const {code,...metadata}=project
    return metadata
  })
  try{localStorage.setItem('rc-preview:'+name,JSON.stringify(data))}catch{toast('Storage full. Changes stay in this tab only.')}}
const state={mode:'Idea', draft:{Idea:'',Script:'',Code:''},ratio:'9:16',duration:'Auto',style:0,category:'All',query:'',example:-1,first:0,voice:null,
  stars:read('stars',[]),projects:read('projects',[]),brand:read('brand',{name:'',color:'#ff5a27',font:'Bebas Neue'}),media:{},project:null}
const time=secs=>String(Math.floor(secs/60)).padStart(2,'0')+':'+String(Math.floor(secs%60)).padStart(2,'0')
const data=id=>library.find(t=>t.id===id)||library[0]
const action=(name,body,cls='',val='',label='')=>`<button type="button" class="${cls}" data-action="${name}" data-val="${esc(val)}" ${label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':''}>${body}</button>`
const ic=(a,n,label,val='',cls='')=>action(a,I(n),'iconbtn '+cls,val,label)
const navLinks=[['create','Create'],['motion','Motion Lab'],['templates','Templates'],['projects','My projects'],['pricing','Pricing']]
const links=()=>navLinks.map(([path,name])=>`<a href="#${path}" class="${page()===path?'active':''}">${name}</a>`).join('')
const page=()=>location.hash.slice(1).split('/')[0]||'create'
const logo=`<a href="#create" class="wordmark"><img src="assets/mark.svg" width="36" height="36" alt="">ReelCraft<span>Studio</span></a>`
const brandButton=()=>action('brand',I('palette')+' Brand kit','ghost')
const art=(t)=>`<div class="poster ${t.id}"><img src="${t.src}" alt=""><div class="cover"><span>${t.title.split('|')[0]}</span><b>${t.title.split('|')[1]}</b></div></div>`
let notify
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(notify);notify=setTimeout(()=>$('#toast').classList.remove('show'),3100)}
function modal(title,html,cls=''){
  studio.pause()
  dlg.className=cls
  dlg.innerHTML=`<div class="modal-head"><h2 id="dialogTitle">${title}</h2>${ic('close','close','Close')}</div>${html}`
  if(!dlg.open)dlg.showModal()
  dlg.scrollTop=0
}
function close(){if(dlg.open)dlg.close()}
dlg.addEventListener('close',()=>{if(!dlg.open)planning?.abort()})
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
function shell(){
  $('#header').innerHTML=`<div class="navwrap">${logo}<nav>${links()}</nav><div class="actions"><a class="upgrade" href="#pricing">${I('crown',17)} Upgrade</a>
    ${action('profile','B','avatar','','Workspace menu')}${ic('menu','menu','Navigation','','mobileOnly')}</div></div>`
}
const decor=`<div class="decoration" aria-hidden="true">
  <img class="cam" alt="" src="assets/camera.webp"><img class="bust" alt="" src="assets/statue.webp">
  <svg class="arrow-doodle" viewBox="0 0 124 83" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14c15 37 47 32 45 13-2-24-35-1-12 24 17 19 47 17 78 2m-16-6 17 5-11 16"/></svg>
  <svg class="accents" viewBox="0 0 75 72" stroke="currentColor" fill="none" stroke-width="4.4" stroke-linecap="round"><path d="M14 52 3 19M31 47 34 4M47 55 68 26"/></svg>
  <svg class="asterisk" viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="6"><path d="M28 1v54M1 28h54M9 9l38 38M9 47 47 9"/></svg>
</div>`
const h1=`<h1>Turn ideas into <em>reels.<svg viewBox="0 0 180 18" preserveAspectRatio="none" fill="currentColor" aria-hidden="true"><path d="M2 15Q40-4 170 4q9 0 6 5Q70 4 5 18Z"/></svg></em></h1>`
const modes=[['idea','Idea'],['script','Script'],['mic','Voiceover']]
const choices={duration:['Auto','15s','30s','45s','60s'],ratio:['9:16','1:1','16:9']}
function composer(){
  const {mode,draft,voice,ratio,duration,style}=state
  $('#composer').innerHTML=`<div class="modebar"><div class="modes">${modes.map(([icon,name])=>action('mode',I(icon,17)+name,mode===name?'selected':'',name)).join('')}</div>
    ${action('mode',I('code',17)+'<span>Code mode</span>','code-switch '+(mode==='Code'?'chosen':''),'Code','Code mode')}</div>
    <div class="inputarea">${mode==='Voiceover'?voice?
    `<div class="audio-row">${I('sound',22)}<b>${esc(voice.name)}</b><audio src="${voice.url}" controls></audio>${ic('removeVoice','close','Remove voiceover')}</div>`:
    action('voice',I('upload')+' Drop a voiceover here or <strong>choose audio</strong>','dropzone'):
    `<textarea id="prompt" ${mode==='Code'?'':'maxlength="60000"'} aria-label="${mode}" placeholder="${{Idea:"Describe your reel idea or paste a topic...",Script:'Paste your script here, in any language...',Code:'Paste your HTML and GSAP animation code...'}[mode]}" class="${mode==='Code'?'mono':''}">${esc(draft[mode])}</textarea>`}</div>
    <div class="tools"><div class="options">
    ${ic('attach','plus','Attach file','','attach')}
    ${mode==='Code'?'':action('style',`<span class="style-swatch" ${style?'style="background-image:url('+library[style===4?4:style-1].src+')"':''}></span><span>${styles[style]}</span>${I('down',14)}`,'choice stylechoice')}
    ${action('choose',I(({'9:16':'phone','1:1':'square','16:9':'wide'})[ratio],16)+ratio+I('down',14),'choice','ratio')}
    ${mode==='Code'?'':action('choose',I('clock',16)+duration+I('down',14),'choice','duration')}</div>
    ${action('generate',I(mode==='Code'?'code':'sparkle',19)+`<span>${mode==='Code'?'Open editor':'Plan reel'}</span>`,'primary generate')}</div>`
  $('#examples').innerHTML=mode==='Voiceover'?'MP3, M4A or WAV · Audio stays on your device':mode==='Code'?'HTML + GSAP · Only run code you trust':action('example',I('shuffle',16)+'Try an example','textbtn')+'<a class="ml-mobile-link" href="#motion">'+I('layers',16)+' Motion Lab</a><a href="#director" class="dr-demo">'+I('play',13,true)+'Director demo</a>'
  if(mode!=='Code')$('#examples').insertAdjacentHTML('beforeend',action('quickCut',I('right',14)+'Quick generate','textbtn rp-quick'))
}
function templateCard(t){
  return `<article class="template">
    ${action('view',art(t)+`<span class="playbadge">${I('play',13,true)}</span><span class="length">${time(t.length)}</span>`,'posterbtn',t.id,'Preview '+t.name)}
    ${action('star',I('save',17,state.stars.includes(t.id)),'bookmark '+(state.stars.includes(t.id)?'saved':''),t.id,state.stars.includes(t.id)?'Unsave template':'Save template')}
    <div class="below"><div><b>${t.name}</b><small>${t.style}</small></div>${ic('remix','plus','Use '+t.name,t.id)}</div></article>`
}
function featured(){
  const display=[library.at(-1),...library.slice(0,-1)]
  const cards=Array.from({length:6},(_,i)=>display[(state.first+i)%display.length])
  $('#featured').innerHTML=cards.map(templateCard).join('')
}
function home(){
  main.innerHTML=`<section class="hero">${decor}<div class="hero-content">${h1}
    <p>Start with a script, voiceover or code.</p>
    <div id="composer"></div><div id="examples"></div></div></section>
    <section class="container shelf"><div class="row heading"><h2>Featured templates</h2>
    <div class="row"><a class="see" href="#templates">View all</a>
    <div class="slider">${ic('slide','left','Previous templates','-1')}${ic('slide','right','Next templates','1')}</div></div></div>
    <div class="gallery" id="featured"></div></section>
    <footer class="container"><span>ReelCraft Studio</span>${brandButton()}</footer>`
  composer();featured()
}
function gallery(){
  main.innerHTML=`<section class="container inner">
    <div class="row title"><div><h1>Motion <em>templates</em></h1><p>Preview a style and make it your own.</p></div>
      <label class="search">${I('search')}<input id="search" type="search" placeholder="Search templates" aria-label="Search templates" value="${esc(state.query)}"></label></div>
    <div class="filters">${['All','Cinematic','Collage','Documentary','3D Objects','Saved'].map(n=>action('category',(n==='Saved'?I('save',15):'')+n,state.category===n?'active':'',n)).join('')}</div>
    <div id="results" class="gallery"></div></section>`
  filter()
}
function filter(){
  const list=library.filter(t=>(state.category==='All'||state.category===t.style||(state.category==='Saved'&&state.stars.includes(t.id)))&&[t.name,t.category,t.style,t.title].join(' ').toLowerCase().includes(state.query.toLowerCase().trim()))
  $('#results').innerHTML=list.map(templateCard).join('')||`<div class="empty">${I('save',32)}<h3>${state.category==='Saved'?'No saved matches':'No templates found'}</h3>${action('clear','Show all templates','outline')}</div>`
}
function view(t){
  const cuts=t.lines.map((text,i)=>`<div class="cut" style="--i:${i}"><img src="assets/${t.id}${i?'-'+i:''}.webp" alt=""><b>${esc(text)}</b></div>`).join('')
  modal(t.name,`<div class="templateview"><div class="viewart" style="--time:${t.length}s">${cuts}<span class="progress-track"></span>${action('toggleSample',I('pause',14,true),'sample-toggle','','Pause template')}</div><div><span class="eyebrow">${t.style} · ${time(t.length)}</span><h2>${t.lines[0]}</h2><p>${t.lines.slice(1).join(' ')}</p>
    <div class="specs">${I('phone')} 9:16 &nbsp; ${I('layers')} 3 scenes</div>
    ${action('remix',I('plus')+'Use template','primary full',t.id)}
    ${action('custom','Start with my script','outline full',t.id)}</div></div>`,'wide-modal')
}
function projectCard(p){
  const code=p.kind==='code'||(!p.kind && p.code?.trim())
  const thumbnail=code
    ? `<span class="project-code">${I('code',25)}</span>`
    : poster(p.scenes[0],esc)
  const duration=code?p.duration:p.scenes.reduce((sum,s)=>sum+s.sec,0)
  const details=[code?'HTML / GSAP':p.scenes.length+' scenes',p.ratio,duration?time(Math.round(duration)):''].filter(Boolean).join(' · ')
  const label=thumbnail+`<span><b>${esc(p.name)}</b><small>${esc(details)}</small></span>`
  return `<article>${action('openProject',label,'project',p.id)}${ic('delProject','trash','Delete draft',p.id)}</article>`
}
function projects(){
  main.innerHTML=`<section class="container inner"><div class="row title"><div><h1>My <em>projects</em></h1><p>Drafts are saved in this browser.</p></div><div class="row">${brandButton()}<a href="#create" class="primary">${I('plus')}New reel</a></div></div>
  <div class="project-grid">${state.projects.map(projectCard).join('')}
  <article>${action('remix',`<img src="assets/orbit.webp" alt=""><span><b>Beyond Earth</b><small>Sample project · Open a copy</small></span>`,'project','orbit')}</article></div></section>`
  for(const btn of main.querySelectorAll('[data-action=openProject]')){
    const project=state.projects.find(x=>x.id===btn.dataset.val),s=project?.scenes?.[0]
    const ref=s?.fx?.plate&&s.fx.plate!=='Photo'?s.overlay:s?.asset
    if(!ref?.startsWith('media:')||!btn.querySelector('img'))continue
    restore({assets:[],scenes:[s]}).then(()=>{if(btn.isConnected&&source(ref))btn.querySelector('img').src=source(ref)}).catch(()=>{})
  }
}
function pricing(){
  main.innerHTML=`<section class="container pricing"><div class="center"><span class="eyebrow">Plan preview</span><h1>Pick your <em>pace.</em></h1>
  <p>Start for free or try Starter for ₹9. One payment, no automatic renewal.</p></div>
  <div class="plans">${plans.map((p,i)=>`<article class="plan p${i}"><div class="row"><h2>${p.title}</h2>${i===1?'<span class="tag">7-day trial</span>':I(i?'crown':'idea',22)}</div><p>${p.tag}</p><div class="cost">₹${p.price}<small>${p.term}</small></div>
  ${action('plan',p.cta,(i===1?'primary':'outline')+' full',i)}
  <ul>${p.items.map(item=>`<li>${I('check',17)}${item}</li>`).join('')}</ul></article>`).join('')}</div>
  <div class="fineprint">Proposed prices in INR. Checkout is a demo and won’t collect payment.</div>
  <div class="faq"><h2>Frequently asked questions</h2>${faq.map(([q,a])=>`<details><summary>${q}${I('plus')}</summary><p>${a}</p></details>`).join('')}</div></section>`
}
function plan(n){
  if(n==='0'){location.hash='create';return}
  const p=plans[n]
  modal('Review your plan',`<div class="order"><b>${p.title} · ${p.term.slice(4)}</b><strong>₹${p.price}</strong></div><p>One-time pass. After ${p.term.slice(4)}, your workspace returns to Free.</p><p class="notice">Checkout preview only. No payment will be taken and your plan won’t change.</p>
  ${action('close','Back to pricing','primary full')}`)
}
function brand(){
  const b=state.brand
  modal('Brand kit',`<p>Set the default look for new reels on this device.</p><label>Creator name<input id="brandName" value="${esc(b.name)}" placeholder="@yourchannel" maxlength="32"></label>
  <label>Headline font<select id="brandFont">${['Bebas Neue','DM Sans','Fraunces'].map(f=>`<option ${f===b.font?'selected':''}>${f}</option>`).join('')}</select></label>
  <label class="row">Accent color<input type="color" id="brandColor" value="${b.color}"></label>${action('saveBrand','Save brand kit','primary full')}`)
}
function stylesModal(){
  modal('Choose a visual style',`<div class="stylelist">${styles.map((n,i)=>action('selectStyle',`<span style="${i?'background-image:url('+library[i===4?4:i-1].src+')':''}" class="style-swatch"></span>${n}${state.style===i?I('check'):''}`,'',i)).join('')}</div>`)
}
function addVoice(file){
  if(!file||!file.type.startsWith('audio/'))return toast('Choose an audio file.')
  const voice={url:URL.createObjectURL(file),name:file.name,file}
  const probe=new Audio(voice.url)
  probe.onloadedmetadata=()=>{if(Number.isFinite(probe.duration))voice.duration=probe.duration}
  if(page()==='studio')return studio.useVoice(voice)
  state.mode='Voiceover';state.voice=voice;composer()
}
// Ideas are reviewed before project creation. A manual outline always works offline.
let planning,disposeCut,recentCut,recentPlan
function startCut(options){
  const input={ratio:state.ratio,style:styles[state.style],brand:{...state.brand},...options}
  close()
  if(options.quick){
    recentCut=input
    location.hash='director/draft'
  }else{
    recentPlan=input
    location.hash='plan'
  }
}
function approvePlan(approved){
  const {session,...input}=recentPlan
  recentCut={...input,approved,lines:approved.scenes.map(s=>s.text)}
  location.hash='director/draft'
}
async function planIdea(t,opt,topic){
  const key=planning=new AbortController()
  modal('Plan your reel','<p class="progress-note" id="modelCheck">Checking available tools…</p>')
  const valid=()=>key===planning&&!key.signal.aborted&&dlg.open
  const models={...await discover()}
  if(topic.length>8000)models.text=models.local=false
  if(!valid()||!$('#modelCheck'))return
  const manual=()=>review(cut(topic).map(text=>({text,prompt:''})))
  function review(items){
    const rows=items.slice()
    if(rows.length===1)rows.push({text:'',prompt:''},{text:'',prompt:''})
    const form=()=>{
      const labels=['Opening hook','Main point','Payoff']
      const fields=rows.map((s,i)=>'<label><small>'+String(i+1).padStart(2,'0')+' · '+(rows.length===3?labels[i]:i===0?'Opening hook':i===rows.length-1?'Payoff':'Scene')+'</small><textarea maxlength="8000" placeholder="Write a line or leave blank">'+esc(s.text)+'</textarea></label>').join('')
      modal('Review storyboard','<p>'+(items.some(s=>s.prompt)?'Review your AI draft.':'Manual draft · Add a line for each scene.')+' Blank scenes are skipped.</p><div class="review-lines">'+fields+'</div><button class="textbtn" id="addOutline">'+I('plus',14)+'Add scene</button><button class="primary full" id="makePlan">Plan shots '+I('right',16)+'</button>')
      const read=()=>[...dlg.querySelectorAll('.review-lines textarea')].map((el,i)=>({text:el.value.trim(),prompt:el.value.trim()===rows[i].text?rows[i].prompt:''}))
      $('#addOutline').onclick=()=>{
        rows.splice(0,rows.length,...read(),{text:'',prompt:''})
        form();$('.review-lines label:last-child textarea').focus()
      }
      $('#makePlan').onclick=()=>{
        const draft=read().filter(r=>r.text)
        if(!draft.length)return toast('Write an opening line first.')
        startCut({...opt,lines:draft.map(r=>r.text),prompts:draft.map(r=>r.prompt)})
      }
    }
    form()
  }
  if(!models.text&&!models.local)return manual()
  modal('Plan your reel','<p>'+esc(topic.slice(0,140))+'</p><p class="progress-note">Review captions and image prompts before editing. '+(models.local?'AI runs on this device.':'Only the topic, style and format go to Azure.')+'</p><button class="primary full" id="planAI">'+I('sparkle',18)+'Draft with '+(models.local?'on-device AI':'Azure AI')+'</button><button class="outline full" id="manualPlan">Write my own scenes</button>')
  $('#manualPlan').onclick=manual
  $('#planAI').onclick=async()=>{
    modal('Drafting storyboard','<div id="process-msg" role="status"></div><button id="cancelPlan" class="outline full">Cancel</button>')
    const progress=$('#process-msg')
    $('#cancelPlan').onclick=()=>{key.abort();close()}
    const steps=['Read your idea','Write the scenes and visual prompts','Check the scene data']
    const phase=n=>progress.innerHTML=steps.map((s,i)=>'<div class="step-item '+(i<n?'':i===n?'active':'pending')+'">'+I(i<n?'check':i===n?'repeat':'clock',16)+s+'</div>').join('')
    phase(1)
    try{
      const result=await storyboard(topic,styles[state.style],state.ratio,opt.length||t.length,key.signal,!models.local)
      if(!valid()||!progress.isConnected)return
      phase(3)
      review(result)
    }catch{
      if(!valid()||!progress.isConnected)return
      manual()
      $('.review-lines').insertAdjacentHTML('beforebegin','<p class="error-msg">The model couldn’t draft this idea. You can still write the scenes below.</p>')
    }
  }
}
function makeNarration(t,opt){
  modal('Match your narration','<p>Paste the transcript or SRT for your recording. SRT timestamps take priority. Plain text uses reading pace and pauses in the audio.</p><label>Transcript <textarea id="transcript" class="voice-text" placeholder="Paste your lines or subtitles…">'+esc(state.draft.Script)+'</textarea></label><button id="beginVoice" class="primary full">Plan shots</button>')
  $('#beginVoice').onclick=()=>{
    const text=$('#transcript').value.trim()
    const timed=fromSRT(text)
    if(text.includes('-->')&&!timed)return toast('Check for overlapping or invalid SRT timestamps.')
    if(!text&&!opt.quick)return toast('Add a transcript to plan shots with the Director.')
    if(!text){close();return studio.create(t,{...opt,lines:['','',''],length:opt.voice.duration||opt.length||12})}
    try{
      const lines=timed?.lines||splitScript(text)
      state.draft.Script=text
      startCut({...opt,lines,times:timed?.times,length:opt.voice.duration})
    }catch(e){toast(e.message)}
  }
}

function generate(quick=false){
  const {mode,draft,voice,style,duration}=state
  if(mode==='Voiceover'&&!voice)return $('#audio').click()
  const value=draft[mode]?.trim()||''
  if(!value&&mode!=='Voiceover'){$('#prompt').focus({preventScroll:true});return toast(mode==='Code'?'Paste some code first.':'Add a topic or try an example first.')}
  if(mode==='Code')return studio.createCode(draft.Code)
  const hints=[/space|moon|planet|earth|star|sun|science/i,/mind|psych|brain|habit|song|flower/i,/sea|ocean|water|wave/i,/history|japan|samurai/i,/finance|money|invest|cash|rupee|₹|econom/i,/travel|mountain|hill/i,/race|car|speed/i,/fruit|vitamin|juice|food/i,/tower|pisa|italy/i]
  let chosen=(/bakr[aei]|goat|बकर/i.test(value)&&data('goat'))||library[topics.indexOf(value)]||library[hints.findIndex(r=>r.test(value))]||library[0]
  const matching=library.filter(t=>!style||t.style===styles[style])
  const t=state.custom?data(state.custom):matching.includes(chosen)?chosen:matching[0]
  const timed=mode==='Script'?fromSRT(value):null
  if(mode==='Script'&&value.includes('-->')&&!timed)return toast('Check for overlapping or invalid SRT timestamps.')
  let lines
  try{lines=timed?.lines||(mode==='Script'?splitScript(value):chosen.lines)}
  catch(e){return toast(e.message)}
  const name=mode==='Voiceover'?voice.name:(timed?.lines.find(Boolean)||value).slice(0,70)
  const length=duration==='Auto'?undefined:parseInt(duration)
  const theme=state.custom||(mode==='Idea'&&topics.includes(value)?chosen.id:'')
  state.custom=null
  const opt={name,lines,length,times:timed?.times,theme,quick:quick===true}
  if(mode==='Voiceover')return makeNarration(t,{...opt,voice})
  if(mode==='Idea'&&!topics.includes(value))return planIdea(t,opt,value)
  startCut(opt)
}
const studio=workspace({$,I,esc,state,main,data,library,modal,close,action,ic,toast,time,save,logo})
let disposeLab
function render(){
  disposeCut?.();disposeCut=null
  disposeLab?.();disposeLab=null
  planning?.abort()
  close();studio.leave()
  const route=page()
  document.body.className='on-'+route
  document.title=({'create':'Create a reel','templates':'Templates','pricing':'Pricing','projects':'My projects','studio':'Editor'}[route]||'Create')+' · ReelCraft Studio'
  shell()
  if(route==='plan'){
    if(!recentPlan){location.replace('#create');return toast('Start a new plan with an idea, script or voiceover.')}
    document.title='Director plan · ReelCraft Studio'
    disposeCut=planRoom({main,I,esc,toast,options:recentPlan,approve:approvePlan,back:()=>{location.hash='create'}})
    scrollTo(0,0);return
  }
  if(route==='director'){
    document.title='Director’s cut · ReelCraft Studio'
    const options=location.hash==='#director/draft'?recentCut:{name:'Ek Bakra Aur UP Ki Kursi',lines:splitScript(demoScript),ratio:'9:16',style:'Cinematic',brand:{...state.brand}}
    if(!options){location.replace('#create');return toast('Paste your script again to start a new cut.')}
    disposeCut=cutRoom({main,I,esc,toast,options,back:()=>{location.hash=options.approved?'plan':'create'},accept:project=>studio.create(null,{project,voice:options.voice})})
    scrollTo(0,0);return
  }
  if(route==='motion'){
    document.title='Motion Lab · ReelCraft Studio'
    disposeLab=openLab({$,main,state,logo,I,esc,toast,save})
    scrollTo(0,0);return
  }
  ;({templates:gallery,projects,pricing,studio:studio.render}[route]||home)()
  scrollTo(0,0)
}
const actions={
  menu:()=>modal('ReelCraft Studio',`<div class="menu">${links()}${brandButton()}</div>`),
  profile:()=>modal('Your workspace',`<div class="menu"><div class="profile"><span class="avatar">B</span><div><b>Bhanu</b><small>Free plan · Local preview</small></div></div><a href="#projects">${I('folder')}My projects</a>${brandButton()}<a href="#pricing">${I('crown')}Compare plans</a></div>`),
  close,brand,saveBrand:()=>{state.brand={name:$('#brandName').value.trim(),font:$('#brandFont').value,color:$('#brandColor').value};save('brand',state.brand);close();toast('Brand kit saved for new reels')},
  mode:v=>{state.mode=v;composer();$('#prompt')?.focus({preventScroll:true})},
  style:stylesModal,selectStyle:v=>{state.style=+v;state.custom=null;close();composer()},
  choose:k=>modal(k==='ratio'?'Aspect ratio':'Reel length',`<div class="stylelist">${choices[k].map(n=>action('pick',n+(state[k]===n?I('check'):''),'',k+'|'+n)).join('')}</div>`),
  pick:v=>{const [k,n]=v.split('|');state[k]=n;close();composer()},
  voice:()=>$('#audio').click(),removeVoice:()=>{state.voice=null;composer()},
  attach:()=>state.mode==='Voiceover'?$('#audio').click():$('#scriptFile').click(),
  example:()=>{state.example=(state.example+1)%topics.length;state.draft[state.mode]=state.mode==='Script'?library[state.example].lines.join(' '):topics[state.example];composer();$('#prompt').focus({preventScroll:true})},
  slide:v=>{state.first=(state.first+Number(v)+library.length)%library.length;featured()},
  category:v=>{state.category=v;gallery()},clear:()=>{state.category='All';state.query='';gallery()},
  toggleSample:(v,b)=>{const paused=b.parentElement.classList.toggle("paused");b.innerHTML=I(paused?"play":"pause",14,true);b.setAttribute("aria-label",paused?"Play template":"Pause template")},
  view:v=>view(data(v)),custom:v=>{state.custom=v;state.style=styles.indexOf(data(v).style);state.mode='Script';close();location.hash='create';home();$('#prompt').focus({preventScroll:true})},
  star:v=>{const adding=!state.stars.includes(v);state.stars=adding?[...state.stars,v]:state.stars.filter(id=>id!==v);save('stars',state.stars);page()==='templates'?filter():featured();toast(adding?'Saved to Templates':'Removed from saved templates')},
  remix:v=>{close();studio.create(data(v),{length:data(v).length,ratio:'9:16'})},
  delProject:v=>modal('Delete this draft?',`<p>This removes the saved storyboard from this browser.</p>${action('deleteDraft','Delete draft','primary full',v)}`),
  deleteDraft:v=>{clearProject(v).catch(()=>{});state.projects=state.projects.filter(p=>p.id!==v);save('projects',state.projects);close();projects()},
  plan,generate,quickCut:()=>generate(true),...studio.actions
}
document.addEventListener('click',e=>{
  if(e.target.closest('a'))close()
  const button=e.target.closest('[data-action]')
  if(button)actions[button.dataset.action]?.(button.dataset.val,button)
})
document.addEventListener('input',e=>{
  const {id,value}=e.target
  if(id==='prompt')state.draft[state.mode]=value
  if(id==='search'){state.query=value;filter()}
  if(page()==='studio')studio.input(e.target)
})
$('#audio').onchange=e=>{addVoice(e.target.files[0]);e.target.value=''}
$('#scriptFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  e.target.value=''
  const mode=/\.html?$/i.test(f.name)||state.mode==='Code'?'Code':'Script'
  const content=await f.text()
  state.mode=mode;state.draft[mode]=mode==='Code'?content:content.slice(0,60000)
  if($('#composer'))composer()
}
main.addEventListener('dragover',e=>{if(e.target.closest('.dropzone'))e.preventDefault()})
main.addEventListener('drop',e=>{if(e.target.closest('.dropzone')){e.preventDefault();addVoice(e.dataTransfer.files[0])}})
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&e.target.id==='prompt')generate()
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&e.target.id==='code'){e.preventDefault();studio.actions.runCode()}
  if(e.code==='Space'&&e.target===document.body&&page()==='studio'&&!dlg.open){e.preventDefault();studio.actions.play()}
})
window.addEventListener('hashchange',render)
render()

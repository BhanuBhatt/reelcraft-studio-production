import {directorChat} from './director-chat.js'
import {uid} from './project.js'
import {looksLikeScript} from './planning.js'
import {demoScript} from './direction.js'
import { icon as I } from './icons.js'
import { library, styles, topics, plans, faq } from './library.js'
import { clearProject,source,restore } from './media.js'
import { poster } from './render.js'
import { openLab } from './motion-lab.js'
import {workspace} from './workspace.js'
import {isCloudMode,initCloudAuth,getCloudUser,onCloudAuthChange,signInWithGoogle,signOutCloud} from './cloud-auth.js'
import {discover,features} from './director.js'

const $=s=>document.querySelector(s)
const main=$('#main'), dlg=$('#dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const {account,member}=document.documentElement.dataset
const storageKey=account?'rc-member:'+account+':':'rc-preview:'
const avatar=()=>isCloudMode()&&!getCloudUser()?I('user',18):esc(((getCloudUser()?.name||member||'B')[0]||'B').toUpperCase())
const read=(name,fallback)=>{try{return JSON.parse(localStorage.getItem(storageKey+name))??fallback}catch{return fallback}}
function save(name,data){
  if(name==='projects')data=data.map(project=>{
    if(!project.storedSource||project.kind!=='code')return project
    const {code,...metadata}=project
    return metadata
  })
  try{localStorage.setItem(storageKey+name,JSON.stringify(data))}catch{toast('Storage full. Changes stay in this tab only.')}}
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
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
function shell(){
  const accountAction=isCloudMode()&&!getCloudUser()?action('cloudSignIn','Sign in','upgrade'):
    '<a class="upgrade" href="#pricing">'+I('crown',17)+' Upgrade</a>'
  $('#header').innerHTML=`<div class="navwrap">${logo}<nav>${links()}</nav><div class="actions">${accountAction}
    ${action('profile',avatar(),'avatar','','Workspace menu')}${ic('menu','menu','Navigation','','mobileOnly')}</div></div>`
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
    `<div class="audio-row">${I('sound',22)}<b>${esc(voice.name)}</b><audio src="${voice.url}" controls></audio>${ic('removeVoice','close','Remove voiceover')}</div><textarea id="voiceScript" placeholder="Paste your transcript or SRT for timing…" aria-label="Transcript or subtitles" maxlength="60000">${esc(draft.Script)}</textarea>`:
    action('voice',I('upload')+' Drop a voiceover here or <strong>choose audio</strong>','dropzone'):
    `<textarea id="prompt" ${mode==='Code'?'':'maxlength="60000"'} aria-label="${mode}" placeholder="${{Idea:"What’s your reel about? Share an idea or paste a script…",Script:'Paste your script here, in any language...',Code:'Paste your HTML and GSAP animation code...'}[mode]}" class="${mode==='Code'?'mono':''}">${esc(draft[mode])}</textarea>`}</div>
    <div class="tools"><div class="options">
    ${ic('attach','plus','Attach file','','attach')}
    ${mode==='Code'?'':action('style',`<span class="style-swatch" ${style?'style="background-image:url('+library[style===4?4:style-1].src+')"':''}></span><span>${styles[style]}</span>${I('down',14)}`,'choice stylechoice')}
    ${action('choose',I(({'9:16':'phone','1:1':'square','16:9':'wide'})[ratio],16)+ratio+I('down',14),'choice','ratio')}
    ${mode==='Code'?'':action('choose',I('clock',16)+duration+I('down',14),'choice','duration')}</div>
    ${action('generate',I(mode==='Code'?'code':'sparkle',19)+`<span>${mode==='Code'?'Open editor':'Start with Director'}</span>`,'primary generate')}</div>`
  $('#examples').innerHTML=mode==='Voiceover'?'MP3, M4A or WAV · Audio stays on your device':mode==='Code'?'HTML + GSAP · Only run code you trust':action('example',I('shuffle',16)+'Try an example','textbtn')+'<a class="ml-mobile-link" href="#motion">'+I('layers',16)+' Motion Lab</a>'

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
    <p>Plan your shots with AI, then edit every detail.</p>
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
  const isChat=p.kind==='chat'
  const code=p.kind==='code'||(!p.kind && p.code?.trim())
  const thumbnail=isChat
    ? `<span class="project-code">${I('sparkle',25)}</span>`
    : code
      ? `<span class="project-code">${I('code',25)}</span>`
      : poster(p.scenes[0],esc)
  const duration=isChat?0:code?p.duration:p.scenes.reduce((sum,s)=>sum+s.sec,0)
  const details=isChat
    ? ['Director chat',p.plan?p.plan.lines.length+' scenes':(p.messages?.length||0)+' msgs',p.ratio].filter(Boolean).join(' · ')
    : [code?'HTML / GSAP':p.scenes.length+' scenes',p.ratio,duration?time(Math.round(duration)):''].filter(Boolean).join(' · ')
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
function generate(){
  const {mode,voice,draft,ratio,brand,style,duration}=state
  const text=(mode==='Voiceover'?draft.Script:draft[mode])?.trim()||''
  if(mode==='Voiceover'&&!voice)return $('#audio').click()
  if(!text){
    $(mode==='Voiceover'?'#voiceScript':'#prompt')?.focus()
    return toast(mode==='Voiceover'?'Add your transcript or subtitles.':mode==='Code'?'Paste your HTML first.':'Start with a topic or script.')
  }
  if(mode==='Code')return studio.createCode(draft.Code)
  const example=mode==='Idea'?library[topics.indexOf(text)]:null
  chat.start(example?.lines.join('\n')||text,{
    ratio,brand:{...brand},style:styles[style],theme:state.custom||example?.id||'',
    length:duration==='Auto'?undefined:parseInt(duration),voice:mode==='Voiceover'?voice:null
  },mode!=='Idea'||!!example||looksLikeScript(text))
  state.custom=null
}
const studio=workspace({$,I,esc,state,main,data,library,modal,close,action,ic,toast,time,save,logo,
  reviewScript:(text,opts)=>chat.start(text,opts,true)})
const chat=directorChat({main,$,I,esc,action,logo,avatar,toast,create:studio.create,state,save,uid})
let disposeLab
function render(){
  disposeLab?.();disposeLab=null
  close();studio.leave();chat.leave()
  const route=page()
  document.body.className='on-'+route
  document.title=({'create':'Create a reel','templates':'Templates','pricing':'Pricing','projects':'My projects','studio':'Editor'}[route]||'Create')+' · ReelCraft Studio'
  shell()
  if(location.hash==='#director/chat'||location.hash.startsWith('#director/chat/')){
    document.title='AI Director · ReelCraft Studio'
    chat.mount(location.hash.split('/')[2])
    return
  }
  if(route==='director'||route==='plan'){
    if(location.hash==='#director'){state.mode='Script';state.draft.Script=demoScript}
    location.replace('#create');return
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
  profile:async()=>{
    const cloudUser=isCloudMode()?getCloudUser():null
    const displayName=account?(member||'Member'):cloudUser?cloudUser.name:isCloudMode()?'Guest':'Bhanu'
    const subtitle=account?'Checking usage…':cloudUser?'Checking daily quota…':isCloudMode()?'Sign in for AI Director (20/day)':'Free plan · Local preview'
    modal('Your workspace',`<div class="menu"><div class="profile"><span class="avatar">${avatar()}</span>
      <div><b>${esc(displayName)}</b><small id="accountUsage">${subtitle}</small></div></div>
      ${isCloudMode()&&!cloudUser?action('cloudSignIn','Sign in with Google','primary full'):''}
      <a href="#projects">${I('folder')}My projects</a>${brandButton()}<a href="#pricing">${I('crown')}Compare plans</a>
      ${account?action('signOut','Sign out','ghost'):cloudUser?action('cloudSignOut','Sign out','ghost'):''}</div>`)
    if(isCloudMode()&&cloudUser){
      const label=$('#accountUsage')
      const caps=await discover()
      if(!label.isConnected)return
      if(Number.isFinite(caps.dailyLimit)){
        label.textContent=(caps.usedToday??0)+' / '+caps.dailyLimit+' AI requests today (UTC) · '+(caps.remainingRequests??0)+' left'
      }else{
        label.textContent=cloudUser.email||'Signed in · Director offline'
      }
      return
    }
    if(!account)return
    const label=$('#accountUsage')
    try{
      const response=await fetch('/api/usage')
      if(!response.ok)throw Error()
      const stats=await response.json()
      label.textContent=stats.today+' / '+stats.dailyLimit+' requests today (UTC) · '+(stats.tokensIn+stats.tokensOut).toLocaleString()+' reported tokens all time'
    }catch{label.textContent='Usage unavailable. Check your session.'}
  },
  cloudSignIn:async()=>{
    try{
      await signInWithGoogle()
      await discover()
      close();shell();chat.status();toast('Signed in with Google')
    }catch(e){
      toast(e?.code==='auth/popup-closed-by-user'?'Sign-in cancelled.':'Google sign-in failed. Check popup blocker and authorized domain.')
    }
  },
  cloudSignOut:async()=>{
    try{
      await signOutCloud()
      await discover()
      close();shell();chat.status();toast('Signed out')
    }catch{toast('Sign out failed. Please retry.')}
  },
  signOut:async()=>{
    try{
      const response=await fetch('/api/logout',{method:'POST'})
      if(!response.ok&&response.status!==401)throw Error()
      try{localStorage.setItem('rc-logout',crypto.randomUUID())}catch{}
      location.replace('/')
    }catch{toast('Sign out failed. Please retry.')}
  },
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
  plan,generate,...studio.actions,...chat.actions,
  openProject:v=>{
    const item=state.projects.find(x=>x.id===v)
    if(item?.kind==='chat'){location.hash='director/chat/'+v;return}
    studio.actions.openProject(v)
  }
}
document.addEventListener('click',e=>{
  if(e.target.closest('a'))close()
  const button=e.target.closest('[data-action]')
  if(button)actions[button.dataset.action]?.(button.dataset.val,button)
})
document.addEventListener('input',e=>{
  const {id,value}=e.target
  if(id==='voiceScript')state.draft.Script=value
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
function syncProvider(){
  chat.status()
  const label=$('#provider')
  if(label)label.textContent=features().text||features().local?'Director connected':'AI offline'
}
if(account){
  window.addEventListener('storage',e=>{if(e.key==='rc-logout')location.replace('/')})
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
}else if(isCloudMode()){
  onCloudAuthChange(()=>{if($('#header'))shell();discover().then(syncProvider).catch(()=>{})})
  initCloudAuth().then(()=>discover()).then(syncProvider).catch(()=>{})
}
window.addEventListener('hashchange',render)
render()

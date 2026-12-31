import {memoryOf} from './plan-engine.js'
import {layerRefs,props} from './stage-actions.js'
import {extras,variants,localDirection,syncCounter} from './direction.js'
import { sourcePanel } from './source-panel.js'
import { codeWorkspace } from './code-workspace.js'
import { projectName } from './code-player.js'
import { sampleHooks } from './library.js'
import { uid,total,start,label,motions,fonts,presets,catalog,visual,promptFor,distribute,newProject,upgrade,commit,travel,validatePatch,targetIndex,parseLocal } from './project.js'
import { put,restore,saveSource,loadSource,pixels,png,source,waveform } from './media.js'
import { art,file,cueCrossed } from './motion.js'
import { player,poster,standalone,stageCSS,playSFX } from './render.js'
import { discover,features,suggest,generateImage } from './director.js'

export function workspace({$,I,esc,state,main,data,library,modal,close,action,ic,toast,time,save,logo}){
  const style=document.createElement('style')
  style.textContent=stageCSS
  document.head.append(style)
  const mobile=()=>matchMedia('(max-width: 820px)').matches
  const icon=(a,n,h,v='')=>ic(a,n,h,v,'tool')
  const options=(arr,selected)=>arr.map(t=>`<option ${selected===t?'selected':''}>${esc(t)}</option>`).join('')
  const switches=(key,text,active)=>`<label class="toggle row">${text}<input id="${key}" type="checkbox" ${active?'checked':''}></label>`
  const num=n=>String(n).padStart(2,'0')
  const fmt=t=>time(Math.floor(t+.001))
  const stamp=t=>fmt(t)+(Math.floor(t*10+.0001)%10?'.'+Math.floor(t*10+.0001)%10:'')
  const sec=n=>Number(n.toFixed(1))+'s'
  const tabs=[['Scenes','layers'],['Assets','image'],['Audio','sound'],['Code','code']]
  let surface,codeView,p,at=0,pos=0,panel='Scenes',frame=0,clock=0,track=null,sfxCtx=null,editorEpoch=0,job,cutout,slot='asset',flow,cloud=false
  let proposal=null
  const current=()=>p.scenes[at]
  const src=ref=>esc(source(ref)||'')
  const shot=s=>poster(s,esc)
  const isHere=n=>n===editorEpoch && !!$('.desk')
  const saving=new WeakMap()
  function storeDraft(){
    const item=p
    state.projects=[item,...state.projects.filter(x=>x.id!==item.id)]
    if(item.kind==='code'&&(item.storedSource||item.code?.length>120000||saving.has(item))){
      const html=item.code
      if(html===saving.get(item)){
        if(item.storedSource)save('projects',state.projects)
        return
      }
      saving.set(item,html)
      saveSource(item.id,html).then(()=>{
        if(saving.get(item)!==html||!state.projects.includes(item))return
        item.storedSource=true
        save('projects',state.projects)
      }).catch(()=>{
        if(saving.get(item)!==html||!state.projects.includes(item))return
        saving.delete(item)
        item.storedSource=false
        save('projects',state.projects)
      })
      return
    }
    save('projects',state.projects)
  }
  function openProject(id){location.hash='studio/'+id}
  function createCode(code,ratio=state.ratio,name=projectName(code)){
    pause()
    p={id:uid(),kind:'code',name,ratio,code}
    storeDraft();openProject(p.id)
  }
  function saveAs(content,name,mime){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=name
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function leave(){
    editorEpoch++
    pause()
    job?.abort();job=null;flow='';track=null
    surface?.destroy();surface=null
    codeView?.dispose();codeView=null
    cutout=null;proposal=null
    document.body.classList.remove('focus-stage')
  }
  async function create(t,options={}){
    const epoch=editorEpoch
    const next=options.project||upgrade(newProject(t,{ratio:state.ratio,...options},state.brand))
    if(options.voice){
      try {
        next.voiceRef=await put(options.voice.file,next.id)
        next.voiceName=options.voice.name
      }catch{toast('Audio storage unavailable. Try importing from Audio.')}
    }
    if(editorEpoch!==epoch)return
    p=next;storeDraft();openProject(p.id)
  }
  async function render(){
    const id=location.hash.split('/')[1]
    p=state.projects.find(item=>item.id===id)
    if(!p){if(!id)return create(data('goat'),{ratio:'9:16'});location.replace('#projects');return}
    at=pos=0;panel='Scenes';slot='asset';cloud=false
    if(p.kind==='code'||(!p.kind&&p.code?.trim())){
      p.kind='code'
      if(p.storedSource&&typeof p.code!=='string'){
        const requested=p,n=editorEpoch
        main.innerHTML='<div class="dr-wait" role="status">Opening code…</div>'
        const html=await loadSource(id).catch(()=>null)
        if(p!==requested||editorEpoch!==n)return
        if(typeof html!=='string'){
          main.innerHTML='<div class="dr-wait"><section><h2>Code unavailable</h2><p>Could not read this local draft.</p><a href="#projects">My projects</a></section></div>'
          return
        }
        p.code=html
        saving.set(p,html)
      }
      if(p.name==='Code project')p.name=projectName(p.code)
      codeView=codeWorkspace({$,I,esc,state,main,action,ic,toast,time,logo},p,storeDraft,saveAs)
      return
    }
    upgrade(p)
    at=Math.max(0,p.scenes.findIndex(s=>s.key===state.returnScene))
    state.returnScene=null;pos=start(p,at)
    const n=editorEpoch
    main.innerHTML=`
      <div class="studio-top board-top">
        <div class="row">${logo}<a href="#projects" class="to-projects" aria-label="My projects">${I('folder',17)}<span>My projects</span></a></div>
        ${action('rename','<span id="projectTitle">'+esc(p.name)+'</span>'+I('edit',15),'project-title')}
        <div class="row control-group">${icon('undo','undo','Undo')}${icon('redo','redo','Redo')}${icon('history','history','Version history')}${action('export',I('download',17)+'Export','primary')}</div>
      </div>
      <div class="desk" data-panel="Scenes">
        <aside class="director">
          <div class="section-head"><h3><span class="ai-icon">${I('sparkle',18)}</span> Director</h3>${icon('leftSide','side','Hide director')}</div>
          <div class="messages"></div>
          <div class="ask">
            <div class="prompt-shortcuts"></div>
            <form id="askForm">
              <div class="scope"></div>
              <textarea id="instruction" rows="2" maxlength="600" aria-label="Describe a scene edit" placeholder="Describe a change…"></textarea>
              <div class="send-row"><small id="provider">Local tools</small>${action('send',I('send',18),'send','','Send edit')}</div>
            </form></div>
        </aside>
        <section class="playground workarea">
          <div class="stage-mat">
            ${action('leftSide',I('chat'),'reopen-left','','Show director')}
            ${action('rightSide',I('layers'),'reopen-right','','Show panels')}
            <span id="ratio">${I(p.ratio==='9:16'?'phone':p.ratio==='1:1'?'square':'wide',15)} ${p.ratio}</span>
            ${icon('focus','expand','Toggle cinema view')}
            <div id="canvas" class="aspect${p.ratio.replace(':','')}"></div>
          </div>
          <div class="timeline">
            <div class="transport"><span id="sceneCount"></span>
              <div class="row">${icon('previous','left','Previous scene')}${action('play',I('play',17,true),'roundplay','','Play')}${icon('next','right','Next scene')}</div>
              <span id="position"></span>
            </div>
            <input type="range" id="seek" aria-label="Playhead" min="0" step=".01" value="0">
            <div class="tracks"><div class="strip"></div><div class="audio-track"></div></div>
          </div>
        </section>
        <aside class="properties"><div class="panel-tabs"></div><div class="panel-body"></div></aside>
        <div class="mobile-tabs">${[['Director','sparkle'],...tabs].map(([name,key])=>action('panel',I(key,20)+'<span>'+name+'</span>','',name)).join('')}</div>
      </div>`
    surface=player($('#canvas'))
    $('#askForm').onsubmit=e=>{e.preventDefault();send()}
    $('#instruction').onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}
    }
    refresh()
    $('.scene-block.current')?.scrollIntoView({block:'nearest'})
    restore(p).then(()=>{
      if(!isHere(n))return
      setupAudio()
      paint();drawTracks();renderPanel();scope()
    }).catch(()=>toast('Some local media could not be loaded.'))
    discover().then(()=>{if(isHere(n)){provider();if(panel==='Assets')renderPanel()}})
  }
  function provider(){
    $('#provider').innerHTML=features().text?action('engine',cloud?'Azure AI':'Local tools','engine'):features().local?'On-device AI':'Local tools'
  }
  function setupAudio(){
    track?.pause()
    const url=source(p.voiceRef)
    track=url?new Audio(url):null
    if(!track)return
    track.volume=p.volume/100
    const n=editorEpoch,ref=p.voiceRef
    if(!p.peaks)waveform(url).then(values=>{
      if(isHere(n)&&p.voiceRef===ref){p.peaks=values;storeDraft();drawTracks()}
    }).catch(()=>{})
  }
  function historyButtons(){
    $('[data-action=undo]').disabled=!p.history.length
    $('[data-action=redo]').disabled=!p.future.length
  }
  function refresh(){
    at=Math.min(p.scenes.length-1,Math.max(0,at))
    renderPanel();drawTracks();paint();messages();scope();historyButtons()
  }
  function change(desc,ops,opts={}){
    pause()
    const key=opts.focus||current().key
    const n=at
    try{
      if(p.direction)ops=ops.map(o=>o.set?.text!==undefined?{...o,set:syncCounter(p.scenes.find(s=>s.key===o.key),o.set)}:o)
      if(!commit(p,desc,ops,opts))return false
      const index=p.scenes.findIndex(s=>s.key===key)
      at=index<0?Math.min(n,p.scenes.length-1):index
      pos=start(p,at)
      storeDraft()
      if(opts.input){paint();drawTracks();historyButtons();scope()}
      else refresh()
      return true
    }catch(e){toast(e.message);return false}
  }
  function patch(desc,fields,options={}){
    return change(desc,[{key:current().key,set:fields}],options)
  }
  function history(redo,count=1){
    pause()
    const key=current().key, voice=p.voiceRef
    let event
    for(let i=0;i<count;i++)event=travel(p,redo)
    if(!event)return
    at=Math.max(0,p.scenes.findIndex(s=>s.key===key));pos=start(p,at)
    if(voice!==p.voiceRef)setupAudio()
    if(track)track.volume=p.volume/100
    storeDraft();refresh()
    toast((redo?'Redone · ':'Undone · ')+event.description)
  }
  function versionList(){
    modal('Version history',`<p>Local changes · Last 60 edits</p><div class="stylelist">${p.history.slice().reverse().map((entry,i)=>action('restore',I('history',16)+esc(entry.description)+'<small>Undo '+(i+1)+'</small>','restore',i+1)).join('')||'<p>No edits yet.</p>'}</div>`)
  }
  function scope(){
    const s=current()
    $('.scope').innerHTML=`${shot(s)}Scene ${num(at+1)} · ${label(p,at)==='Hook'?'Hook':sec(s.sec)} ${s.locked?I('lock',13):''}`
    $('.prompt-shortcuts').innerHTML=action('hooks',I('sparkle',15)+'3 hooks','pillbtn')+action('hint',I('magic',15)+'Shorten text','pillbtn','Shorten this caption')
    if(s.art==='goat'&&!s.asset&&!s.variant&&at===0)$('.prompt-shortcuts').innerHTML+=action('hint','Mala hata do','pillbtn','Bakre ki mala hata do')
  }
  function messages(){
    const s=$('.messages')
    s.innerHTML=`<div class="welcome"><details class="steps"><summary>${I('check',16)} ${p.scenes.length} scenes · ${fmt(total(p))} ${I('down',15)}</summary>
        ${p.direction?`<div>${I('check',15)} Initial cut · ${esc(p.direction.engine)}</div>
        <div>${I('check',15)} ${esc(p.direction.timing)}</div>
        <div>${I('check',15)} ${p.direction.checks} frames checked before editing</div>`:`<div>${I('check',15)} Split the storyboard</div>
        <div>${I('check',15)} Set scene timings</div>
        <div>${I('check',15)} Linked the visuals</div>
        <div>${I('check',15)} Built the preview</div>`}
      </details>
      ${p.direction?action('editMemory',I('history',14)+' Project memory · '+(p.memory?'On':'Off'),'rp-editor-memory'):''}
      <small>${p.messages.length?'':p.direction?'Try “Scene 2 slow reveal”':'Try “Scene 2 zoom in”'}</small></div>`
      +p.messages.map(m=>`<div class="chat-line ${m.user?'mine':'reply'}">${m.user?'':'<div class="byline">'+I('sparkle',15)+' Director</div>'}${esc(m.text)}${m.action?action(m.action,esc(m.label),'outline full',m.value||''):''}</div>`).join('')
      +(flow?`<div class="chat-line reply" role="status">${esc(flow)} ${action('cancel',I('close',14)+'Cancel','textbtn')}</div>`:'')
    if(p.messages.length||flow)s.scrollTop=s.scrollHeight
  }
  function say(text,extra={}){
    p.messages.push({text,...extra})
    p.messages=p.messages.slice(-24)
    storeDraft();messages()
  }
  function paint(showPoster=true){
    const duration=total(p),s=current()
    const local=pos-start(p,at)
    // When parked at an edit boundary show the selected scene, not its predecessor.
    const still=showPoster&&!frame&&local<.001&&s.fx?Math.min(.98,s.sec*.55):local
    surface.draw(p,at,still)
    $('#position').textContent=fmt(pos)+' / '+fmt(duration)
    $('#sceneCount').textContent='Scene '+num(at+1)+' / '+num(p.scenes.length)
    const seek=$('#seek');seek.max=duration;seek.value=pos
    seek.style.setProperty('--progress',100*pos/duration+'%')
  }
  function drawTracks(){
    const stripOffset=$('.strip').scrollLeft
    $('.strip').innerHTML=p.scenes.map((s,i)=>`<button class="segment ${i===at?'current':''}" style="flex:${s.sec}" data-action="scene" data-val="${i}" aria-label="Go to scene ${i+1}">${shot(s)}<b>${num(i+1)} ${s.locked?' · Locked':''}</b></button>`).join('')
    $('.strip').scrollLeft=stripOffset
    $('.audio-track').innerHTML=action('panel',I('sound',15)+(p.voiceRef?`<span class="wave" title="${esc(p.voiceName)}">${p.peaks?p.peaks.map(v=>'<i style="height:'+Math.max(6,v)+'%"></i>').join(''):esc(p.voiceName)}</span>`:'Add voiceover'),'','Audio')
  }
  function seek(n,manual=false,poster=false){
    if(manual)pause()
    const prior=pos,priorIndex=at
    pos=Math.max(0,Math.min(total(p),n))
    let i=0,sum=0
    while(i<p.scenes.length-1&&sum+p.scenes[i].sec<=pos+.00001)sum+=p.scenes[i++].sec
    const next=p.scenes[i]
    if(!manual&&p.sfx&&sfxCtx&&cueCrossed(next,priorIndex===i?prior-sum:-1,pos-sum))playSFX(sfxCtx,next.fx?.cue,next.fx?.volume)
    if(i!==at){
      at=i;scope()
      $$('.segment').forEach((b,k)=>b.classList.toggle('current',k===i))
      if(panel==='Scenes'&&!manual&&!$('#sceneFind')?.value){
        const list=$$('.scene-block')
        list.forEach((b,k)=>b.classList.toggle('current',k===i))
        const quick=$('.quick')
        if(quick)list[i]?.append(quick)
        else renderPanel()
      }else if(panel!=='Audio'&&panel!=='Code'&&panel!=='Director')renderPanel()
      $('.scene-block.current')?.scrollIntoView({block:'nearest',inline:'nearest'})
      $('.segment.current')?.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    paint(poster)
  }
  const $$=selector=>[...document.querySelectorAll(selector)]
  function jump(i){
    i=Math.min(p.scenes.length-1,Math.max(0,i))
    seek(start(p,i),true,true)
  }
  function playButton(on){
    const b=$('.roundplay');if(!b)return
    b.innerHTML=I(on?'pause':'play',17,true)
    b.title=on?'Pause':'Play';b.setAttribute('aria-label',b.title)
  }
  function pause(){
    if(codeView)return codeView.pause()
    cancelAnimationFrame(frame);frame=0;track?.pause();playButton(false)
  }
  function tick(now){
    const elapsed=track&&!track.paused&&!track.ended?track.currentTime:(now-clock)/1000
    if(track&&!track.paused)clock=now-track.currentTime*1000
    seek(elapsed)
    if(pos>=total(p))pause()
    else frame=requestAnimationFrame(tick)
  }
  function play(){
    if(codeView)return codeView.play()
    if(frame)return pause()
    if(pos>=total(p))seek(0,true)
    if(p.sfx&&window.AudioContext){sfxCtx??=new AudioContext();sfxCtx.resume();if(pos-start(p,at)<.001&&cueCrossed(current(),-1,0))playSFX(sfxCtx,current().fx?.cue,current().fx?.volume)}
    if(track&&!(pos>=track.duration)){
      track.currentTime=pos;track.play().catch(()=>toast('Could not play the voiceover.'))
    }
    clock=performance.now()-pos*1000
    playButton(true);frame=requestAnimationFrame(tick)
  }

  function openPanel(name){
    pause()
    if(name==='Assets'&&panel!=='Assets')slot='asset'
    $('.desk').classList.remove('hide-right','hide-left')
    panel=name
    if(name==='Director'&&!mobile())panel='Scenes'
    renderPanel()
    if(name==='Director'){$('#instruction').focus({preventScroll:true});$('.messages').scrollTop=$('.messages').scrollHeight}
  }
  function sceneCards(){
    let offset=0
    return `<div class="row heading"><h3>Storyboard <small>${p.scenes.length}</small></h3>${icon('addScene','plus','Add scene')}</div>
      ${p.scenes.length>5?'<input type="search" id="sceneFind" aria-label="Find a scene" placeholder="Search captions or #12">':''}
      <div id="sceneList">${p.scenes.map((s,i)=>{
        const timestamp=stamp(offset);offset+=s.sec
        return `<article class="scene-block ${s.locked?'locked':''} ${i===at?'current':''}">
          <button class="shot" data-action="scene" data-val="${i}">
            ${shot(s)}
            <span><small>${s.direction?num(i+1)+' · '+esc(s.direction.intent):label(p,i)} · ${timestamp} – ${stamp(offset)}</small><b>${esc(s.text)||(s.direction?.intent==='Pause'?'Silent gap':'Untitled')}</b></span>
          </button>
          <div class="scene-actions">
            ${icon('lock',s.locked?'lock':'unlock',(s.locked?'Unlock':'Lock')+' scene '+(i+1),i)}
            ${icon('more','more','Options for scene '+(i+1),i)}
          </div>
          ${at===i&&!s.locked?`<div class="quick">${action('motionLab',I('layers',14)+'Motion','', '', 'Motion Lab')}${action('panel',I('image',14)+'Replace','','Assets')}${action('panel',I('tune',14)+'Adjust','','Adjust')}</div>`:''}
        </article>`
      }).join('')}</div>
      ${action('addScene',I('plus',16)+'Add scene','outline full')}`
  }
  function assetsPanel(){
    const s=current()
    const parts=layerRefs(s)
    if(slot.startsWith('part')&&!parts[Number(slot.slice(4))])slot='asset'
    const active=slot==='asset'?visual(s):slot==='overlay'?s.overlay:parts[Number(slot.slice(4))]
    const list=[...p.assets,...Object.entries(props).map(([name,ref])=>({name,ref})),...extras.map((a,i)=>({ref:catalog(a),name:['Empty wallet','Voter','Assembly'][i]})),...art.map(a=>({ref:file(a),name:a})),...(s.art==='goat'?[{name:'Goat · No garland',ref:'assets/plain-goat.webp'}]:[]),
      ...[0,1,2].flatMap(j=>library.map(t=>({ref:catalog(t.id,j),name:t.name+' '+(j+1)})))]
    return `<div class="row heading"><h3>Assets</h3>${action('cutout',I('cut',15)+'Cutout','tiny')}</div>
      <div class="layer-choice">${action('slot','Background',slot==='asset'?'current':'','asset')}${action('slot','Overlay',slot==='overlay'?'current':'','overlay')}</div>
      ${parts.length?'<div class="src-parts">'+parts.map((ref,i)=>action('slot','<img alt="" src="'+src(ref)+'"> '+(s.fx.action==='Balance'?['Left pan','Right pan'][i]:s.fx.action==='Seats'?'Seat':s.fx.action==='Salute'?'Cannon':'Chair'),slot==='part'+i?'current':'','part'+i)).join('')+'</div>':''}
      ${slot==='overlay'&&s.overlay?`<div class="split"><label>Size %<input id="scale" type="number" min="10" max="150" value="${s.scale||(s.fx?74:75)}"></label><label>Top %<input id="y" type="number" min="5" max="95" value="${s.y||(s.fx?51:43)}"></label></div>${action('dropProp','Remove overlay','textbtn')}`:''}
      <div class="asset-tools">${action('uploadImage',I('upload',16)+'Upload','outline')}${action('prompt',I('sparkle',16)+'AI image','outline')}</div>
      ${features().image&&slot==='asset'&&p.scenes.length>1?action('batchDialog',I('sparkle',14)+'Generate for multiple scenes','textbtn full'):''}
      <div class="asset-grid">${list.map(a=>action('asset',`<img loading="lazy" src="${src(a.ref)}" alt="${esc(a.name)}">`,active===a.ref?'chosen':'',a.ref,a.name)).join('')}</div>`
  }
  function adjustPanel(){
    const s=current()
    return `${action('panel',I('left',16)+'All scenes','textbtn','Scenes')}<h3>Scene ${num(at+1)}</h3>
      ${action('motionLab',I('layers',16)+'Motion Lab','outline full')}
      <label>On-screen text<textarea id="line" rows="3">${esc(s.text)}</textarea></label>
      <div class="split"><label>Motion<select id="motion">${options(motions,s.motion)}</select></label><label>Time (s)<input id="duration" type="number" value="${s.sec}" step="0.1" min="0.5" max="3600"></label></div>
      <div class="divider"></div>${switches('captions','Captions',s.captions??p.captions)}
      <label>Type style<select id="captionStyle">${options(presets,s.captionStyle||p.captionStyle)}</select></label>
      <label>Font<select id="font">${options(fonts,s.font||p.brand.font)}</select></label>
      <label class="row heading">Accent<input id="color" type="color" value="${esc(s.color||p.brand.color)}"></label>
      ${action('panel',I('image',16)+'Change visual','outline full','Assets')}`
  }
  function audioPanel(){
    return `<h3>Voiceover</h3><div class="voice-card">${I('sound',30)}<b>${esc(p.voiceName||'Add your narration')}</b>
      <small>${track?'Stored on this device':'MP3, WAV or M4A'}</small>
      ${action('voice',I('upload',16)+(track?'Replace audio':'Import audio'),'outline full')}
      ${track?action('dropVoice','Remove voiceover','textbtn full'):''}</div>
      <label>Voice volume <span id="percent">${p.volume}%</span><input type="range" id="volume" value="${p.volume}" min="0" max="100"></label>
      ${action('sync',I('clock',16)+'Match narration length','outline full')}
      <small>Scales unlocked scene durations to fit the audio.</small>
      <div class="divider"></div>${switches('sfx','Scene sound effects',p.sfx)}
`
  }
  function renderPanel(){
    const body=$('.panel-body')
    if(!body)return
    $('.desk').dataset.panel=panel
    $('.mobile-tabs button')?.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.val===(panel==='Adjust'?'Scenes':panel)))
    $('.panel-tabs').innerHTML=tabs.map(([name])=>action('panel',name,name===(panel==='Adjust'?'Scenes':panel)?'current':'',name)).join('')+icon('rightSide','side','Hide panels')
    const prev=body.dataset.panel===panel?body.scrollTop:0
    body.dataset.panel=panel
    if(panel==='Code'){
      sourcePanel(body,p,{I,toast,edit:code=>createCode(code,p.ratio,p.name+' · Code'),scene:actions.sceneJSON})
      return
    }
    body.innerHTML=current().locked&&['Assets','Adjust'].includes(panel)?
      `<div class="protected">${I('lock',28)}<h3>Scene ${at+1} is locked</h3>${action('lock','Unlock scene','outline full',at)}</div>`:
      panel==='Assets'?assetsPanel():panel==='Audio'?audioPanel():panel==='Adjust'?adjustPanel():sceneCards()
    body.scrollTop=prev
  }
  function more(v){
    jump(+v)
    const s=current()
    modal('Scene '+num(at+1),`<div class="stylelist">
      ${action('lock',I(s.locked?'unlock':'lock')+(s.locked?'Unlock':'Lock')+' scene','',at)}
      ${s.locked?'':action('regenerate',I('sparkle')+'Try a different visual')+
      action('duplicate',I('copy')+'Duplicate scene')+
      (at?action('move',I('up')+'Move earlier','',-1):'')+
      (at<p.scenes.length-1?action('move',I('down')+'Move later','',1):'')+
      (p.scenes.length>1?action('remove',I('trash')+'Delete scene'):'')}
      </div>`)
  }
  function insert(copy=false){
    close()
    const key=uid(),s=current()
    const add=copy?{...s,key,locked:false}:{key,text:'A new scene',art:s.art.startsWith('m-')?'m-alps':s.art,variant:0,sec:4,motion:'Push in',fx:{plate:'Photo',type:'Word rise',cue:'Whoosh'},locked:false}
    panel='Scenes'
    change(copy?'Duplicate scene':'New scene',[{add,to:at+1}],{focus:key})
    $('.scene-block.current')?.scrollIntoView({block:'nearest'})
  }
  function hooks(){
    const s=p.scenes[0]
    if(s.locked)return toast('Unlock the hook first.')
    if(s.direction){
      if(!s.text)return toast('The first scene is a silent gap. Choose a speaking scene in Motion Lab.')
      const list=variants(s)
      return modal('Choose an opening','<p>Change only the first shot. Keep your words and timing.</p><div class="dr-looks">'+list.map((v,i)=>action('shotHook',shot({...s,...v.fields})+'<span>'+(i?v.name:'Current')+'</span>',i?'':'chosen',i)).join('')+'</div>')
    }
    const alt=sampleHooks[p.sample]||['Look closer. '+s.text,'Here’s the twist. '+s.text]
    const lines=[s.text,...[...alt,...(p.sample?[data(p.sample).lines[0]]:[])].filter(x=>x!==s.text).slice(0,2)]
    modal('Choose an opening',`<p>Only the text in your first scene changes.</p><div class="stylelist">${lines.map((line,i)=>action('setHook',`<span class="hooknum">0${i+1}</span>${esc(line)}`,'hook',line)).join('')}</div>`)
  }
  function asset(ref){
    if(!ref)return
    const name=p.assets.find(a=>a.ref===ref)?.name||ref.split('/').pop()
    return patch('Replace '+(slot==='asset'?'image':slot==='overlay'?'overlay':'object'),{[slot]:ref,...(slot==='asset'?{assetName:name,...(current().fx?{fx:{...current().fx,plate:'Photo'}}:{})}:{})})
  }
  function assetBackground(name){
    patch('Alternate visual',{asset:file(name),assetName:name,fx:{...current().fx,plate:'Photo'}})
  }
  function regenerate(){
    close()
    if(current().locked)return toast('Unlock the scene first.')
    const s=current()
    const variant=((s.variant||0)+1)%3
    if(s.art.startsWith('d-')||s.art==='plain-goat'){
      const choices=s.art==='d-wallet'?['d-wallet','coin-1','coin-2']:s.art==='plain-goat'?['plain-goat','goat','goat-1']:['d-vote','goat-2','d-assembly']
      const index=choices.map(a=>catalog(a)).indexOf(visual(s))
      const name=choices[(index+1)%choices.length]
      return patch('Alternate visual',{asset:catalog(name),assetName:name,fx:{...s.fx,plate:'Photo'}})
    }
    if(s.art.startsWith('m-')){
      const photos=art.slice(4)
      assetBackground(photos[(photos.indexOf((s.asset||visual(s)).split('m-').pop().split('.')[0])+1)%photos.length])
      return
    }
    patch('Alternate visual',{asset:null,assetName:null,variant,...(s.fx?{fx:{...s.fx,plate:'Photo'}}:{})})
    toast('Switched to a library variation')
  }
  async function ingest(files,kind='Upload'){
    const n=editorEpoch,proj=p,id=current().key,dest=slot,revision=p.revision
    const entries=[]
    for(const file of files){
      if(!file.type.startsWith('image/'))continue
      const ref=await put(file,proj.id)
      entries.push({name:file.name||kind,ref,kind})
    }
    if(!isHere(n)||!entries.length)return
    proj.assets.unshift(...entries)
    storeDraft()
    if(id===current().key&&slot===dest&&!current().locked&&p.revision===revision)asset(entries[0].ref)
    else renderPanel()
  }
  $('#image').onchange=async e=>{
    const files=[...e.target.files];e.target.value=''
    try{await ingest(files)}catch{toast('Could not store the image. Check available device space.')}
  }
  async function cut(custom){
    cutout=null
    const s=codeView?{}:current()
    const ref=custom||(slot==='asset'?visual(s):slot==='overlay'?s.overlay||visual(s):layerRefs(s)[Number(slot.slice(4))])
    const n=editorEpoch
    const alive=()=>editorEpoch===n&&(codeView||isHere(n))
    modal('Cutout studio',`<p>Remove white or near-white backgrounds. Your original image stays unchanged.</p>
      ${action('cutFile',I('upload',16)+'Choose a different photo','outline full')}<input id="cutFile" type="file" hidden accept="image/png,image/jpeg,image/webp">
      <div id="cutPreview">Opening image…</div><label>Tolerance <input type="range" id="tolerance" min="12" max="185" value="45"></label>
      ${switches('edges','Only remove connected edges',true)}
      ${codeView?'':action('useCut',slot.startsWith('part')?'Use as object':'Use as overlay','primary full')}${action('downloadCut',I('download',16)+'Save transparent PNG','outline full')}`)
    try{
      const preview=$('#cutPreview')
      $('#cutFile').onchange=async event=>{
        const file=event.target.files[0]
        if(!file)return
        try{
          if(codeView){const u=URL.createObjectURL(file);try{await cut(u)}finally{URL.revokeObjectURL(u)};return}
          const ref=await put(file,p.id)
          if(!isHere(n)||!preview.isConnected)return
          p.assets.unshift({name:file.name,ref,kind:'Upload'})
          storeDraft();renderPanel();cut(ref)
        }catch{toast('Could not load this photo.')}
      }
      const image=await pixels(source(ref))
      if(!alive()||!preview.isConnected)return
      cutout=image
      $('#cutPreview').replaceChildren(cutout.canvas)
      cutout.apply(45,true)
    }catch{close();toast('Unable to open image. Upload a PNG or JPG.')}
  }
  function prompt(){
    modal('Scene image',`<label>Image prompt<textarea id="imagePrompt" rows="5">${esc(promptFor(p,current()))}</textarea></label>
      ${action('copyPrompt',I('copy',16)+'Copy prompt','outline full')}
      ${features().image?'<p class="progress-note">One Azure image request. Provider charges may apply.</p>'+action('generateImage',I('sparkle',16)+'Generate one image','primary full'):'<p class="notice">Pro generation is offline. Copy the prompt and upload your own image.</p>'}
      ${action('uploadImage',I('upload',16)+'Upload replacement','outline full')}`)
  }
  async function useVoice(voice){
    pause()
    const n=editorEpoch
    try{
      const ref=await put(voice.file,p.id)
      if(!isHere(n))return
      change('Import voiceover',[{meta:{voiceRef:ref,voiceName:voice.name,peaks:null}}])
      setupAudio();openPanel('Audio')
    }catch{toast('Audio could not be saved. Check device storage.')}
  }
  function sync(){
    if(!Number.isFinite(track?.duration))return toast('Import audio and wait until it loads.')
    const free=p.scenes.filter(s=>!s.locked)
    const length=track.duration-p.scenes.filter(s=>s.locked).reduce((v,s)=>v+s.sec,0)
    if(!free.length||length<.5*free.length)return toast('Not enough time for the unlocked scenes.')
    const durations=distribute(length,free.map(s=>s.text))
    change('Fit voiceover',free.map((s,i)=>({key:s.key,set:{sec:durations[i]}})))
    jump(0);toast('Timings matched to narration length')
  }

  function reviewChange(key,revision,fields){
    const rows=Object.entries(fields).filter(([k])=>k!=='prompt').map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')
    proposal={key,revision,fields}
    modal('Review scene '+num(at+1),'<p>Only the fields shown below will change.</p><dl class="review-summary">'+rows+'</dl>'+action('accept','Apply changes','primary full')+action('close','Keep current version','outline full'))
  }
  function accept(){
    close()
    const change=proposal
    proposal=null
    if(!change||change.key!==current().key||change.revision!==p.revision)return toast('This draft has changed. Ask again to refresh the suggestion.')
    if(patch('Director suggestion',change.fields))say('Updated scene '+(at+1)+'. Use Undo to restore the previous version.')
  }
  async function send(value){
    pause()
    const field=$('#instruction')
    const input=(value||field.value).trim()
    if(!input||job)return
    field.value=''
    say(input,{user:true})
    if(/^undo$/i.test(input)){if(!p.history.length)return say('Nothing to undo.');history(false);return say('Restored the last version.')}
    if(/^redo$/i.test(input)){if(!p.future.length)return say('Nothing to redo.');history(true);return say('Reapplied the edit.')}
    const index=targetIndex(p,at,input)
    if(!p.scenes[index])return say('There are '+p.scenes.length+' scenes in this reel. Pick one of them.')
    jump(index)
    const s=current()
    if(s.locked)return say('Scene '+(index+1)+' is locked. Unlock it to continue.',{action:'unlockKey',value:s.key,label:'Unlock scene'})
    if(/\bhooks?\b/i.test(input)&&/3|three|option|suggest|ideas/i.test(input))return hooks()
    const motionEdit=localDirection(s,input)
    if(motionEdit){
      if(!at&&motionEdit.fx.cut!==s.fx.cut)return say('The first shot has no incoming transition. Try a later scene.')
      const changed=patch('Adjust motion',motionEdit)
      return say(changed?'Updated motion in scene '+(index+1)+'. Your words and timing are unchanged.':'This shot already uses those settings.')
    }
    if(/mala|garland|माला/i.test(input)&&/hata|ht[aao]|without|remove|हटा/i.test(input)&&s.art==='goat'&&!s.variant&&!s.asset){
      patch('Use goat without garland',{asset:'assets/plain-goat.webp',assetName:'Goat without garland'})
      return say('Used the no-garland photo from the library in scene '+(at+1)+'. Motion and timing are unchanged.')
    }
    if(/\b(visual|photo|image|picture|background|tasveer|mala|garland|regenerate)\b|(?:bakr[aie]|goat|बकर).*?(?:real|change|replace|हटा|badal)/i.test(input)&&!/caption|text|title|likh|line/i.test(input)){
      slot='asset'
      if(/alternate|variation|next visual/i.test(input)){regenerate();return say('Switched to another library image for scene '+(at+1)+'.')}
      patch('Edit image prompt',{prompt:promptFor(p,s)+' '+input})
      return say(features().image?'Review this image prompt before generating.':'Image generation is offline. I prepared a prompt for scene '+(at+1)+'. You can also pick a replacement in Assets.',{action:'promptFor',label:'Review image prompt',value:s.key})
    }
    const n=editorEpoch,revision=p.revision
    const token=new AbortController()
    job=token
    flow='Editing scene '+num(index+1)+'…'
    messages()
    try{
      const fields=await suggest(p,s,input,token.signal,cloud)
      if(!isHere(n)||token.signal.aborted)return
      if(p.revision!==revision||current().key!==s.key)return say('The scene changed while I was working. Try again on the new version.')
      if(!Object.keys(parseLocal(input,s)).length)return reviewChange(s.key,revision,fields)
      if(patch('Director · scene '+(index+1),fields)){
        say('Updated '+Object.keys(fields).filter(k=>k!=='prompt').join(', ')+' in scene '+(index+1)+'. Other scenes are unchanged.')
      }else say('That setting is already in place.')
    }catch(e){if(isHere(n)&&!token.signal.aborted)say(e.message)}
    finally{if(job===token){job=null;flow='';messages()}}
  }
  function batchDialog(){
    pause()
    const candidates=p.scenes.filter(s=>!s.locked&&!s.asset&&(!s.fx?.plate||s.fx.plate==='Photo')&&s.text.trim())
    if(!candidates.length)return toast('Every scene has a custom image, an empty caption or a lock.')
    const count=Math.min(candidates.length,features().remainingImages)
    if(!count)return toast('No image requests left.')
    const list=candidates.slice(0,count)
    modal('Generate scene images','<p>Only unlocked scenes with template backgrounds are included. Review each prompt before starting.</p><div class="review-lines">'+list.map(s=>'<label><small>Scene '+num(p.scenes.indexOf(s)+1)+'</small><textarea maxlength="2500">'+esc(promptFor(p,s))+'</textarea></label>').join('')+'</div><p class="progress-note">Up to '+count+' Azure image requests. Leave a prompt empty to skip it. Your provider may charge for each request.</p><button id="startBatch" class="primary full">Generate up to '+count+' images</button>')
    $('#startBatch').onclick=()=>{
      const jobs=[...document.querySelectorAll('.review-lines textarea')].map((el,i)=>({key:list[i].key,prompt:el.value.trim()})).filter(j=>j.prompt)
      if(!jobs.length)return toast('Enter at least one prompt.')
      batch(jobs)
    }
  }
  async function batch(jobs){
    if(job)return
    close();openPanel('Director')
    const n=editorEpoch,token=new AbortController(),pending=[]
    let revision=p.revision
    job=token
    try{
      for(const [index,item] of jobs.entries()){
        if(p.revision!==revision)break
        flow='Generating image '+(index+1)+' of '+jobs.length+'…'
        messages()
        const blob=await generateImage(item.prompt,p.ratio,token.signal)
        if(!isHere(n)||token.signal.aborted)return
        const ref=await put(blob,p.id)
        if(!isHere(n))return
        p.assets.unshift({ref,name:'Generated image '+(index+1),kind:'AI'})
        storeDraft()
        pending.push({key:item.key,set:{asset:ref,assetName:'Generated image',prompt:item.prompt}})
        if(token.signal.aborted)return
      }
      if(revision===p.revision&&pending.length&&change('Generate scene images',pending)){
        say('Replaced '+pending.length+' backgrounds. Undo restores them together.')
      }else say('The reel changed. Completed images are saved in Assets.')
    }catch(e){
      if(isHere(n)&&!token.signal.aborted)say(e.message+' Completed images are in Assets.')
    }finally{
      if(job===token){job=null;flow='';messages();renderPanel()}
      if(isHere(n))discover().then(()=>{if(isHere(n)){provider();if(panel==='Assets')renderPanel()}})
    }
  }

  async function gen(){
    const text=$('#imagePrompt').value.trim()
    if(!text||job)return
    close()
    const n=editorEpoch,token=new AbortController(),id=current().key,revision=p.revision,layer=slot
    job=token;flow='Generating one image…'
    openPanel('Director');messages()
    try{
      const blob=await generateImage(text,p.ratio,token.signal)
      if(!isHere(n)||token.signal.aborted)return
      const ref=await put(blob,p.id)
      if(!isHere(n)||token.signal.aborted)return
      p.assets.unshift({ref,name:'Generated image',kind:'AI'})
      const apply=current().key===id&&revision===p.revision&&layer===slot&&!current().locked
      if(apply)asset(ref)
      say(apply?'Replaced one image. Undo restores the previous visual.':'Saved the new image in Assets. The scene has changed, so it was left alone.')
    }catch(e){if(isHere(n)&&!token.signal.aborted)say(e.message)}
    finally{
      if(job===token){job=null;flow='';messages()}
      if(isHere(n))discover().then(()=>{if(isHere(n)){provider();if(panel==='Assets')renderPanel()}})
    }
  }
  async function html(){
    pause()
    const n=editorEpoch
    modal('Preparing HTML','<p>Embedding the scene visuals, fonts and audio…</p>')
    try{
      const output=await standalone(structuredClone(p))
      if(!isHere(n))return
      close();saveAs(output,'ReelCraft.html','text/html')
    }catch(e){close();toast(e.message)}
  }
  function exportDialog(){
    modal('Export reel',`<div class="order"><b>${p.ratio} · ${fmt(total(p))}</b><small>${p.scenes.length} scenes</small></div>
    <p>Includes visuals, fonts and audio.</p>
    ${action('html',I('download',16)+'Download standalone HTML','primary full')}
    ${action('download',I('script',16)+'Download storyboard JSON','outline full')}
    <small class="export-note">JSON references local media. MP4 export is unavailable.</small>`)
  }
  function input(el){
    if(codeView)return codeView.input(el)
    const {id,value}=el
    if(id==='sceneFind'){
      const q=value.trim().toLowerCase()
      $$('.scene-block').forEach((card,i)=>card.hidden=!(q.startsWith('#')?i+1===+q.slice(1):p.scenes[i].text.toLowerCase().includes(q)))
      return
    }
    if(id==='seek')return seek(+value,true)
    if(id==='tolerance'||id==='edges'){cutout?.apply(+$('#tolerance').value,$('#edges').checked);return}
    if(id==='volume'||id==='sfx'){
      const item=id==='volume'?+value:el.checked
      change('Audio settings',[{meta:{[id]:item}}],{input:true,merge:id})
      if(id==='volume'){$('#percent').textContent=value+'%';if(track)track.volume=value/100}
      return
    }
    if(!['line','duration','motion','imagePrompt','captions','captionStyle','font','color','scale','y'].includes(id))return
    if(!el.validity.valid||(!value&&el.type==='number'))return
    const k=({line:'text',duration:'sec',imagePrompt:'prompt'})[id]||id
    const next=el.type==='number'?+value:el.type==='checkbox'?el.checked:value
    patch('Edit '+k,{[k]:next,...(k==='text'?{prompt:''}:{})},{input:true,merge:current().key+k})
  }
  function cancel(){job?.abort();job=null;flow='';if($('.messages'))messages()}
  function editMemory(){
    const info=p.memory||memoryOf(p,'')
    modal('Project memory','<p>'+esc(info.style)+' · '+esc(info.palette)+' · '+p.scenes.length+' shots</p>'+
      '<label>Creative preferences<input id="directionNote" type="text" maxlength="240" placeholder="e.g. warm tones and dry humour" value="'+esc(info.note)+'"></label>'+
      '<p>Stored with this draft. Assisted edits can use the selected shot and these preferences. Turning memory off removes the note and keeps your edits.</p>'+
      action('saveMemory',p.memory?'Save preferences':'Enable memory','primary full')+
      (p.memory?action('clearMemory','Turn off & clear note','outline full'):''))
  }
  const actions={
    editMemory,
    saveMemory:()=>{p.memory=memoryOf(p,$('#directionNote').value);close();storeDraft();messages()},
    clearMemory:()=>{if(job)job.abort();delete p.memory;close();storeDraft();messages();toast('Memory off for this draft')},
    codeCut:()=>{
      const load=document.createElement('input')
      load.type='file';load.accept='image/jpeg,image/png,image/webp'
      load.onchange=async()=>{
        if(!load.files.length||!codeView)return
        const ref=URL.createObjectURL(load.files[0])
        try{await cut(ref)}finally{URL.revokeObjectURL(ref)}
      }
      load.click()
    },
    fullCode:()=>{
      const on=$('.coding').classList.toggle('show-source')
      $('[data-action=fullCode]').setAttribute('aria-label',on?'Show preview':'Expand editor')
    },
    motionLab:()=>{pause();if(!current().locked)location.hash='motion/'+p.id+'/'+current().key},
    openProject,play,panel:openPanel,scene:v=>jump(+v),previous:()=>jump(at-1),next:()=>jump(at+1),
    undo:()=>history(false),redo:()=>history(true),history:versionList,restore:v=>{close();history(false,+v)},
    leftSide:()=>$('.desk').classList.toggle('hide-left'),rightSide:()=>$('.desk').classList.toggle('hide-right'),
    focus:()=>document.body.classList.toggle('focus-stage'),
    rename:()=>modal('Project name',`<label>Name<input id="newName" value="${esc(p.name)}" maxlength="90"></label>${action('saveName','Save name','primary full')}`),
    saveName:()=>{p.name=$('#newName').value.trim()||p.name;$('#projectTitle').textContent=p.name;close();storeDraft()},
    unlockKey:key=>{const i=p.scenes.findIndex(s=>s.key===key);if(i<0)return toast('Scene no longer exists.');jump(i);if(current().locked)actions.lock(i)},
    lock:v=>{close();const s=p.scenes[+v];if(s)change(s.locked?'Unlock scene':'Lock scene',[{key:s.key,set:{locked:!s.locked}}],{allowLock:true})},
    addScene:()=>insert(),duplicate:()=>insert(true),remove:()=>{close();change('Delete scene',[{key:current().key,remove:true}])},
    move:v=>{close();change('Move scene',[{key:current().key,to:at+(+v)}])},more,regenerate,
    shotHook:v=>{close();jump(0);if(+v)patch('Change opening shot',variants(current())[+v].fields)},
    hooks,setHook:v=>{close();jump(0);patch('Switch hook',{text:v,prompt:''})},
    slot:v=>{slot=v;renderPanel()},dropProp:()=>patch('Remove overlay',{overlay:null}),
    asset,uploadImage:()=>{close();$('#image').click()},cutout:()=>cut(),cutFile:()=>$('#cutFile').click(),
    useCut:async()=>{if(!cutout)return;try{const image=await png(cutout.canvas);if(!slot.startsWith('part'))slot='overlay';close();await ingest([image],'Cutout')}catch{toast('Could not store this cutout. Try Save transparent PNG.')}},
    downloadCut:async()=>{if(cutout)saveAs(await png(cutout.canvas),'cutout.png','image/png')},
    prompt,batchDialog,promptFor:key=>{const i=p.scenes.findIndex(s=>s.key===key);if(i<0)return toast('Scene no longer exists.');jump(i);slot='asset';if(current().locked)return toast('Unlock this scene first.');prompt()},
    copyPrompt:async()=>{try{await navigator.clipboard.writeText($('#imagePrompt').value);$('#imagePrompt').select();$('.modal-head h2').textContent='Prompt copied'}catch{$('#imagePrompt').select()}},
    accept,send:()=>send(),hint:v=>send(v),cancel,generateImage:gen,engine:()=>{cloud=!cloud;provider();toast(cloud?'Azure on · Selected shot and enabled preferences':'Local edits only')},
    sync,dropVoice:()=>{change('Remove narration',[{meta:{voiceRef:null,voiceName:null,peaks:null}}]);setupAudio();renderPanel()},
    export:exportDialog,html,download:()=>{const {history,future,messages,memory,...out}=p;saveAs(JSON.stringify(out,null,2),'storyboard.json','application/json');close()},
    sceneJSON:()=>modal('Scene data','<textarea class="mono" readonly rows="13">'+esc(JSON.stringify(current(),null,2))+'</textarea>'),
    runCode:()=>codeView?.run(),
    restartCode:()=>codeView?.replay(),attachCodeImages:()=>$('#codeFiles').click(),
    saveCode:()=>codeView?.download()
  }
  document.addEventListener('keydown',e=>{
    if(!$('.desk')||$('dialog[open]')||e.target.closest('textarea,input,select'))return
    if(e.key==='Escape')document.body.classList.remove('focus-stage')
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(e.shiftKey)}
  })
  return {actions,input,create,createCode,render,pause,leave,useVoice}
}

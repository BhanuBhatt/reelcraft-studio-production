import { codeWorkspace } from './code-workspace.js'
import { projectName } from './code-player.js'
import { sampleHooks } from './library.js'
// This design review uses only browser state. Remote generation and rendering stay disconnected.
export function workspace({$,I,esc,state,main,data,library,modal,close,action,ic,toast,time,save,logo}){
  let codeView=null
  let p,at=0,pos=0,panel='Scene',frame=0,audio=null,clock=0
  const uuid=()=>crypto.randomUUID()
  const total=()=>p.scenes.reduce((v,s)=>v+s.sec,0)
  const offset=i=>p.scenes.slice(0,i).reduce((v,s)=>v+s.sec,0)
  const scene=()=>p.scenes[at]
  const image=s=>state.media[s.key]||(s.variant?'assets/'+s.art+'-'+s.variant+'.webp':data(s.art).src)
  const picked=(arr,value)=>arr.map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('')
  const switcher=(id,name,on)=>`<label class="row toggle">${name}<input type="checkbox" id="${id}" ${on?'checked':''}></label>`
  const voice=()=>state.media[p.id]
  function storeDraft(){
    state.projects=[p,...state.projects.filter(x=>x.id!==p.id)]
    save('projects',state.projects)
  }
  function openProject(id){
    location.hash='studio/'+id
  }
  function createCode(code){
    p={id:uuid(),kind:'code',name:projectName(code),ratio:state.ratio,code}
    storeDraft();openProject(p.id)
  }
  function launchCode(){
    codeView=codeWorkspace({$,I,esc,state,main,action,ic,toast,time,logo},p,storeDraft,saveAs)
  }
  function leave(){
    pause()
    codeView?.dispose()
    codeView=null
    audio=null
  }
  function create(t,{name=t.name,lines=t.lines,ratio=state.ratio,length=t.length,voice=null}={}){
    const groups=lines.length>15?Array.from({length:15},(_,i)=>lines.slice(Math.floor(i*lines.length/15),Math.floor((i+1)*lines.length/15)).join(' ')):lines
    length=Math.max(groups.length,Math.round(length))
    p={id:uuid(),name,ratio,sample:lines.join(' ')===t.lines.join(' ')?t.id:'',brand:{...state.brand},captions:true,captionStyle:'Highlight',volume:80,sfx:false,code:'',scenes:groups.map((text,i)=>({
      key:uuid(),art:t.id,variant:i%3,text,sec:Math.floor(length*(i+1)/groups.length)-Math.floor(length*i/groups.length),
      motion:['Push in','Pan left','Pull back'][i%3]
    }))}
    if(voice)state.media[p.id]=voice
    storeDraft();openProject(p.id)
  }
  function render(){
    const id=location.hash.split('/')[1]
    p=state.projects.find(x=>x.id===id)
    if(!p){
      if(!id)return create(library[0],{ratio:'9:16'})
      location.replace('#projects');return
    }
    pos=at=frame=0
    // Old Code mode projects had a sample storyboard alongside the pasted source.
    if(p.kind==='code'||(!p.kind&&p.code?.trim())){
      p.kind='code'
      if(p.name==='Code project')p.name=projectName(p.code)
      return launchCode()
    }
    audio=voice()?new Audio(voice().url):null
    panel='Scene'
    main.innerHTML=`<div class="studio-top"><div class="row">${logo}<a class="to-projects" href="#projects">${I('folder',16)} My projects</a></div>
      ${action('rename','<span id="projectTitle">'+esc(p.name)+'</span>'+I('edit',15),'project-title')}
      <div class="row"><span class="demo-label">Design preview</span>${action('export','Export '+I('download',17),'primary')}</div></div>
      <div class="editor"><aside class="scenes"><div class="row heading"><h3>Storyboard</h3>${ic('addScene','plus','Add scene')}</div>
        <div id="sceneList"></div>${action('hooks',I('sparkle')+'Try 3 hooks','outline full hooks')}</aside>
      <section class="playground">
        <div class="stage-mat"><div id="canvas" class="aspect${p.ratio.replace(':','')}"></div></div>
        <div class="timeline">
          <div class="transport"><span class="editor-ratio">${I(p.ratio==='9:16'?'phone':p.ratio==='1:1'?'square':'wide',16)} ${p.ratio}</span>
          <div class="row">${ic('previous','left','Previous scene')}${action('play',I('play',18,true),'roundplay','','Play')}${ic('next','right','Next scene')}</div><span id="position"></span></div>
          <input type="range" id="seek" aria-label="Playhead" min="0" step=".01" value="0"><div class="strip"></div>
        </div>
      </section>
      <aside class="inspector"><div id="panelTabs"></div><div id="settings"></div></aside></div>`
    refresh()
  }
  function list(){
    $('#sceneList').innerHTML=p.scenes.map((s,i)=>action('scene',`<img src="${image(s)}" alt=""><span><small>${i===0?'Hook':i===p.scenes.length-1?'Outro':'Scene '+(i+1)} · ${s.sec}s</small><b>${esc(s.text)||'Untitled'}</b></span>`,i===at?'shot current':'shot',i)).join('')
    $('.strip').innerHTML=p.scenes.map((s,i)=>action('scene',`<img src="${image(s)}" alt=""><b>${i+1}</b>`,i===at?'segment current':'segment',i,'Go to scene '+(i+1)).replace('<button','<button style="flex:'+s.sec+'"')).join('')
    $('#seek').max=total()
  }
  function stage(){
    const s=scene(),words=s.text.trim().split(/\s+/),split=Math.max(0,words.length-Math.max(1,Math.round(words.length*.38)))
    const c=$('#canvas')
    const ratio=p.ratio==='9:16'?1:p.ratio==='1:1'?.75:.58
    const font=p.brand.font==='Fraunces'?'italic 400':p.brand.font==='DM Sans'?'700':'400'
    const fontSize=Math.min(19,Math.max(7,165/Math.sqrt(Math.max(s.text.length,1))/1.9))*ratio*(p.brand.font==='Bebas Neue'?1:.72)
    c.innerHTML=`<img src="${image(s)}" alt=""><div class="shade"></div>
      <div class="video-title ${p.captionStyle.toLowerCase()}" style="font:${font} ${fontSize}cqw/1.02 '${p.brand.font}',sans-serif;--accent:${p.brand.color}">
      ${p.captions?esc(words.slice(0,split).join(' '))+' <strong>'+esc(words.slice(split).join(' '))+'</strong>':''}</div>
      <div class="signature">${esc(p.brand.name)}</div>`
    if(p.captions&&s.text.length>105){
      const text=c.querySelector('.video-title')
      text.dataset.long='true'
    }
    paint()
  }
  function settings(){
    const s=scene()
    $('#panelTabs').innerHTML=['Scene','Media','Audio','Code'].map(t=>action('panel',t,panel===t?'current':'',t)).join('')
    let body=''
    if(panel==='Scene'){
      body=`<div class="row heading"><h3>Scene ${String(at+1).padStart(2,'0')}</h3><div class="row">${ic('duplicate','copy','Duplicate scene')}${p.scenes.length>1?ic('remove','trash','Remove scene'):''}</div></div>
        <label>On-screen text<textarea id="line" rows="3" placeholder="Write your caption">${esc(s.text)}</textarea></label>
        ${action('magic',I('magic',16)+'Magic edit','inline-edit')}
        <div class="split"><label>Motion<select id="motion">${picked(['Push in','Pull back','Pan left','Still'],s.motion)}</select></label><label>Time (s)<input type="number" id="duration" value="${s.sec}" min="1" max="${Math.max(300,s.sec)}" step="1"></label></div>
        <div class="divider"></div>${switcher('captions','Captions',p.captions)}
        ${p.captions?`<label>Type style<select id="captionStyle">${picked(['Highlight','Classic','Boxed'],p.captionStyle)}</select></label><label>Font<select id="font">${picked(['Bebas Neue','DM Sans','Fraunces'],p.brand.font)}</select></label>
        <label class="row heading">Accent color<input id="accent" type="color" value="${p.brand.color}"></label>`:''}
        ${action('panel',I('image',17)+'Change visual','outline full','Media')}`
    }
    if(panel==='Media'){
      body=`<h3>Scene visual</h3>
        <div class="thumb-grid">${library.map(t=>action('setArt',`<img src="${t.src}" alt="${t.name}">`,s.art===t.id&&!state.media[s.key]?'chosen':'',t.id)).join('')}</div>
        ${action('uploadImage',I('upload',16)+'Upload image','outline full')}
        <label>Image prompt<textarea id="imagePrompt" rows="4">${esc(s.prompt||promptFor(s))}</textarea></label>
        ${action('copyPrompt',I('copy',16)+'Copy prompt','outline full')}
        ${action('aiImage',I('sparkle',16)+'Generate image · Pro','primary full')}
        ${action('cutout',I('layers',16)+'Cutout studio','outline full')}`
    }
    if(panel==='Audio'){
      body=`<h3>Voiceover</h3><div class="voice-card">${I('sound',32)}<b>${esc(voice()?.name||'Import your narration')}</b><small>${voice()?'Available for this session':'MP3, WAV or M4A'}</small>${action('voice',I('upload',15)+(voice()?'Replace audio':'Upload audio'),'outline full')}</div>
        <label>Voice volume <span id="percent">${p.volume}%</span><input type="range" id="volume" value="${p.volume}" min="0" max="100"></label>
        ${action('sync',I('clock',16)+'Match voiceover length','outline full')}
        <div class="divider"></div>${switcher('sfx','Automatic SFX',p.sfx)}
        <small>Preview setting for transition sounds. Audio generation is offline.</small>`
    }
    if(panel==='Code'){
      body=`<h3>HTML / GSAP</h3><p>Advanced editor</p><textarea id="code" spellcheck="false" class="mono" aria-label="HTML and GSAP code" placeholder="Paste your code here…">${esc(p.code)}</textarea>
       <small>Run your HTML in a separate code project. This storyboard stays saved.</small>
       ${action('runCode',I('play',16,true)+'Run preview','primary full')}
       ${action('saveCode',I('download',16)+'Download HTML','outline full')}`
    }
    $('#settings').innerHTML=body
  }
  const promptFor=s=>`A ${p.ratio} ${data(s.art).style.toLowerCase()} editorial shot illustrating “${s.text}” with a strong focal point, natural light, subtle texture, no typography or watermark.`
  function refresh(){list();settings();stage()}
  function select(i,start=true){
    at=Math.max(0,Math.min(p.scenes.length-1,i))
    if(start)pos=offset(at)
    refresh()
  }
  function jump(i){pause();select(i)}
  function paint(){
    const s=scene(),progress=(pos-offset(at))/s.sec
    const caption=$('#canvas .video-title')
    if(caption?.dataset.long){
      const words=s.text.trim().split(/\s+/), groups=Math.ceil(words.length/12)
      const first=12*Math.min(groups-1,Math.floor(progress*groups))
      caption.textContent=words.slice(first,first+12).join(' ')
    }
    $('#position').textContent=time(pos)+' / '+time(total())
    const seek=$('#seek')
    seek.value=pos;seek.style.setProperty('--progress',pos/total()*100+'%')
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const transform={'Push in':'scale('+(1+progress*.19)+')','Pull back':'scale('+(1.19-progress*.19)+')','Pan left':'scale(1.18) translateX('+(7-progress*14)+'%)','Still':'none'}
      $('#canvas img').style.transform=transform[s.motion]
      $('#canvas .video-title').style.transform='translateY('+Math.max(0,12-(pos-offset(at))*32)+'px)'
    }
  }
  function seekTo(n){
    pos=Math.max(0,Math.min(total(),n))
    let i=0
    while(i<p.scenes.length-1&&offset(i+1)<=pos)i++
    if(i!==at)select(i,false)
    else paint()
  }
  function setPlay(playing){
    const b=$('.roundplay');if(!b)return
    b.innerHTML=I(playing?'pause':'play',18,true)
    b.title=playing?'Pause':'Play';b.setAttribute('aria-label',b.title)
  }
  function pause(){
    if(codeView)return codeView.pause()
    cancelAnimationFrame(frame);frame=0;audio?.pause();setPlay(false)
  }
  function tick(now){
    seekTo((now-clock)/1000)
    if(pos>=total())pause()
    else frame=requestAnimationFrame(tick)
  }
  function play(){
    if(codeView)return codeView.play()
    if(frame)return pause()
    if(pos>=total())seekTo(0)
    if(audio){audio.currentTime=pos;audio.volume=p.volume/100;audio.play().catch(()=>toast('Unable to play this audio. Try MP3 or WAV.'))}
    clock=performance.now()-pos*1000
    setPlay(true)
    frame=requestAnimationFrame(tick)
  }
  function useVoice(v){
    pause();state.media[p.id]=v;audio=new Audio(v.url);panel='Audio';settings()
  }
  function input(el){
    if(codeView)return codeView.input(el)
    const {id,value}=el
    if(id==='seek'){pause();seekTo(+value);return}
    if(id==='volume'){p.volume=+value;if(audio)audio.volume=p.volume/100;$('#percent').textContent=value+'%';storeDraft();return}
    if(!['line','duration','motion','sfx','code','imagePrompt','captions','captionStyle','font','accent'].includes(id))return
    pause()
    const s=scene()
    if(id==='line'){s.text=value;delete s.prompt}
    if(id==='duration'){if(!el.validity.valid||value==='')return;s.sec=+value;pos=offset(at)}
    if(id==='motion'){s.motion=value;pos=offset(at)}
    if(id==='code'){p.kind='storyboard';p.code=value;storeDraft();return}
    if(id==='imagePrompt')s.prompt=value
    if(id==='sfx'||id==='captions')p[id]=el.checked
    if(id==='captions')settings()
    if(id==='captionStyle')p.captionStyle=value
    if(id==='font')p.brand.font=value
    if(id==='accent')p.brand.color=value
    list();stage();storeDraft()
  }
  function add(duplicate=false){
    const s=scene(),key=uuid()
    if(duplicate&&state.media[s.key])state.media[key]=state.media[s.key]
    p.scenes.splice(at+1,0,duplicate?{...s,key}:{key,text:'A new scene',art:s.art,sec:4,motion:'Push in'})
    panel='Scene';jump(at+1);storeDraft()
    $('.shot.current')?.scrollIntoView({block:'nearest'})
  }
  function saveAs(content,name,mime){
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([content],{type:mime}))
    link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
  }
  function hooks(){
    const original=p.scenes[0].text
    const topic=original.trim().slice(0,65)
    const alternatives=sampleHooks[p.sample]||['Look closer. '+topic,'Here’s the twist. '+topic]
    const lines=[original,...(p.sample?[data(p.sample).lines[0],...alternatives].filter(v=>v!==original).slice(0,2):alternatives)]
    modal('Choose a hook',`<p>Preview three openings. Only the first scene changes.</p><div class="stylelist">${lines.map((line,i)=>action('setHook',`<span class="hooknum">0${i+1}</span>${esc(line)}`,'hook',line)).join('')}</div>`)
  }
  function exportDialog(){
    modal('Export reel',`<div class="order"><b>${p.ratio} · ${time(total())}</b><small>${p.scenes.length} scenes</small></div>
      <label>Format<select><option>MP4 · 1080p · 30 fps</option><option>MP4 · 1080p · 60 fps</option><option>MP4 · 720p · 30 fps</option></select></label>
      <label>Render with<select><option>This device · Free</option><option>Cloud rendering · Pro</option></select></label>
      <p class="notice">Video rendering is offline in this preview. You can save a copy of the storyboard and timings without media files.</p>
      ${action('download',I('download',17)+'Download storyboard','primary full')}`)
  }
  function offline(title,copy){modal(title,'<p>'+copy+'</p>'+action('close','Back to editor','outline full'))}
  const actions={openProject,play,export:exportDialog,hooks,scene:v=>jump(+v),previous:()=>jump(at-1),next:()=>jump(at+1),
    panel:v=>{pause();panel=v;settings()},addScene:()=>add(),duplicate:()=>add(true),
    remove:()=>{if(p.scenes.length<=1)return;p.scenes.splice(at,1);jump(at);storeDraft()},
    rename:()=>modal('Project name',`<label>Name<input id="newName" value="${esc(p.name)}" maxlength="90"></label>${action('saveName','Save name','primary full')}`),
    saveName:()=>{p.name=$('#newName').value.trim()||p.name;$('#projectTitle').textContent=p.name;close();storeDraft()},
    setHook:v=>{p.scenes[0].text=v;delete p.scenes[0].prompt;close();panel='Scene';jump(0);storeDraft()},
    magic:()=>modal('Magic edit',`<p>Try a quick edit on this scene or describe an AI rewrite.</p>
      <div class="stylelist">${action('trim','Shorten to 6 words')}${action('upper','Make it uppercase')}</div>
      <label>Custom edit<textarea rows="2" placeholder="Make the punchline sharper…"></textarea></label><small>Custom AI rewrites are coming with Creator Pro.</small>`),
    trim:()=>{scene().text=scene().text.trim().split(/\s+/).slice(0,6).join(' ');delete scene().prompt;close();refresh();storeDraft()},
    upper:()=>{scene().text=scene().text.toUpperCase();delete scene().prompt;close();refresh();storeDraft()},
    download:()=>{saveAs(JSON.stringify(p,null,2),'reelcraft-storyboard.json','application/json');close()},
    runCode:()=>{
      if(codeView)return codeView.run()
      if(!p.code.trim())return toast('Add some HTML first.')
      createCode(p.code)
    },
    restartCode:()=>codeView?.replay(),
    attachCodeImages:()=>$('#codeFiles').click(),
    saveCode:()=>{if(codeView)return codeView.download();if(!p.code.trim())return toast('Add some HTML first.');saveAs(p.code,'reelcraft.html','text/html')},
    uploadImage:()=>$('#image').click(),
    setArt:v=>{scene().art=v;scene().variant=0;delete scene().prompt;delete state.media[scene().key];refresh();storeDraft()},
    copyPrompt:async()=>{try{await navigator.clipboard.writeText($('#imagePrompt').value);toast('Prompt copied')}catch{$('#imagePrompt').select();toast('Prompt selected. Copy it with Ctrl+C.')}}, 
    aiImage:()=>modal('Generate image · Pro',`<p>Creator Pro will generate a visual from your scene prompt. In this preview, copy the prompt or upload your own image.</p><a class="primary full" href="#pricing">Compare plans</a>`),
    cutout:()=>offline('Cutout studio','Remove white backgrounds to make transparent props. Cutout processing is offline here. You can upload a transparent PNG from Media.'),
    sync:()=>{
      const len=Math.round(audio?.duration)
      if(!len)return toast('Add a voiceover and wait for it to load.')
      if(len<p.scenes.length)return toast('Choose audio at least one second per scene.')
      p.scenes.forEach((s,i)=>s.sec=Math.floor(len*(i+1)/p.scenes.length)-Math.floor(len*i/p.scenes.length))
      jump(0);storeDraft();toast('Scene lengths matched to audio')
    }
  }
  $('#image').onchange=e=>{
    const file=e.target.files[0];e.target.value=''
    if(!file?.type.startsWith('image/'))return toast('Choose an image file.')
    state.media[scene().key]=URL.createObjectURL(file);refresh();toast('Image added for this session')
  }
  return {actions,input,create,createCode,render,pause,leave,useVoice}
}

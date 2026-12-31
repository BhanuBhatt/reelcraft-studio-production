import {inspect,planShots,assemble,schedule,reviewIssues,recording,variants} from './direction.js'
import {sourcePanel} from './source-panel.js'
import {player,playSFX,poster} from './render.js'
import {locate,cueCrossed} from './motion.js'
import {total,start} from './project.js'
import {canDirect,discover,directShots} from './director.js'
import {checkFrames} from './frame-check.js'

const pad=i=>String(i).padStart(2,'0')
const stamp=t=>{
  const tenths=Math.round(t*10)
  return pad(Math.floor(tenths/600))+':'+pad(Math.floor(tenths/10)%60)+'.'+tenths%10
}
const duration=s=>Number(s.sec.toFixed(2))+'s'
const descriptions=['Read the script','Plan shots and sound','Match the timing','Check the frames']

export function cutRoom({main,I,esc,toast,accept,back,options}){
  const abort=new AbortController(),{signal}=abort
  const $=q=>main.querySelector(q)
  const {lines,voice,ratio,style}=options
  let p,view,frame=0,clock=0,ctx,audio,muted=true,choice=0,tab='Scenes',pos=0,model=null
  let previews=[]
  function releasePreviews(){previews.forEach(v=>v.destroy());previews=[]}
  let currentTask,dirty=new Set(),warn='',originals=[],looks=[],committing=false
  const btn=(id,html,cls='',label='')=>'<button data-dir="'+id+'" type="button" class="'+cls+'"'+(label?' title="'+label+'" aria-label="'+label+'"':'')+'>'+html+'</button>'
  const ctrl=(k,icon,name)=>btn(k,I(icon,18),'dr-icon',name)
  const speaker=()=>muted?'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/></svg>':I('sound',20)
  const btnEl=k=>$('[data-dir="'+k+'"]')
  const bar=()=>'<header class="dr-bar"><div class="row">'+ctrl('back','left',options.approved?'Back to plan':'Back to Create')+'<h2>Director’s <em>cut</em></h2></div><span class="dr-name">'+esc(options.name)+'</span><div class="row dr-confirm">'+btn('edit','Open in editor','primary')+'</div></header>'
  function stop(){
    cancelAnimationFrame(frame);frame=0;audio?.pause()
    if(btnEl('play'))transport()
  }
  function disposeView(){
    stop();releasePreviews();view?.destroy();view=null
  }
  function progress(step,extra=''){
    const items=descriptions.map((label,i)=>'<div class="dr-progress '+(step===i?'busy':i<step?'done':'')+'">'+
      (step===i?I('repeat',18):step>i?I('check',18):I('clock',18))+'<span>'+label+'</span><small>'+(step===i?extra:'')+'</small></div>').join('')
    $('#drProgress').innerHTML=items
  }
  function showLoading(){
    disposeView()
    main.innerHTML='<div class="dr-wait"><section><div class="row"><span class="ai-icon">'+I('sparkle',21)+'</span><h2>Directing your reel</h2></div><div id="drProgress" role="status"></div>'+btn('cancel','Cancel','outline full')+'</section></div>'
    progress(0)
  }
  async function run(withModel=false){
    currentTask?.abort()
    const task=currentTask=new AbortController()
    showLoading()
    let engine='Local rules',suggestions=[]
    const alive=()=>!signal.aborted&&!task.signal.aborted
    const update=(i,label)=>{if(alive())progress(i,label)}
    try{
      const beats=options.approved?null:inspect(lines)
      if(!withModel&&!options.approved){
        void discover().then(f=>{
          if(signal.aborted||!canDirect(lines))return
          model=f.local?'On-device AI':f.text?'Azure AI':null
          if($('.dr-options'))renderOptions()
        })
      }
      if(voice&&!options.decoded){
        update(0,'Reading audio')
        try{
          const track=await recording(voice.file,task.signal)
          options.length=track.length;options.pauses=track.pauses;options.decoded=true
        }catch{
          if(!alive())return
          if(!voice.duration)throw Error('Unable to read that recording. Choose a playable audio file.')
          options.length=voice.duration
        }
      }
      if(!alive())return
      update(1,withModel?model:lines.length+' scenes')
      if(withModel){
        suggestions=await directShots(lines,style,ratio,task.signal,model==='Azure AI')
        engine=model
      }
      if(!alive())return
      const shots=options.approved?null:planShots(beats,style,suggestions,options.theme)
      update(2,options.times?'SRT':voice?'Voiceover':'Script')
      const project=options.approved?structuredClone(options.approved):assemble(beats,shots,schedule(lines,options),{...options,engine})
      update(3,'Preparing')
      const result=await checkFrames(project,task.signal,(n,m)=>update(3,n+' / '+m))
      if(!alive())return
      p=result;dirty.clear();choice=0;tab='Scenes';warn=''
      originals=p.scenes.slice();looks=originals.map(()=>0)
      pos=0
      show()
    }catch(e){
      if(!alive())return
      if(p){
        warn='Could not verify model suggestions. Your previous cut is unchanged.'
        show()
      }else main.innerHTML='<div class="dr-wait"><section><h2>Review your input</h2><p>'+esc(e.message)+'</p>'+btn('back',options.approved?'Back to plan':'Back to Create','outline full')+'</section></div>'
    }
  }
  function show(){
    disposeView()
    main.innerHTML='<div class="dr">'+bar()+
      '<div class="dr-grid"><section class="dr-view"><div class="dr-mat"><div class="dr-screen aspect'+p.ratio.replace(':','')+'"></div>'+
      '<span class="dr-ratio">'+esc(p.ratio)+'</span>'+ctrl('expand','expand','Cinema view')+'</div>'+
      '<div class="dr-transport"><div class="dr-row"><div class="row">'+btn('audio',speaker(),'dr-icon','Enable sound')+ctrl('restart','repeat','Restart')+'</div>'+
      '<div class="row">'+ctrl('prev','left','Previous scene')+btn('play',I('play',16,true),'roundplay','Play')+ctrl('next','right','Next scene')+'</div>'+
      '<span id="drTime"></span></div><div class="dr-line"><input aria-label="Reel position" type="range" min="0" step="0.001" max="'+total(p)+'" id="drSeek"></div></div></section>'+
      '<section class="dr-right"><div class="dr-heading"><b>'+lines.length+' scenes · '+total(p).toFixed(1)+'s</b><span>'+esc(p.direction.engine)+'</span></div>'+
      '<div class="dr-tabs"></div><div class="dr-body"></div><div class="dr-options"></div></section></div></div>'
    if(voice&&!audio){audio=new Audio(voice.url);audio.volume=p.volume/100}
    view=player($('.dr-screen'))
    renderOptions();panel();draw();transport()
    if(!pos){
      const first=p.scenes.findIndex(s=>s.text)
      if(first>=0)view.draw(p,first,Math.min(1.2,p.scenes[first].sec*.43))
    }
    $('#drSeek').oninput=e=>{stop();pos=+e.target.value;draw()}
  }
  function renderOptions(){
    $('.dr-options').innerHTML=warn?'<p role="alert">'+esc(warn)+'</p>'+btn('ok','Dismiss','textbtn'):
      (model&&p.direction.engine==='Local rules'?btn('model',I('sparkle',16)+'Try '+model,'outline'):'')+
      btn('prompts',I('download',16)+'Image prompts','textbtn')+'<span>'+(dirty.size?I('clock',16)+'Recheck pending':I('check',16)+p.direction.checks+' frames checked')+'</span>'
  }
  function notes(){
    return [...reviewIssues(p),...p.direction.notes]
  }
  function panel(){
    releasePreviews()
    const all=notes()
    $('.dr-tabs').innerHTML=['Scenes','Looks','Checks','Code'].map(t=>btn(t,t+(t==='Checks'&&all.length?' ('+all.length+')':''),tab===t?'active':'')).join('')
    const body=$('.dr-body'),s=p.scenes[choice]
    body.dataset.tab=tab
    const index=choice+1
    if(tab==='Scenes'){
      let offset=0
      body.innerHTML=p.scenes.map((item,i)=>{
        const timestamp=stamp(offset);offset+=item.sec
        return btn('pick-'+i,poster(item,esc)+'<span><small><b>'+pad(i+1)+' · '+esc(item.direction.intent)+'</b>　'+timestamp+' · '+duration(item)+'</small><strong>'+esc(item.text||'Silent gap')+'</strong></span>','dr-item'+(i===choice?' selected':''))
      }).join('')
      keepVisible()
    }else if(tab==='Looks'){
      const list=variants(originals[choice])
      body.innerHTML='<div class="dr-row"><h3>Scene '+pad(index)+'</h3><span class="row">'+ctrl('prev','left','Previous look scene')+ctrl('next','right','Next look scene')+'</span></div>'+
        '<p class="dr-copy">'+esc(s.text||'Silent gap')+'</p>'+
        (s.text?'<div class="dr-looks">'+list.map((v,i)=>btn('look-'+i,'<div class="dr-sample" aria-hidden="true"></div><span>'+v.name+'</span>',looks[choice]===i?'chosen':'')).join('')+'</div>'+
        '<div class="dr-specs">'+[s.motion,s.fx.type,s.fx.cut,s.fx.cue==='Off'?'':s.fx.cue].filter(Boolean).map(v=>esc(v)).join(' · ')+'</div>'+
        '<details class="dr-prompt"><summary>Image prompt '+I('down',16)+'</summary><p>'+esc(s.prompt)+'</p>'+btn('copy',I('copy',15)+'Copy prompt','outline')+'</details>':'')
      body.querySelectorAll('.dr-sample').forEach((el,i)=>{
        const sample={...originals[choice],...list[i].fields}
        const v=player(el)
        previews.push(v)
        v.draw({...p,scenes:[sample]},0,Math.min(sample.sec*.4,[.95,.38,.45][i]))
      })
    }else if(tab==='Code'){
      sourcePanel(body,{...p,voiceRef:voice?.url||p.voiceRef},{I,toast})
    }else{
      body.innerHTML='<div class="dr-test">'+I('check',19)+'<div><strong>'+p.direction.checks+' frames sampled</strong><small>Media, caption bounds and layout · '+p.direction.fixed+' automatic fixes</small></div></div>'+
        '<p>'+esc(p.direction.timing)+(p.direction.snaps?' · '+p.direction.snaps+' cuts aligned to pauses':'')+'. '+(voice&&!options.times?'Timing is estimated from the recording. Use SRT for exact cues.':'')+'</p>'+
        (all.length?all.map(e=>btn('review-'+e.i,'<span><b>Scene '+pad(e.i+1)+'</b><small>'+esc(e.message)+'</small></span>'+I('edit',17),'dr-note')).join(''):'<p>No layout or pacing warnings.</p>')+
        '<small>Check image relevance, names and facts before sharing. This pass checks the layout.</small>'
    }
    if(tab!=='Scenes')body.scrollTop=0
  }
  function keepVisible(){
    const b=$('.dr-body'),selected=$('.dr-item.selected')
    if(!selected)return
    const frame=b.getBoundingClientRect(),item=selected.getBoundingClientRect()
    if(item.bottom>frame.bottom)b.scrollTop+=item.bottom-frame.bottom+10
    if(item.top<frame.top)b.scrollTop+=item.top-frame.top-10
  }
  function transport(){
    const b=btnEl('play')
    b.setAttribute('aria-label',b.title=frame?'Pause':'Play')
    b.innerHTML=I(frame?'pause':'play',16,true)
    const sound=btnEl('audio')
    sound.setAttribute('aria-label',sound.title=muted?'Enable sound':'Mute')
    sound.innerHTML=speaker()
    if(audio)audio.muted=muted
  }
  function draw(prev){
    const {index,local}=locate(p.scenes,pos)
    if(index!==choice){
      choice=index
      if(tab==='Scenes'){
        $('.dr-item.selected')?.classList.remove('selected')
        btnEl('pick-'+choice)?.classList.add('selected')
        keepVisible()
      }else if(tab==='Looks')panel()
    }
    if(prev&&!muted&&ctx&&cueCrossed(p.scenes[index],prev.index===index?prev.local:-1,local)){
      const f=p.scenes[index].fx
      playSFX(ctx,f.cue,f.volume??55)
    }
    view.draw(p,index,local)
    $('#drTime').textContent=stamp(pos)+' / '+stamp(total(p))
    $('#drSeek').value=pos
    $('#drSeek').style.setProperty('--percent',100*pos/total(p)+'%')
  }
  let limit=0
  function tick(now){
    const prev=locate(p.scenes,pos)
    const hasTrack=audio&&!audio.paused&&!audio.ended
    pos=Math.max(0,hasTrack?audio.currentTime:(now-clock)/1000)
    if(hasTrack)clock=now-pos*1000
    if(pos>=limit){pos=Math.max(0,limit-(limit<total(p)?.0001:0));draw(prev);stop();return}
    draw(prev);frame=requestAnimationFrame(tick)
  }
  function play(single=false){
    stop()
    if(single)pos=start(p,choice)
    else if(pos>=total(p)-.0001)pos=0
    limit=single?start(p,choice)+p.scenes[choice].sec:total(p)
    if(audio&&!(pos>=audio.duration)){
      audio.muted=muted;audio.currentTime=pos
      audio.play().catch(()=>{if(frame)toast('Audio could not play. Previewing motion only.')})
    }
    const {index,local}=locate(p.scenes,pos)
    draw(local<.0001?{index,local:-1}:null)
    clock=performance.now()-pos*1000
    frame=requestAnimationFrame(tick);transport()
  }
  function jump(i){
    stop()
    const index=Math.max(0,Math.min(p.scenes.length-1,i))
    pos=start(p,index)+Math.min(1.2,p.scenes[index].sec*.6);draw()
  }
  function exportPrompts(){
    const text=p.scenes.map((s,i)=>s.text?'Scene '+pad(i+1)+'  ·  '+stamp(start(p,i))+'\n'+s.text+'\n'+s.prompt:'').filter(Boolean).join('\n\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
    a.download='ReelCraft-prompts.txt';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  async function verify(){
    if(!dirty.size)return true
    const task=currentTask=new AbortController()
    const before=p
    const result=await checkFrames(p,task.signal,undefined,dirty)
    if(before!==p||task.signal.aborted||signal.aborted)return false
    dirty.clear();p=result;renderOptions();draw();return true
  }
  async function click(e){
    const control=e.target.closest('[data-dir]')
    if(!control||!main.contains(control))return
    const id=control.dataset.dir
    if(id==='back'||id==='cancel'){
      currentTask?.abort()
      if(id==='cancel'&&p)show()
      else back()
      return
    }
    if(committing||!p)return
    if(id==='ok'){warn='';renderOptions()}
    if(id==='edit'||id==='Checks'||(id==='Code'&&dirty.size)){
      stop();committing=true
      try{
        btnEl('edit').disabled=true
        if(!await verify())return
        if(id==='edit')return await accept(p)
        tab=id;panel();return
      }catch{toast('Could not finish the check. Please retry.')}
      finally{committing=false;if(btnEl('edit'))btnEl('edit').disabled=false}
    }
    if(id==='model'){
      stop()
      $('.dr-options').innerHTML='<div><p>'+(model==='Azure AI'?'Send only script lines, style and ratio for one Azure request? Charges may apply.':'Use your installed model to direct these lines?')+' This replaces the current visual choices.</p><div class="row">'+btn('confirmModel','Direct with '+model,'primary')+btn('ok','Keep this cut','outline')+'</div></div>'
    }
    if(id==='confirmModel')return run(true)
    if(id==='prompts')exportPrompts()
    if(id==='copy'){
      try{await navigator.clipboard.writeText(p.scenes[choice].prompt);if(control.isConnected)control.textContent='Copied'}
      catch{toast('Select the prompt text to copy it.')}
    }
    if(id==='expand')$('.dr').classList.toggle('cinema')
    if(id==='Scenes'||id==='Looks'||id==='Code'){stop();tab=id;panel()}
    if(id.startsWith('pick-')){jump(+id.split('-')[1]);play(true)}
    if(id.startsWith('review-')){jump(+id.split('-')[1]);tab='Looks';panel()}
    if(id.startsWith('look-')){
      stop()
      const at=+id.split('-')[1],s=originals[choice],v=variants(s)[at]
      looks[choice]=at
      p.scenes[choice]={...s,...v.fields}
      p.sfx=p.scenes.some(s=>s.fx.cue!=='Off')
      dirty.add(choice);renderOptions();panel();play(true)
    }
    if(id==='play')frame?stop():play()
    if(id==='restart'){stop();pos=0;play()}
    if(id==='prev'||id==='next')jump(choice+(id==='prev'?-1:1))
    if(id==='audio'){
      muted=!muted
      if(!muted&&window.AudioContext){ctx??=new AudioContext();ctx.resume().catch(()=>{})}
      transport()
    }
  }
  main.addEventListener('click',click,{signal})
  document.addEventListener('keydown',e=>{
    if(!p||!view||committing)return
    if(e.key==='Escape')$('.dr').classList.remove('cinema')
    if(e.target.closest('input,button,textarea,select,summary'))return
    if(e.code==='Space'){e.preventDefault();frame?stop():play()}
  },{signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal})
  run()
  return ()=>{abort.abort();currentTask?.abort();disposeView();if(ctx)ctx.close()}
}

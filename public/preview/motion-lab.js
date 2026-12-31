import {actions as stageActions,seatCount} from './stage-actions.js'
import {syncCounter} from './direction.js'
import {player,standalone,playSFX} from './render.js'
import {cameras,lettering,objects,cuts,graphics,layouts,sounds,plates,art,file,effect,makeRenderer,compose,locate,cueOffset,cueCrossed} from './motion.js'
import {recipes,example,applyLook} from './motion-presets.js'
import {fonts,presets,upgrade,commit,uid,visual,total} from './project.js'
import {put,restore,discardUpload} from './media.js'

const brand={font:'DM Sans',name:'',color:'#ff5318'}
const ratioList=['9:16','1:1','16:9']
const keys=['fx','font','color','motion','captionStyle','captions','overlay','scale','y','text','asset','assetName','sec']
const rootFields=new Set(keys)
const numberFields=new Set(['startX','startY','endX','endY','cueAt','sec','power','delay','speed','grain','x','y','scale','cutTime','volume','tilt','focusX','focusY'])
const titleCase=s=>s.charAt(0).toUpperCase()+s.slice(1)
const format=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+(t%60).toFixed(2).padStart(5,'0')
const keep=s=>Object.fromEntries(keys.filter(k=>k in s).map(k=>[k,s[k]]))

export function openLab({$,main,state,logo,I,esc,toast,save}){
  const [,pid,key]=location.hash.split('/')
  const target=pid?state.projects.find(p=>p.id===pid):null
  const index=target?.scenes?.findIndex(s=>s.key===key)
  if(pid&&(!target||index==null||index<0||target.scenes[index].locked)){
    toast('Open an unlocked scene to use Motion Lab.')
    location.replace(target?'#studio/'+target.id:'#projects');return
  }
  const original=target?.scenes[index]
  const origin=target?'#studio/'+pid:'#create'
  const initial=original?{...original,fx:effect(original),captions:original.captions??target.captions,captionStyle:original.captionStyle||target.captionStyle,font:original.font||target.brand.font,color:original.color||target.brand.color}:example(0)
  const localID=target?.id||uid()
  const project={brand:target?.brand||brand,ratio:target?.ratio||'9:16',captions:true,captionStyle:'Highlight',scenes:[initial]}
  const sample=recipes.map((_,i)=>example(i))
  const thumbProject={...project,brand,ratio:'9:16'}
  let s=initial,choice=target?-1:0,group='All',section='Motion',mobileTab='Presets'
  let time=s.sec*.47,frame=0,clock=0,loop=true,muted=true,sound,disposed=false,all=false,hover=0,history=[],future=[],merge='',edited=0
  let activeView,playlist,revision=target?.revision,uploadBusy=false
  const files=[]
  let saved=false,pin=''
  let drafts=sample.slice()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const signal=new AbortController()
  const btn=(id,body,name,cl='')=>'<button type="button" class="'+cl+'" data-lab="'+id+'" '+(name?'title="'+esc(name)+'" aria-label="'+esc(name)+'"':'')+'>'+body+'</button>'
  const icon=(name,n=18)=>I(name,n,['play','pause'].includes(name))
  const glyph=(id,name,label)=>btn(id,icon(name),label,'ml-icon')
  const pick=(values,selected,key)=>values.map(value=>'<button data-'+key+'="'+value+'" aria-pressed="'+(selected===value)+'">'+value+'</button>').join('')
  const volumeIcon=()=>muted?'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/></svg>':I('sound',19)
  main.innerHTML=`<div class="ml" data-tab="Presets">
    <header class="ml-bar">
      <div class="ml-identity">${target?glyph('return','left','Back to editor'):logo}<h2><a href="${origin}" aria-label="${target?'Back to editor':'Back to Create'}">Motion <em>Lab</em></a></h2></div>
      <div class="ml-center">${target?'Scene '+String(index+1).padStart(2,'0')+' · '+esc(target.name):'Playground'}</div>
      <div class="ml-tools">${glyph('undo','undo','Undo')}${glyph('redo','redo','Redo')}${target?btn('return','Cancel','','ml-cancel'):glyph('download','download','Download HTML')}
      ${btn('save',target?'Apply to scene':'Open in editor','','primary')}</div>
    </header>
    <aside class="ml-library">
      <div class="ml-title"><h3>Presets</h3>${target?'':btn('reel',icon('play',12)+'Play all','','ml-all')}</div>
      <div class="ml-filter">${pick(['All','Object','Type','Camera','Data'],'All','category')}</div>
      <div class="ml-card-list">${recipes.map((r,i)=>`<button class="ml-card" data-example="${i}" aria-pressed="${choice===i}" aria-label="${r.name}"><div class="ml-thumb" aria-hidden="true"></div><span>${r.name}</span></button>`).join('')}</div>
    </aside>
    <section class="ml-view">
      <div class="ml-mat">
        <div class="ml-frame"></div>
        <div class="ml-aspect">${target?esc(project.ratio):'<select aria-label="Aspect ratio">'+ratioList.map(r=>'<option>'+r+'</option>').join('')+'</select>'}</div>
        ${glyph('expand','expand','Cinema view')}
      </div>
      <div class="ml-controls">
        <div class="ml-transport"><div>${btn('mute',volumeIcon(),'Enable sound effects','ml-icon')}${glyph('loop','repeat','Loop playback')}</div>
        <div>${glyph('prev','left','Previous preset')}${btn('play',icon('play',17),'Play','roundplay')}${glyph('next','right','Next preset')}</div>
        <div class="ml-time"></div></div>
        <div class="ml-track"><div class="ml-fill"></div><div class="ml-ticks"></div><input id="mlSeek" aria-label="Preview position" type="range" min="0" step="0.001"></div>
      </div>
    </section>
    <aside class="ml-properties">
      <div class="ml-tabs">${pick(['Motion','Content','Sound'],section,'section')}</div>
      <div class="ml-fields"></div>
      <input hidden type="file" accept="image/png,image/webp,image/jpeg" id="mlFile">
    </aside>
    <div class="ml-mobile">${pick(['Presets','Motion','Content','Sound'],mobileTab,'mobile')}</div>
  </div>`
  const holder=$('.ml'),box=$('.ml-frame'),fields=$('.ml-fields')
  activeView=player(box)
  const button=id=>holder.querySelector('[data-lab="'+id+'"]')
  const thumbs=[...holder.querySelectorAll('.ml-thumb')].map((el,i)=>{
    const st=sample[i],draw=makeRenderer(el)
    const shot=compose(st,thumbProject,visual(st),st.overlay)
    const tick=t=>draw.paint(shot,t,brand,'9:16')
    const rest=()=>{draw.invalidate();tick(st.sec*.58)}
    const card=el.parentNode
    card.onpointerenter=e=>{
      if(reduced||e.pointerType==='touch')return
      cancelAnimationFrame(hover)
      const start=performance.now()
      function animate(now){tick(((now-start)/1000)%st.sec);hover=requestAnimationFrame(animate)}
      hover=requestAnimationFrame(animate)
    }
    card.onpointerleave=()=>{cancelAnimationFrame(hover);rest()}
    rest()
    return rest
  })
  function refit(){if(!disposed)thumbs.forEach(fn=>fn())}
  document.fonts.ready.then(refit)
  document.fonts.addEventListener('loadingdone',refit,{signal:signal.signal})
  if(target)restore(target).then(()=>{if(!disposed){draw();controls()}}).catch(()=>toast('Could not restore some local media.'))
  function setActive(attr,value){
    holder.querySelectorAll('[data-'+attr+']').forEach(el=>el.setAttribute('aria-pressed',String(el.getAttribute('data-'+attr)===String(value))))
  }
  const prev=()=>target?target.scenes[index-1]:drafts[choice-1]
  function length(){return all?total(playlist):s.sec}
  function draw(){
    project.scenes[0]=s
    const className='ml-frame rc-stage aspect'+project.ratio.replace(':','')
    if(!box.classList.contains('aspect'+project.ratio.replace(':','')))box.className=className
    if(all){
      const at=locate(playlist.scenes,time)
      if(at.index!==choice){
        choice=at.index;s=playlist.scenes[choice];setActive('example',choice)
        controls()
        if(frame&&cueCrossed(s,-1,at.local))cue()
      }
      activeView.draw(playlist,at.index,at.local)
    }else activeView.draw(project,0,time,prev())
    const end=length()
    $('#mlSeek').max=end;$('#mlSeek').value=time
    $('.ml-track').style.setProperty('--at',100*time/end+'%')
    $('.ml-time').textContent=format(time)+' / '+format(end)
  }
  function transport(){
    const b=button('play')
    b.innerHTML=icon(frame?'pause':'play',17)
    b.setAttribute('aria-label',b.title=frame?'Pause':'Play')
    button('loop').setAttribute('aria-pressed',loop)
    button('mute').innerHTML=volumeIcon()
    button('mute').setAttribute('aria-label',button('mute').title=muted?'Enable sound effects':'Mute sound effects')
    if(button('reel'))button('reel').innerHTML=all?icon('close',14)+'Exit reel':icon('play',12)+'Play all'
    button('undo').disabled=!history.length
    button('redo').disabled=!future.length
    button('save').textContent=target?'Apply to scene':all?'Edit full reel':'Open in editor'
  }
  function stop(){cancelAnimationFrame(frame);frame=0;transport()}
  function cue(){
    if(muted||s.fx.cue==='Off'||!window.AudioContext)return
    sound??=new AudioContext()
    sound.resume().catch(()=>{})
    playSFX(sound,s.fx.cue,s.fx.volume)
  }
  function tick(now){
    const before=all?locate(playlist.scenes,time):{index:choice,local:time}
    time=Math.max(0,(now-clock)/1000)
    const wrap=time>=length()&&loop
    if(time>=length()){
      if(!loop){
        time=length()
        if((!all||before.index===playlist.scenes.length-1)&&cueCrossed(s,before.local,s.sec))cue()
        draw();stop();return
      }
      time%=length();clock=now-time*1000
    }
    const after=all?locate(playlist.scenes,time):{index:choice,local:time}
    if(before.index===after.index&&cueCrossed(s,wrap?-1:before.local,after.local))cue()
    draw();frame=requestAnimationFrame(tick)
  }
  function play(reset=false){
    stop()
    if(reset||time>=length())time=0
    if(time===0&&cueCrossed(s,-1,0)&&(!all||choice===0))cue()
    clock=performance.now()-time*1000
    frame=requestAnimationFrame(tick);transport();draw()
  }
  function setPin(point=''){
    pin=point
    box.classList.toggle('ml-placing',!!point)
    const hint=$('#mlPinHint')
    if(!hint)return
    for(const key of ['start','end'])button('pin-'+key).setAttribute('aria-pressed',point===key)
    hint.textContent=point?'Tap the preview to place the '+point+' point. Camera paused.':'Choose a point, then tap your map or photo in the preview.'
  }
  box.addEventListener('click',e=>{
    if(!pin)return
    const {left,top,width,height}=box.getBoundingClientRect()
    const pct=(v,n)=>Math.min(95,Math.max(5,Math.round(v*100/n)))
    const key=pin
    setPin()
    change({[key+'X']:pct(e.clientX-left,width),[key+'Y']:pct(e.clientY-top,height)})
    time=s.sec;draw()
  })
  function leaveReel(){
    if(!all)return
    const at=locate(playlist.scenes,time)
    stop();all=false;time=at.local;s=playlist.scenes[at.index];choice=at.index
    transport()
  }
  function sync(){
    if(!target&&!all)drafts[choice]=s
    setActive('example',choice);transport();controls();draw()
  }
  function snapshot(k=''){
    if(!k||merge!==k||performance.now()-edited>1000){
      history.push({s,choice,drafts:drafts.slice()});history=history.slice(-50)
    }
    merge=k;edited=performance.now();future=[];transport()
  }
  function travel(back){
    leaveReel();stop()
    const step=(back?history:future).pop()
    if(!step)return
    ;(back?future:history).push({s,choice,drafts:drafts.slice()})
    drafts=step.drafts
    s=step.s;choice=step.choice;merge='';time=s.sec*.54;sync()
  }
  function choose(i){
    leaveReel();stop();snapshot()
    choice=(i+sample.length)%sample.length
    s=target?applyLook(choice,s):drafts[choice]
    if(s.fx.chart!=='None'&&target){section='Content';mobileTab='Content';tabs()}
    time=s.sec*.5;sync()
    if(target&&s.fx.chart!=='None')fields.querySelector('[data-field=chart]')?.scrollIntoView({block:'center'})
    if(!reduced)play(true)
    holder.querySelector('[data-example="'+choice+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function change(values,k='',preview=false,rebuild=false){
    leaveReel();stop();snapshot(k)
    const next={...s,fx:{...s.fx}}
    if(s.direction&&'text' in values){
      const auto=syncCounter(s,values)
      if(auto.fx)next.fx=auto.fx
    }
    if(['values','unit','chart'].some(field=>field in values))next.fx.autoCounter=false
    for(const [key,value] of Object.entries(values)){
      if(rootFields.has(key))next[key]=value
      else next.fx[key]=value
    }
    s=next
    if(!target)drafts[choice]=s
    time=s.sec*.57
    if(rebuild)controls()
    if(preview&&!reduced)play(true)
    else draw()
  }
  const val=k=>rootFields.has(k)?s[k]:s.fx[k]
  const select=(k,title,items)=>'<label>'+title+'<select data-field="'+k+'">'+items.map(v=>'<option '+(val(k)===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
  const input=(k,title,max=36,placeholder='')=>'<label>'+title+'<input data-field="'+k+'" maxlength="'+max+'" placeholder="'+esc(placeholder)+'" value="'+esc(val(k))+'"></label>'
  const slider=(k,title,min,max,step=1,u='%',fallback=0)=>'<label class="ml-range"><span>'+title+'<output>'+(val(k)??fallback)+u+'</output></span><input type="range" aria-label="'+title+'" data-field="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+(val(k)??fallback)+'" data-unit="'+u+'"></label>'
  const color=(k,title)=>'<label class="ml-color">'+title+'<input type="color" data-field="'+k+'" value="'+esc(val(k))+'"></label>'
  const row=(...nodes)=>'<div class="ml-pair">'+nodes.join('')+'</div>'
  const heading=str=>'<h4>'+str+'</h4>'
  const reset=()=>btn('reset',icon('repeat',15)+'Reset','','ml-reset')
  function controls(){
    const f=s.fx
    const scroll=fields.scrollTop
    const head='<div class="ml-caption"><h3>'+esc(recipes[choice]?.name||'Custom motion')+'</h3>'+reset()+'</div>'
    if(section==='Motion'){
      fields.innerHTML=head+
        row(select('motion','Camera',cameras),select('type','Text',lettering))+
        row(select('layout','Layout',layouts),s.overlay?select('object','Object',objects):select('chart','Graphic',graphics))+
        row(select('cut','Transition',cuts),'<label>Duration (s)<input type="number" min=".1" max="3600" step="any" data-field="sec" value="'+s.sec+'"></label>')+
        select('action','Object sequence',stageActions)+
        (!s.overlay&&recipes[choice]?.object?btn('foreground',icon('layers',16)+'Add foreground object','','outline full'):'')+
        heading('Timing')+slider('power','Intensity',0,120)+slider('speed','Entrance speed',50,200,5)+slider('delay','Text delay',0,45)+
        (f.cut==='Cut'?'':slider('cutTime','Transition length',.1,.95,.05,'s'))+
        heading('Finish')+slider('grain','Film grain',0,55)+btn('content',icon('layers',16)+'Edit content','', 'outline full')
    }else if(section==='Content'){
      const glyphs=art.slice(0,4).map(id=>btn('prop-'+id,'<img src="'+file(id)+'" alt="">','Use '+id,'ml-chip')).join('')
      const photo=art.slice(4).map(id=>btn('bg-'+id,'<img src="'+file(id)+'" alt="">','Use '+id,'ml-chip')).join('')
      fields.innerHTML=head+
        '<label>Headline<textarea rows="2" data-field="text" maxlength="8000">'+esc(s.text)+'</textarea></label>'+
        row(select('font','Font',fonts),select('captionStyle','Treatment',presets))+
        row(color('ink','Text'),color('color','Accent'))+
        (s.captions===false?btn('enable','Show captions','','outline full'):'')+
        input('label','Eyebrow',28,'Optional')+input('note','Footer',35,'Optional')+
        heading('Data')+select('chart','Graphic',graphics)+
        (f.chart==='None'?'':f.chart==='Route'?row(input('from','From',15),input('to','To',15))+
        row(btn('pin-start','Set start','','outline'),btn('pin-end','Set end','','outline'))+
        '<small id="mlPinHint">Choose a point, then tap your map or photo in the preview.</small>':
        input('values',f.chart==='Counter'?'Start, end':'Values separated by commas',130,'10, 20, 80')+input('unit','Unit',5)+
        '<small id="mlValidation"></small>')+
        heading('Background')+row(select('plate','Material',plates),f.plate==='Photo'?'':color('ground','Tone'))+
        '<div class="ml-media">'+photo+btn('upload-bg',icon('upload'),'Upload background','ml-chip')+'</div>'+
        (f.plate==='Photo'?slider('focusX','Horizontal crop',0,100)+slider('focusY','Vertical crop',0,100):'')+
        heading('Foreground')+'<div class="ml-media">'+glyphs+btn('upload-prop',icon('upload'),'Upload object','ml-chip')+'</div>'+
        (s.overlay?slider('scale','Scale',10,150,1,'%',74)+slider('x','Horizontal',0,100)+slider('y','Vertical',5,95,1,'%',51)+slider('tilt','Tilt',-180,180,1,'°')+btn('remove','Remove object','','outline full'):'<small>Add a transparent PNG or WebP for the cleanest edges.</small>')
      validate()
    }else{
      const contact=s.overlay&&f.object==='Drop'
      fields.innerHTML=head+select('cue','Scene sound',sounds)+slider('volume','Level',0,100)+
        (f.cue==='Off'?'':slider('cueAt','Cue position',0,99,1,'%',0)+
          '<small id="mlCueTime"></small>'+
          (contact?btn('contact',icon('repeat',16)+'Sync to landing','','outline full'):'') )+
        btn('audition',icon('sound')+'Preview sound','','outline full')+
        '<small>Voiceover and the master SFX switch are in the editor’s Audio tab.</small>'
      cueLabel()
      button('audition').disabled=f.cue==='Off'
    }
    fields.scrollTop=scroll
  }
  function cueLabel(){
    const out=$('#mlCueTime')
    if(!out)return
    const offset=cueOffset(s)
    if(s.fx.cueAt==='contact'){
      const range=fields.querySelector('[data-field=cueAt]')
      range.value=Math.round(offset/s.sec*100)
      range.parentElement.querySelector('output').textContent=range.value+'%'
    }
    out.textContent=offset.toFixed(2)+'s into this scene'+(s.fx.cueAt==='contact'&&s.overlay&&s.fx.object==='Drop'?' · Follows landing':'')
  }
  function validate(){
    const out=$('#mlValidation')
    if(!out)return true
    const valid=validData(s.fx)
    out.textContent=valid?'':s.fx.action==='Seats'?'Enter 1–200 whole seats without a unit.':s.fx.chart==='Counter'?'Set a target or enter two numbers.':'Use 2–16 numeric values.'
    return valid
  }
  function validData(f){
    if(f.action==='Seats')return f.chart==='Counter'&&!!seatCount(f)
    if(f.chart==='None'||f.chart==='Route')return true
    const list=f.values.split(',')
    return list.length<=(f.chart==='Counter'?2:16)&&list.length>=(f.chart==='Counter'?1:2)&&list.every(v=>v.trim()&&Number.isFinite(Number(v))&&Math.abs(Number(v))<=1e12)
  }
  function tabs(){
    holder.dataset.tab=mobileTab;setActive('section',section);setActive('mobile',mobileTab)
    fields.scrollTop=0
  }

  function updatedProject(){
    const name=all?'Motion Lab · Showreel':(s.text.trim().slice(0,53)||'Motion study')
    return upgrade({id:localID,kind:'storyboard',name,brand:project.brand,ratio:project.ratio,
      sfx:(all?playlist.scenes:[s]).some(x=>x.fx.cue!=='Off'),volume:80,assets:files,code:'',captionStyle:'Highlight',captions:true,
      scenes:(all?playlist.scenes:[s]).map(item=>({...item,key:uid(),locked:false}))})
  }
  async function saveMotion(download){
    if(uploadBusy)return toast('Wait for the image to finish loading.')
    stop()
    const invalid=(all?playlist.scenes:[s]).findIndex(item=>!validData(item.fx))
    if(invalid>=0){
      if(all){leaveReel();choice=invalid;s=drafts[invalid];time=s.sec*.65}
      section='Content';mobileTab='Content';tabs();sync()
      fields.querySelector('[data-field=values]').focus()
      return toast('Check your chart values.')
    }
    if(download){
      const b=button('download');b.disabled=true
      try{
        const html=await standalone(updatedProject())
        if(disposed)return
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}))
        a.download='ReelCraft-Motion.html';a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),5000)
      }catch(e){toast(e.message)}finally{b.disabled=false}
      return
    }
    let result
    if(target){
      if(target.revision!==revision||target.scenes[index]!==original||target.scenes[index].locked)return toast('Scene changed. Reopen it before editing.')
      result=target
      const delta=keep(s)
      if(s.text!==original.text)delta.prompt=''
      commit(result,'Motion Lab · Scene '+(index+1),[{key,set:delta}])
      target.assets.unshift(...files)
    }else result=updatedProject()
    state.projects=[result,...state.projects.filter(p=>p.id!==result.id)]
    save('projects',state.projects)
    saved=true
    state.returnScene=target?key:null
    location.hash='studio/'+result.id
  }
  holder.oninput=e=>{
    if(pin)setPin()
    const el=e.target,k=el.dataset.field
    if(el.id==='mlSeek'){stop();time=+el.value;draw();return}
    if(!k||el.tagName==='SELECT')return
    if(!el.validity.valid||el.type==='number'&&!el.value)return
    if(el.type==='range')el.parentElement.querySelector('output').textContent=el.value+el.dataset.unit
    const v=numberFields.has(k)?+el.value:el.value
    change({[k]:v},k)
    if(k==='text'&&s.fx.autoCounter){
      for(const field of ['chart','values','unit']){
        const target=fields.querySelector('[data-field='+field+']')
        if(target)target.value=s.fx[field]
      }
    }
    validate();if(k==='cueAt')cueLabel()
  }
  holder.onchange=e=>{
    if(pin)setPin()
    const el=e.target,k=el.dataset.field
    if(k==='text'&&(s.fx.autoCounter||s.fx.autoAction)&&section==='Content'){
      const hasData=!!fields.querySelector('[data-field=values]')
      if(hasData!==(s.fx.chart==='Counter'))controls()
    }
    if(el.closest('.ml-aspect')){
      project.ratio=el.value
      if(all)playlist.ratio=el.value
      activeView.destroy()
      activeView=player(box);draw();return
    }
    if(el.tagName==='SELECT'&&k){
      const patch={[k]:el.value}
      if(k==='action'){
        patch.autoAction=false
        if(el.value==='Seats'){
          patch.chart='Counter';patch.unit='';patch.autoCounter=false
          if(!seatCount(s.fx))patch.values=s.text.match(/\b(\d{1,3})\s*(?:seats?|सीट)/i)?.[1]||''
          section='Content';mobileTab='Content';tabs()
        }else if(el.value!=='None'&&el.value!=='Petals'){patch.chart='None';patch.autoCounter=false}
      }
      if(k==='chart'&&s.fx.action!=='Petals'){patch.action='None';patch.autoAction=false}
      if(k==='object'&&el.value!=='Drop'&&s.fx.cueAt==='contact')patch.cueAt=0
      if(k==='plate'){
        const palettes={Paper:['#f6edda','#1d1d1b'],Ink:['#1b1c1e','#ffffff'],Studio:['#ff521c','#ffffff']}
        const pair=palettes[el.value]
        if(pair){patch.ground=pair[0];patch.ink=pair[1]}
        else patch.ink='#ffffff'
      }
      if(k==='chart'&&el.value!=='None'){
        if(target&&s.fx.chart==='None'&&s.fx.values===effect({}).values){
          patch.values=s.text.match(/\d+(?:[.,]\d+)*/g)?.map(n=>n.replaceAll(',','')).join(', ')||''
          patch.unit=s.text.match(/[₹$%€£]/)?.[0]||''
        }else if(el.value==='Counter'&&s.fx.values.split(',').length>2)patch.values='0, '+s.fx.values.split(',').pop().trim()
        if(section!=='Content'){section='Content';mobileTab='Content';tabs()}
      }
      change(patch,'',k!=='cue',true)
      if(k==='chart'&&el.value!=='None')fields.querySelector('[data-field=chart]').scrollIntoView({block:'center'})
      if(k==='cue'&&!muted)cue()
    }else if(el.type==='number'&&k&&(!el.validity.valid||!el.value))el.value=val(k)
    else if(el.type==='range'&&k&&['speed','power','delay','cutTime','cueAt'].includes(k)&&!reduced)play(true)
  }
  const activate=tab=>{
    if(tab!=='Presets')section=tab
    mobileTab=tab;tabs();controls()
    if(tab==='Presets')refit()
  }
  function assignMedia(role,ref,name){
    if(role==='bg')change({plate:'Photo',ink:s.fx.plate==='Photo'?s.fx.ink:'#ffffff',asset:ref,assetName:name},'',true,true)
    else change({overlay:ref},'',true,true)
  }
  const fileInput=$('#mlFile')
  fileInput.onchange=async()=>{
    const img=fileInput.files[0],role=fileInput.dataset.dest
    if(!img||uploadBusy)return
    fileInput.value='';uploadBusy=true
    const captured=s
    try{
      const check=await createImageBitmap(img);check.close()
      if(disposed||captured!==s)return
      const ref=await put(img,localID)
      if(disposed||captured!==s){await discardUpload(ref);return}
      files.push({name:img.name,ref,kind:'Upload'})
      assignMedia(role,ref,img.name)
    }catch{toast('Choose a valid PNG, WebP or JPEG.')}finally{uploadBusy=false}
  }
  holder.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const {example:i,section:tab,category,lab:id,mobile}=b.dataset
    if(id==='pin-start'||id==='pin-end'){
      leaveReel();stop();time=s.sec;draw()
      const point=id.slice(4)
      setPin(pin===point?'':point)
      return
    }
    if(pin)setPin()
    if(i!==undefined)return choose(+i)
    if(tab||mobile){if(all)stop();return activate(tab||mobile)}
    if(category){
      group=category;setActive('category',group)
      holder.querySelectorAll('[data-example]').forEach((item,i)=>item.hidden=group!=='All'&&recipes[i].category!==group)
      refit();return
    }
    if(id==='expand'){
      holder.classList.toggle('cinema')
      button('expand').setAttribute('aria-pressed',holder.classList.contains('cinema'))
    }
    if(id==='prev'||id==='next'){
      const ids=recipes.map((r,i)=>group==='All'||r.category===group?i:null).filter(x=>x!==null)
      const start=ids.indexOf(choice)
      choose(ids[start<0?0:(start+(id==='prev'?-1:1)+ids.length)%ids.length])
    }
    if(id==='play')frame?stop():play()
    if(id==='undo'||id==='redo')travel(id==='undo')
    if(id==='loop'){loop=!loop;transport()}
    if(id==='mute'||id==='audition'||id==='contact'){
      muted=id==='mute'?!muted:false
      if(!muted&&window.AudioContext){sound??=new AudioContext();sound.resume().catch(()=>{})}
      transport()
      if(id==='audition')cue()
      if(id==='contact')change({cueAt:'contact'},'',true,true)
    }
    if(id==='content')activate('Content')
    if(id==='foreground'){
      activate('Content')
      button('upload-prop').scrollIntoView({block:'center'})
    }
    if(id==='return'){state.returnScene=key;location.hash=origin}
    if(id==='save'||id==='download')saveMotion(id==='download')
    if(id==='remove')change({overlay:null,cueAt:s.fx.cueAt==='contact'?0:s.fx.cueAt},'',false,true)
    if(id==='enable')change({captions:true},'',false,true)
    if(id==='reset'){
      leaveReel();snapshot();stop()
      s=target?initial:example(choice)
      if(target)choice=-1
      time=s.sec*.52;sync()
    }
    if(id==='reel'){
      if(all){leaveReel();sync();return}
      snapshot();stop()
      playlist={...project,scenes:drafts.slice()}
      all=true;choice=0;s=playlist.scenes[0];time=0;sync();play(true)
    }
    if(id?.startsWith('upload-')){
      leaveReel();stop()
      fileInput.dataset.dest=id.slice(7);fileInput.click()
    }
    if(id?.startsWith('prop-')||id?.startsWith('bg-')){
      const [role,art]=id.split('-');assignMedia(role,file(art),titleCase(art))
    }
  }
  document.addEventListener('keydown',e=>{
    if(pin)setPin()
    if(e.key==='Escape')holder.classList.remove('cinema')
    if(e.target.closest('textarea,input,select,button'))return
    if(e.code==='Space'){e.preventDefault();frame?stop():play()}
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();stop()
      time=Math.max(0,Math.min(length(),time+(e.key==='ArrowRight'?1:-1)/60));draw()
    }
    if(e.key.toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();travel(!e.shiftKey)}
  },{signal:signal.signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal:signal.signal})
  sync()
  if(!reduced&&!target)play()
  return ()=>{disposed=true;signal.abort();cancelAnimationFrame(frame);cancelAnimationFrame(hover);sound?.close();activeView.destroy()
    if(!saved)for(const item of files)discardUpload(item.ref).catch(()=>{})
  }
}

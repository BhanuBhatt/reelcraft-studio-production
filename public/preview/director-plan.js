import {propose,contextFor,revise,explainChange,localEdit,isApproval,snapshot,photos,palettes,shotIndex} from './plan-engine.js'
import {discover,canDirect,directShots,discuss} from './director.js'
import {recording} from './direction.js'
import {cameras,lettering,cuts,sounds} from './motion.js'
import {visual,total} from './project.js'

const num=i=>String(i).padStart(2,'0')
const seconds=t=>Number(t.toFixed(2))+'s'
const stamp=t=>{const n=Math.round(t*10);return num(Math.floor(n/600))+':'+num(Math.floor(n/10)%60)+'.'+n%10}
const iconNames={undo:'Undo change',redo:'Redo change',back:'Back to Create',send:'Send message',stop:'Stop request'}
const photoName=s=>Object.keys(photos).find(name=>'assets/'+photos[name]+'.webp'===visual(s))
const visualName=s=>s.fx.action&&s.fx.action!=='None'?s.fx.action:s.fx.plate==='Photo'?photoName(s)||'Photo':s.direction.look
function intro(p){
  const usable=p.scenes.filter(s=>s.text)
  const first=usable[0],last=usable.at(-1)
  if(!first)return 'Choose an opening line to begin.'
  const shots=usable.filter(s=>s.fx.plate==='Photo'||s.overlay).length
  const quote=s=>'“'+s.text.slice(0,56).trim()+(s.text.length>56?'…':'')+'”'
  const theme=p.direction.palette==='Original'?(p.direction.style==='Auto style'?'Editorial':p.direction.style):p.direction.palette
  const language=/\b(?:hai|kya|kaise|kyun|tum|tumhe|ka|ki|aur|se|bhai|ye|bhi|mein|agar|agr|lagega|hain)\b|[\u0900-\u097f]/i.test(usable.slice(0,4).map(s=>s.text).join(' '))
  const pivot=usable.slice(1,-1).find(s=>s.fx.chart==='Counter'||s.direction.intent==='Turn'||s.direction.intent==='Punchline')
  const facts=[theme,seconds(total(p)),shots?shots+' library shot'+(shots===1?'':'s'):'Type-led'].join(' · ')
  const lines=[facts,quote(first)+' — '+visualName(first)+' · '+first.motion]
  if(pivot)lines.push(quote(pivot)+' — '+visualName(pivot)+' · '+pivot.fx.cut)
  if(last!==first)lines.push(quote(last)+' — '+last.fx.type+' · '+last.motion)
  lines.push(language?'Koi change chahiye ya isi plan pe banaun?':'Any changes, or should I build this cut?')
  return lines.join('\n\n')
}
export function planRoom({main,I,esc,toast,options,approve,back}){
  const life=new AbortController(),{signal}=life
  const $=q=>main.querySelector(q)
  const locked=!!(options.voice||options.times||options.length)
  const d=options.session??={project:null,log:[],before:[],after:[],index:0,remember:true,note:'',draft:'',pane:'board'}
  let work=null,model='',expanded=-1
  const button=(id,body,cls='',attrs='')=>'<button type="button" data-plan="'+id+'" class="'+cls+'" '+(iconNames[id]?'aria-label="'+iconNames[id]+'" title="'+iconNames[id]+'" ':'')+attrs+'>'+body+'</button>'
  const icon=(id,name=id)=>button(id,I(name,17),'rp-icon')
  const getModel=()=>model==='Azure AI'
  const line=(text,user=false)=>{d.log.push({text,user});if(d.log.length>30)d.log.shift();chat()}
  function chat(){
    const box=$('.rp-thread')
    if(!box)return
    box.innerHTML=d.log.map(m=>'<div class="'+(m.user?'rp-mine':'rp-answer')+'">'+(m.user?'':'<b>'+I('sparkle',14)+' Director</b>')+esc(m.text)+'</div>').join('')+
      (work?'<div class="rp-working" role="status">'+I('repeat',14)+' Working on your plan… '+button('stop','Stop')+'</div>':'')
    box.scrollTop=box.scrollHeight
  }
  function state(){
    for(const b of main.querySelectorAll('[data-plan],.rp-fields input,.rp-fields textarea,.rp-fields select,.rp-memory input,.rp-theme select')){
      const k=b.dataset.plan
      b.disabled=!!work&&!['back','stop','board','chat'].includes(k)||k==='undo'&&!d.before.length||k==='redo'&&!d.after.length
    }
    const directButton=$('[data-plan=direct]')
    if(directButton)directButton.hidden=!!d.before.length
    const input=$('#planInput')
    if(input)input.disabled=!!work
  }
  const select=(name,choices,current,label)=>'<label>'+label+'<select data-field="'+name+'">'+choices.map(v=>'<option '+(v===current?'selected':'')+' value="'+esc(v)+'">'+esc(v||'Keep current')+'</option>').join('')+'</select></label>'
  function fields(s,i){
    return '<div class="rp-fields" data-index="'+i+'">'+
      (s.text?'<label class="wide">Caption<textarea rows="2" maxlength="8000" data-field="text">'+esc(s.text)+'</textarea></label>':'')+
      select('motion',cameras,s.motion,'Camera')+select('type',lettering,s.fx.type,'Type')+
      (i?select('cut',cuts,s.fx.cut,'Transition'):'')+select('cue',sounds,s.fx.cue,'Sound')+
      select('photo',['',...Object.keys(photos)],'','Replace with photo')+
      (!locked?'<label>Duration in seconds<input data-field="sec" type="number" min="0.5" max="3600" step=".01" value="'+s.sec+'"></label>':'')+
      '<label class="wide">Image prompt · for Assets<textarea rows="3" maxlength="800" data-field="prompt">'+esc(s.prompt)+'</textarea></label></div>'
  }
  function board(reveal=false){
    const p=d.project,container=$('.rp-scroll')
    const previous=container.scrollTop
    let t=0
    const chips=p.scenes.map((s,i)=>{
      const time=stamp(t);t+=s.sec
      const src=s.overlay||(s.fx.plate==='Photo'?visual(s):'')
      const chip=src?'<img src="'+esc(src)+'" alt="" loading="lazy">':'<strong>'+esc((s.text||'…').trim().split(/\s+/).slice(0,2).join(' '))+'</strong>'
      const title=visualName(s)
      const details=[title,s.motion,s.fx.type,s.fx.cue==='Off'?'':s.fx.cue].filter(Boolean).join(' · ')
      return '<article class="rp-shot '+(i===d.index?'active':'')+'" id="rpShot'+i+'">'+
        button('select','<span class="rp-thumb" style="background:'+esc(s.fx.ground)+';color:'+esc(s.fx.ink)+'">'+chip+'</span>'+
          '<span class="rp-copy"><small><b>'+num(i+1)+' &nbsp; '+esc(s.direction.intent)+'</b><time>'+time+' · '+seconds(s.sec)+'</time></small><strong>'+esc(s.text||'Hold frame')+'</strong><span>'+esc(details)+'</span></span>',
          'rp-select','data-index="'+i+'" aria-pressed="'+(i===d.index)+'"')+
        button('fields',I(expanded===i?'close':'edit',15),'rp-icon rp-edit','data-index="'+i+'" aria-label="Edit shot '+(i+1)+'" aria-expanded="'+(expanded===i)+'"')+
        (expanded===i?fields(s,i):'')+'</article>'
    })
    const style=p.direction.style==='Auto style'?'Adaptive':p.direction.style
    const palette=p.direction.palette
    container.innerHTML='<div class="rp-inner"><div class="rp-summary"><div><h1>Shot plan</h1><span>'+p.scenes.length+' shots · '+seconds(total(p))+' · '+esc(p.ratio)+' · '+esc(p.direction.timing)+'</span></div>'+
      '<div class="rp-theme"><i style="background:'+esc(palettes[palette]?.[0]||p.scenes[0].fx.ground)+'"></i>'+
      '<select aria-label="Color theme" id="planPalette">'+['Original',...Object.keys(palettes)].map(k=>'<option value="'+k+'" '+(k===palette?'selected':'')+' '+(k==='Original'&&palette!=='Original'?'disabled':'')+'>'+(k==='Original'?esc(style):k)+'</option>').join('')+'</select></div></div>'+
      chips.join('')+'</div>'
    container.scrollTop=previous
    if(reveal)$('#rpShot'+d.index)?.scrollIntoView({block:'nearest'})
    $('.rp-target').textContent='Shot '+num(d.index+1)
    $('.rp-pane').dataset.pane=d.pane
    $('.rp-engine').textContent=p.direction.engine
    state()
  }
  function history(next,index=d.index){
    d.before.push({p:d.project,index:d.index})
    if(d.before.length>32)d.before.shift()
    d.after.length=0
    d.project=next;d.index=index
  }
  function travel(redo){
    const from=redo?d.after:d.before,to=redo?d.before:d.after
    if(!from.length)return
    to.push({p:d.project,index:d.index})
    const item=from.pop()
    d.project=item.p;d.index=item.index;expanded=-1
    board(true);line(redo?'Restored the edit.':'Undid the last edit.')
  }
  function change(op,reply='',manual=false){
    const next=revise(d.project,op,locked)
    if(JSON.stringify(next.scenes)===JSON.stringify(d.project.scenes)&&next.direction.palette===d.project.direction.palette){
      if(!manual)line('Those settings are already in place.')
      return
    }
    history(next,op.index)
    if(!manual)expanded=-1
    if(!manual)board(true)
    else{
      const s=next.scenes[d.index]
      $('#rpShot'+d.index+' .rp-copy>span').textContent=[visualName(s),s.motion,s.fx.type,s.fx.cue==='Off'?'':s.fx.cue].filter(Boolean).join(' · ')
      if('text' in op.fields||'photo' in op.fields||'sec' in op.fields){
        const controls=$('.rp-fields')
        const el=$('#rpShot'+d.index)
        el.querySelector('.rp-copy>strong').textContent=s.text||'Hold frame'
        if(controls)controls.querySelector('[data-field=prompt]').value=s.prompt||''
        if(op.fields.photo){
          const img=document.createElement('img')
          img.src=visual(s);img.alt=''
          el.querySelector('.rp-thumb').replaceChildren(img)
        }else if(el.querySelector('.rp-thumb strong'))el.querySelector('.rp-thumb strong').textContent=s.text.split(/\s+/).slice(0,2).join(' ')
        if('sec' in op.fields){
          let elapsed=0
          next.scenes.forEach((shot,i)=>{
            $('#rpShot'+i+' time').textContent=stamp(elapsed)+' · '+seconds(shot.sec)
            elapsed+=shot.sec
          })
          $('.rp-summary span').textContent=next.scenes.length+' shots · '+seconds(elapsed)+' · '+next.ratio+' · '+next.direction.timing
        }
      }
      state()
    }
    if(!manual)line([reply,explainChange(op)].filter(Boolean).join('\n'))
  }
  async function request(fn){
    const task=work=new AbortController()
    state();chat()
    try{await fn(task.signal)}
    catch(e){if(!signal.aborted&&!task.signal.aborted)line(e.message||'The request failed. Your plan is unchanged.')}
    finally{if(!signal.aborted&&work===task){work=null;state();chat()}}
  }
  function offerModel(){
    const tools=$('.rp-model')
    if(!tools||!model)return
    const ai=canDirect(options.lines)&&!d.before.length&&d.project.direction.engine==='Local rules'
    tools.innerHTML=(ai?button('direct',I('layers',14)+'Plan shots with '+model,'rp-ai'):'')+
      '<label><input type="checkbox" id="planAIEnabled"> Use '+model+' for other requests</label>'+
      (getModel()?'<small>Shot planning sends the script. Chat sends your request, one shot and enabled preferences to Azure.</small>':'')
  }
  function send(){
    const msg=$('#planInput').value.trim()
    if(!msg||work)return
    $('#planInput').value='';d.draft=''
    if(isApproval(msg))return finish()
    line(msg,true)
    if(/^(undo|undo karo|wapas|pichla)$/i.test(msg))return d.before.length?travel(false):line('There are no earlier edits.')
    if(/^redo$/i.test(msg))return d.after.length?travel(true):line('There is no edit to restore.')
    if(/^(what is the plan|plan|summary|plan bata|plan bta)[? ]*$/i.test(msg))return line(intro(d.project))
    const p=d.project
    try{
      const op=localEdit(p,d.index,msg)
      if(op)return change(op)
      const index=shotIndex(p,d.index,msg),s=p.scenes[index]
      if(!s)throw Error('Choose an existing shot.')
      if(/^(?:what (?:theme|style)|theme kya|kons[ai] theme|style kya|which theme)/i.test(msg))return line('Current look · '+(p.direction.palette==='Original'?p.direction.style:p.direction.palette)+'\nAvailable themes · '+Object.keys(palettes).join(', '))
      if($('#planAIEnabled')?.checked){
        return request(async token=>{
          const result=await discuss(contextFor(p,s,d),msg,token,getModel())
          token.throwIfAborted()
          if(Object.keys(result.changes).length)change({index,fields:result.changes},result.reply)
          else line(result.reply)
        })
      }
      if(/\b(why|kyu|kyun|explain|reason)\b/i.test(msg))return line('Shot '+(index+1)+' · '+s.direction.reason+' Current direction uses '+s.motion.toLowerCase()+' and '+s.fx.type.toLowerCase()+'.')
      line('No changes yet. Try “hook punchy bana”, “all scenes slow” or “scene 2 text yellow”. '+(model?'Enable '+model+' for free-form feedback.':'Free-form discussion needs a connected model.'))
    }catch(e){line(e.message)}
  }
  function finish(){
    if(work)return
    if($('#planInput').value.trim())return toast('Send or clear the pending message first.')
    approve(snapshot(d.project,d))
  }
  function direct(){
    if(d.before.length)return line('Undo your manual edits first to let the model plan the full script.')
    if(!model||!canDirect(options.lines))return
    return request(async token=>{
      const shots=await directShots(options.lines,options.style,options.ratio,token,getModel())
      token.throwIfAborted()
      history(propose(options,shots,model))
      expanded=-1;board();line(intro(d.project))
    })
  }
function layout(){
    main.innerHTML='<div class="rp"><header class="rp-bar"><div>'+icon('back','left')+'<h2>Director <em>plan</em></h2></div><span>'+esc(options.name)+'</span><div>'+icon('undo')+icon('redo')+
      button('approve',I('check',16)+'Approve & create','primary')+'</div></header>'+
      '<div class="rp-pane" data-pane="'+d.pane+'"><nav>'+button('board',I('layers',15)+'Shot plan')+button('chat',I('chat',16)+'Director chat')+'</nav>'+
      '<section class="rp-scroll" aria-label="Storyboard"></section>'+
      '<aside class="rp-side"><div class="rp-heading"><h2>'+I('sparkle',17)+' Director</h2><span class="rp-engine"></span></div>'+
      '<div class="rp-thread" role="log" aria-live="polite"></div>'+
      '<div class="rp-bottom"><div class="rp-suggestions">'+['Hook punchy bana','Dark red theme','SFX off'].map(v=>button('suggest',v)).join('')+'</div>'+
      '<div class="rp-input"><textarea id="planInput" maxlength="600" rows="2" aria-label="Message the director" placeholder="Describe a change, or say yes…">'+esc(d.draft)+'</textarea><div>'+
      button('focus',I('layers',13)+'<span class="rp-target"></span>')+icon('send')+'</div></div>'+
      '<details class="rp-memory"><summary>'+I('history',15)+' Project memory <span></span>'+I('down',13)+'</summary>'+
      '<label><input type="checkbox" id="planRemember" '+(d.remember?'checked':'')+'> Remember direction in this project</label>'+
      '<input id="planNote" type="text" maxlength="240" aria-label="Creative preferences" placeholder="e.g. Hinglish, realistic photos, dry humour" value="'+esc(d.note)+'">'+
      '<small>Saved with the local editor draft. Turning this off clears the note and stops sharing preferences. Your scenes stay intact.</small></details>'+
      '<div class="rp-model"></div></div></aside></div></div>'
    memory();board();chat()
    main.addEventListener('click',click,{signal})
    main.addEventListener('change',inputChange,{signal})
    $('#planInput').addEventListener('input',e=>d.draft=e.target.value,{signal})
    $('#planNote').addEventListener('input',e=>d.note=e.target.value,{signal})
    $('#planInput').addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}
    },{signal})
    discover().then(c=>{
      if(signal.aborted)return
      model=c.local?'On-device AI':c.text?'Azure AI':''
      offerModel();state()
    })
  }
  function memory(){
    $('.rp-memory summary span').textContent=d.remember?'On':'Off'
    $('#planNote').hidden=!d.remember
    if(!d.remember){d.note='';$('#planNote').value=''}
  }
  function inputChange(e){
    if(work)return
    const el=e.target,k=el.dataset.field
    try{
      if(el.id==='planRemember'){d.remember=el.checked;memory()}
      if(el.id==='planPalette')change({index:d.index,overall:el.value,fields:{}})
      if(k&&!(k==='photo'&&!el.value))change({index:Number(el.closest('.rp-fields').dataset.index),fields:{[k]:k==='sec'?Number(el.value):el.value}},'',true)
    }catch(err){toast(err.message);board()}
  }
  function click(e){
    const b=e.target.closest('[data-plan]')
    if(!b||b.disabled)return
    const k=b.dataset.plan
    if(k==='back')return back()
    if(k==='stop'){work?.abort();work=null;state();return line('Stopped. The draft is unchanged.')}
    if(['board','chat','focus'].includes(k)){
      d.pane=k==='chat'?'chat':'board';$('.rp-pane').dataset.pane=d.pane
      if(k==='focus')$('#rpShot'+d.index)?.scrollIntoView({block:'center',behavior:'smooth'})
      if(k==='chat')chat()
      return
    }
    if(work)return
    if(k==='select'||k==='fields'){
      d.index=Number(b.dataset.index)
      expanded=k==='fields'&&expanded!==d.index?d.index:-1
      return board(k==='fields')
    }
    if(k==='suggest'){
      if($('#planInput').value.trim())return toast('Send or clear the pending message first.')
      $('#planInput').value=b.textContent;return send()
    }
    if(k==='undo'||k==='redo')return travel(k==='redo')
    if(k==='direct')return direct()
    if(k==='approve')return finish()
    if(k==='send')return send()
  }
  async function prepare(){
    if(options.voice&&!options.decoded){
      main.innerHTML='<div class="dr-wait"><section>Reading voiceover pauses…<a href="#create">Cancel</a></section></div>'
      try{
        const track=await recording(options.voice.file,signal)
        signal.throwIfAborted()
        Object.assign(options,{length:track.length,pauses:track.pauses,decoded:true})
      }catch{
        if(signal.aborted)return
        if(!options.voice.duration)throw Error('Unable to read this audio file. Choose a playable recording.')
        options.length=options.voice.duration;options.decoded=true
      }
    }
    if(!d.project){
      d.project=propose(options)
      d.index=Math.max(0,d.project.scenes.findIndex(s=>!!s.text))
      d.log.push({text:intro(d.project)})
    }
    layout()
  }
  prepare().catch(e=>{
    if(!signal.aborted)main.innerHTML='<div class="dr-wait"><section><h2>Review your input</h2><p>'+esc(e.message)+'</p><a class="outline" href="#create">Back to Create</a></section></div>'
  })
  return ()=>{life.abort();work?.abort()}
}

import { mountPlayer, unwrap } from './code-player.js'

export function codeWorkspace({$,I,esc,state,main,action,ic,toast,time,logo},project,storeDraft,saveAs){
  const files=state.media['files:'+project.id]??=new Map()
  const missing=new Set()
  let player,duration=0,running=false,dirty=false,sequence=0
  main.innerHTML=`
    <div class="studio-top">
      <div class="row">${logo}<a class="to-projects" aria-label="My projects" href="#projects">${I('folder',16)} <span>My projects</span></a></div>
      ${action('rename','<span id="projectTitle">'+esc(project.name)+'</span>'+I('edit',15),'project-title')}
      <div class="row">${action('saveCode',I('download',16)+'Download HTML','outline')}</div>
    </div>
    <section class="coding">
      <div class="code-preview">
        <div class="stage-mat"><div id="canvas" class="aspect${project.ratio.replace(':','')}"></div></div>
        <div class="timeline">
          <div class="transport"><span id="engine">HTML</span><div class="row">
            ${ic('restartCode','repeat','Replay')}
            ${action('play',I('play',18,true),'roundplay','','Play')}
          </div><span id="position"></span></div>
          <input type="range" id="seek" aria-label="Playhead" min="0" step="0.01" value="0" disabled>
        </div>
      </div>
      <aside class="code-panel">
        <div class="row heading"><h3>${I('code',19)} HTML / GSAP</h3>${action("fullCode",I("expand",16),"iconbtn mobileOnly","","Expand editor")}${action('runCode',I('play',14,true)+'Run preview','primary')}</div>
        <div class="code-status" role="status"></div>
        <textarea id="code" class="mono" wrap="off" aria-label="HTML and GSAP code" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Paste your HTML reel here…"></textarea>
        <small>Ctrl / ⌘ + Enter to run</small>
        <div class="code-media"><div class="row heading"><b>Images</b>
          ${action('codeCut',I('cut',15)+'Cutout','tiny')}
          ${action('attachCodeImages',I('plus',16)+'Add images','outline')}
          <input type="file" id="codeFiles" accept="image/*" multiple hidden>
        </div><small id="fileStatus"></small></div>
      </aside>
    </section>`
  $('#code').value=project.code
  function showStatus(text,kind=''){
    const status=$('.code-status')
    status.className='code-status '+kind
    status.textContent=text
  }
  function showMedia(){
    $('#fileStatus').textContent=
      (files.size ? files.size+' attached for this session. ' : '')+
      (missing.size ? 'Missing images: '+[...missing].join(', ') : '')
  }
  function setState(event){
    if(event.duration!==undefined){
      duration=event.duration
      $('#engine').textContent=event.engine
      $('#seek').max=duration
      $('#seek').disabled=!duration
      $('.roundplay').disabled=!duration
      if(!dirty)showStatus(duration?'Preview ready':'HTML preview · No GSAP or CSS timeline found.','ready')
      if(project.duration!==duration){project.duration=duration;storeDraft()}
    }
    if(event.running!==undefined)running=event.running
    const t=event.t??0
    const b=$('.roundplay')
    const name=running?'Pause':'Play'
    if(b.title!==name){
      b.title=name;b.setAttribute('aria-label',name)
      b.innerHTML=I(running?'pause':'play',18,true)
    }
    $('#seek').value=t
    $('#seek').style.setProperty('--progress',(duration?t/duration*100:0)+'%')
    $('#position').textContent=duration?time(t)+' / '+time(duration):'—'
  }
  let saveTimer
  function flush(){
    if(!saveTimer)return
    clearTimeout(saveTimer);saveTimer=null;storeDraft()
  }
  window.addEventListener('pagehide',flush)
  function run(){
    clearTimeout(saveTimer);saveTimer=null
    sequence++
    if($('.coding').classList.contains('show-source')){
      $('.coding').classList.remove('show-source')
      $('[data-action=fullCode]').setAttribute('aria-label','Expand editor')
      $('.code-preview').scrollIntoView({block:'nearest'})
    }
    player?.dispose()
    missing.clear()
    dirty=false;duration=0;running=false
    showMedia()
    storeDraft()
    const host=$('#canvas')
    host.replaceChildren()
    $('#seek').disabled=true
    $('.roundplay').disabled=true
    $('#engine').textContent='HTML'
    setState({t:0,running:false})
    showStatus('Starting preview…')
    player=mountPlayer({host,files,source:project.code,ratio:project.ratio,
      onState:setState,
      onError:msg=>{
        duration=0
        setState({t:0,running:false})
        showStatus(msg,'error')
        host.innerHTML='<div class="code-error">'+I('code',28)+'<b>Check your code</b><span>Fix the error and run again.</span></div>'
        $('.roundplay').disabled=true
        $('#seek').disabled=true
      },
      onMissing:name=>{if(missing.size<40){missing.add(name);showMedia()}}
    })
  }
  $('#codeFiles').onchange=async e=>{
    const current=sequence
    const images=[...e.target.files].filter(f=>f.type.startsWith('image/'))
    e.target.value=''
    try{
      const additions=await Promise.all(images.map(f=>new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve([f.name,reader.result])
        reader.onerror=reject
        reader.readAsDataURL(f)
      })))
      if(current!==sequence)return
      for(const [name,src] of additions)files.set(name,src)
      if(additions.length)run()
    }catch{toast('Could not load the selected images.')}
  }
  run()
  return {
    run,
    play(){if(dirty)run();else player.send(running?'pause':'play')},
    pause(){player?.send('pause')},
    replay(){if(dirty||!duration)run();else player.send('replay')},
    download(){if(project.code.trim())saveAs(unwrap(project.code),'reelcraft.html','text/html');else toast('Add some HTML first.')},
    input(el){
      if(el.id==='seek')player.send('seek',+el.value)
      if(el.id!=='code')return
      player.send('pause')
      dirty=true
      project.code=el.value
      clearTimeout(saveTimer)
      saveTimer=setTimeout(flush,260)
      showStatus('Edited · Run preview to see your changes.')
    },
    dispose(){flush();window.removeEventListener('pagehide',flush);sequence++;player?.dispose()}
  }
}

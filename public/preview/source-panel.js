import {standalone,standaloneSource} from './render.js'

// Live projection of the project. Never store a second copy of embedded media in a storyboard.
export function sourcePanel(body,project,{I,toast,edit,scene}){
  body.innerHTML=`<div class="src-pane">
    <div class="src-tools"><b>Reel.html</b>
      <button data-src="view" aria-label="Show embedded media code" title="Show embedded media code" disabled>${I('layers',15)}</button>
      <button data-src="copy" disabled>${I('copy',14)}Copy</button>
      <button data-src="save" disabled>${I('download',14)}HTML</button>
    </div>
    <textarea aria-label="Reel HTML and GSAP" readonly wrap="off" spellcheck="false" placeholder="Embedding media…"></textarea>
    <small role="status" hidden></small>
    ${edit?'<div class="src-tools"><button data-src="scene">Scene JSON</button><button data-src="edit" class="primary" disabled>'+I('code',15)+'Edit copy</button></div>':''}
  </div>`
  const pane=body.firstElementChild
  const area=pane.querySelector('textarea')
  const notice=pane.querySelector('small')
  const show=text=>{notice.hidden=!text;notice.textContent=text}
  pane.onclick=async e=>{
    const key=e.target.closest('button')?.dataset.src
    if(key==='view'){
      const button=e.target.closest('button')
      const on=button.getAttribute('aria-pressed')!=='true'
      button.setAttribute('aria-pressed',String(on))
      button.title=on?'Show linked source':'Show embedded media code'
      button.setAttribute('aria-label',button.title)
      const top=area.scrollTop
      area.value=on?bundled:standaloneSource(snapshot)
      area.scrollTop=top
    }
    if(key==='scene')return scene()
    if(key==='edit')return edit(bundled)
    if(key==='save'){
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([bundled],{type:'text/html;charset=utf-8'}))
      link.download='Reel.html';link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),5000)
    }
    if(key==='copy'){
      try{await navigator.clipboard.writeText(bundled||area.value);toast('HTML copied')}
      catch{if(bundled)area.value=bundled;area.focus();area.select();toast('Code selected. Use Copy on your device.')}
    }
  }
  const snapshot={...project,scenes:project.scenes.slice()}
  // Give immediate access to timing, code and text even if a local upload has gone missing.
  area.value=standaloneSource(snapshot)
  let bundled=''
  standalone(snapshot).then(html=>{
    if(!pane.isConnected)return
    bundled=html
    pane.querySelectorAll('button').forEach(b=>b.disabled=false)
  }).catch(error=>{
    if(!pane.isConnected)return
    show(error.message+' Showing linked source.')
    pane.querySelector('[data-src="copy"]').disabled=false
  })
}

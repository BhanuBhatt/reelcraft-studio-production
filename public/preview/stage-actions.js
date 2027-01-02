// A scene can own a small, independently timed group of transparent objects.
// All arrays hold media references in the editor and image indices in the export.
export const actions=['None','Petals','Balance','Salute','Seats','Throne']
export const props={Cash:'assets/p-cash.webp',Throne:'assets/p-throne.webp',Cannon:'assets/p-salute.webp',Chair:'assets/p-chamber.webp'}
const parts={Balance:[props.Cash,props.Throne],Salute:[props.Cannon],Seats:[props.Chair],Throne:[props.Throne]}
export function layerRefs(s){
  const name=s.fx?.action
  if(s.fx?.parts&&['Layers','Balance','Grid','Stamp','Split','Drop','Dust'].includes(name))return s.fx.parts.map((_,i)=>s['part'+i]||null)
  return (Object.hasOwn(parts,name)?parts[name]:[]).map((ref,i)=>s['part'+i]||ref)
}

export function seatCount(f){
  const [first,last,...extra]=String(f.values).split(',').map(Number)
  const count=last??first
  return !extra.length&&(last===undefined||first===0)&&!f.unit&&Number.isInteger(count)&&count>0&&count<=200?count:0
}

// The beam pivots around the fixed post. The chains stay nearly vertical in world space.
export function balancePose(p){
  const ease=(t,d)=>1-Math.exp(-6*Math.max(0,t/d))*(Math.cos(10*Math.max(0,t/d))+.55*Math.sin(10*Math.max(0,t/d)))
  const landing=(at)=>{
    const n=Math.min(1,Math.max(0,1+(p-at)/.145))
    const r=Math.max(0,p-at)
    return {drop:(n*n-1)*230-10*Math.exp(-28*r)*Math.abs(Math.sin(48*r)),alpha:Math.min(1,n*4),
      sway:Math.sin(r*31)*Math.exp(-9*r)*6}
  }
  const left=landing(.16),right=landing(.51)
  const angle=-12*ease(p-.16,.39)+25*ease(p-.51,.45)
  return {angle,left,right}
}

// Distribute an exact number of seats around concentric arcs, from back to front.
export function seatPlan(count){
  const rows=Math.max(1,Math.round(Math.sqrt(count/4.2)))
  const radii=Array.from({length:rows},(_,i)=>44-30*i/rows)
  const span=radii.reduce((a,b)=>a+b,0)
  let remaining=count
  const result=[]
  radii.forEach((r,i)=>{
    const n=i===rows-1?remaining:Math.round(count*r/span)
    remaining-=n
    const size=Math.min(14,27/rows,2.3*r/n)
    for(let j=0;j<n;j++){
      const a=2.55*((j+.5)/n-.5)
      result.push({x:50+Math.sin(a)*r,y:78-Math.cos(a)*r*1.15+i*1.8,size,angle:a*34})
    }
  })
  return result
}
export const actionCSS=String.raw`
.rc-action{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.rc-scene[data-action]:not([data-action=Petals]) .rc-action{background:radial-gradient(ellipse at 50% 40%,#6f401742,#100700b8 85%),linear-gradient(180deg,#12080072,#170900a6)}
.rc-action .rc-set{position:absolute;left:50%;top:41%;width:95%;aspect-ratio:1;container-type:inline-size;transform-origin:center}
.rc-scene[data-ratio="1:1"] .rc-set{width:69%}
.rc-scene[data-ratio="16:9"] .rc-set{width:40%}
.rc-scene[data-action]:not([data-action=Petals]) .rc-type{top:auto;bottom:11%;width:86%;left:7%;transform:none;text-align:center!important;line-height:1.12;color:#fff8e8;text-shadow:0 .6cqw 1.4cqw #160b01db}
.rc-scene[data-action]:not([data-action=Petals]) .rc-meta,.rc-scene[data-action]:not([data-action=Petals]) .rc-note{display:none}
.rc-action .rc-petal{position:absolute;border-radius:5% 90% 25% 85%;background:linear-gradient(40deg,#e77110,#ffb713 50%,#ffe87a 85%);box-shadow:0 .28cqw .45cqw #803b0644}
.rc-action .rc-set>*{position:absolute}
.rc-set{--gold:linear-gradient(#b76c18,#ffeb9c 17%,#e5a348 35%,#844114 65%,#ffdb81 84%,#692c07);--post:linear-gradient(90deg,#8d4305,#f0bd5a 15%,#ffeab2 30%,#cf8520 49%,#743807 79%,#db9640)}
.rc-foot,.rc-post,.rc-beam,.rc-pan,.rc-hub{background:var(--gold);box-shadow:0 1cqw 1.6cqw #15080080}
.rc-foot{width:33%;height:6%;border-radius:50%;left:33.5%;top:83%}
.rc-foot:before,.rc-post:before,.rc-post:after,.rc-beam:before,.rc-beam:after,.rc-pan:after{content:'';position:absolute;background:var(--gold);border-radius:50%}
.rc-foot:before{inset:-40% 18% 35%}
.rc-post{left:48.2%;top:15%;width:3.6%;height:69%;background:var(--post)}
.rc-post:before{inset:-6% -38% 90%;background:var(--post)}
.rc-post:after{inset:91% -95% 2%}
.rc-beam{left:18%;top:24%;width:64%;height:2.4%;border-radius:2cqw}
.rc-beam:before,.rc-beam:after{width:5.5%;aspect-ratio:1;top:-25%;background:radial-gradient(circle at 35% 25%,#fff9bb,#d28922 45%,#502000)}
.rc-beam:before{left:-2.75%}.rc-beam:after{right:-2.75%}
.rc-hub{width:7%;height:7%;left:46.5%;top:21.7%;border-radius:50%;background:radial-gradient(circle at 36% 32%,#fffacc,#f7cc72 18%,#904700 49%,#ffdc7b 64%,#522403 72%)}
.rc-pan-arm{position:absolute;width:50%;top:50%;height:1780%;transform-origin:50% 0}
.rc-pan-arm:before,.rc-pan-arm:after{content:'';position:absolute;left:49%;top:0;height:106%;width:2%;background:repeating-linear-gradient(0deg,#fff3ae 0 .39cqw,#b07b33 .4cqw .8cqw);transform-origin:50% 0;transform:rotate(19deg);border-radius:50%}
.rc-pan-arm:after{transform:rotate(-19deg)}
.rc-pan{position:absolute;height:10%;bottom:-5%;width:102%;left:-1%;border-radius:50%}
.rc-pan:after{inset:4% 2% 45%;background:linear-gradient(#5d3110,#d39335,#ffedb0)}
.rc-stage .rc-set .rc-part,#canvas.rc-stage .rc-set .rc-part{position:absolute;inset:auto;object-fit:contain;filter:drop-shadow(0 1.8cqw 1.4cqw #15070091);transform-origin:50% 98%}
.rc-stage .rc-pan-arm .rc-part,#canvas.rc-stage .rc-pan-arm .rc-part{height:79%;bottom:-3%;width:93%;left:3.5%;object-position:center bottom}
.rc-stage .rc-set .rc-shell,#canvas.rc-stage .rc-set .rc-shell{width:72%;height:66%;left:14%;top:17%}
.rc-flash{width:20%;aspect-ratio:1;border-radius:50%;background:radial-gradient(#ffffff,#ffde8e 9%,#ff9029a6 27%,transparent 70%);mix-blend-mode:screen}
.rc-smoke{background:radial-gradient(ellipse,#fff3d8ae,transparent 65%);width:37%;height:29%;border-radius:50%}
.rc-arena{inset:18% 1% 8%;border-radius:50%;background:repeating-radial-gradient(ellipse at center,#ffe1982b 0 .25cqw,transparent .38cqw 7cqw),radial-gradient(ellipse,#1e624b,#062c25 70%);box-shadow:inset 0 0 0 .8cqw #cd963d,inset 0 0 0 1.1cqw #ffe898,inset 0 0 9cqw #111a0ec9,0 3cqw 6cqw #180803a0}
.rc-stage .rc-set .rc-seat,#canvas.rc-stage .rc-set .rc-seat{filter:drop-shadow(0 .65cqw .38cqw #0e0906ba)}
.rc-count{position:absolute;top:3%;width:100%;text-align:center;font:italic 400 16cqw/1.15 Fraunces,serif;color:#ffe39c;text-shadow:0 1cqw 3cqw #130800;font-variant-numeric:tabular-nums}
.rc-scene[data-action] .rc-action.rc-designed{background:none}
.rc-scene[data-action]:has(.rc-designed) .rc-type{color:var(--rc-ink);text-shadow:none}
.rc-scene[data-action][data-plate=Photo]:has(.rc-designed) .rc-type{text-shadow:0 .4cqw 1.2cqw #000b}
.rc-designed .rc-set{--gold:linear-gradient(var(--rc-pop),color-mix(in srgb,var(--rc-pop),white 55%) 20%,var(--rc-pop) 36%,color-mix(in srgb,var(--rc-pop),black 38%));--post:var(--gold)}
.rc-designed .rc-hub,.rc-designed .rc-beam:before,.rc-designed .rc-beam:after,.rc-designed .rc-pan:after,.rc-designed .rc-pan-arm:before,.rc-designed .rc-pan-arm:after{background:var(--gold)}
.rc-designed .rc-petal{background:var(--rc-pop);border-radius:50%;box-shadow:none;opacity:.42}
.rc-action .rc-piece{position:absolute;object-fit:contain;height:auto;max-height:49%;filter:drop-shadow(0 1.8cqw 1.6cqw #0004)}
.rc-action.rc-designed .rc-piece.rc-proof{border:1px dashed currentColor;background:linear-gradient(135deg,color-mix(in srgb,var(--rc-pop) 22%,var(--rc-color)),var(--rc-color));box-shadow:inset 0 0 0 .65cqw #ffffff16;border-radius:3cqw;min-height:17%;gap:1cqw;font-size:3.5cqw;line-height:1.15}
.rc-piece.rc-proof:before{content:'◫';font:6cqw sans-serif;color:var(--rc-pop)}
.rc-proof{display:grid;place-items:center;border:solid .22cqw currentColor;border-radius:1.4cqw;color:var(--rc-ink);background:var(--rc-color);font-size:3.2cqw;text-align:center;overflow-wrap:anywhere;padding:3%;min-height:14%}
.rc-matrix{position:absolute;inset:24% 10% 33%;display:grid;gap:.5cqw}
.rc-matrix .rc-unit{width:100%;height:100%;object-fit:contain;min-width:0;min-height:0}
.rc-matrix i{background:var(--rc-pop);border-radius:.4cqw}
.rc-total{position:absolute;top:6%;width:100%;text-align:center;font-size:8cqw;color:var(--rc-ink);font-variant-numeric:tabular-nums}
.rc-panel-door{position:absolute;top:0;width:50.2%;height:100%;background:linear-gradient(112deg,var(--rc-color),color-mix(in srgb,var(--rc-color),var(--rc-pop) 25%));box-shadow:0 0 4cqw #0005;outline:solid .23cqw var(--rc-pop)}
.rc-door-img,.rc-document-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rc-leaf{position:absolute;left:50%;top:39%;width:62%;height:44%;background:var(--rc-ink);box-shadow:0 2cqw 4cqw #0004;border-radius:.7cqw;padding:6%}
.rc-stroke{background:var(--rc-color);height:4%;margin-bottom:5%;opacity:.5}
.rc-stroke:first-child{width:54%;height:8%;opacity:.92}
.rc-seal{position:absolute;right:9%;bottom:12%;width:34%;aspect-ratio:1;display:grid;place-items:center;background:var(--rc-color);color:var(--rc-pop);border:.7cqw double;border-radius:50%;font:700 10cqw/1 sans-serif;overflow:hidden}
.rc-seal:has(img){background:none;border:0;border-radius:0}
`
// Every property is sampled from absolute scene time, including non-monotonic seeks.
export function mountAction(host,s,node){
  host.replaceChildren()
  const {action:name}=s.fx
  const clamp=t=>Math.min(1,Math.max(0,t))
  const pop=t=>1-Math.pow(1-clamp(t),3)
  const fix=n=>+n.toFixed(3)
  host.hidden=!name||name==='None'
  host.classList.remove('rc-designed')
  if(host.hidden)return
  // These layers are trusted host nodes. Generated code gets timing and slot
  // names only. Missing images keep their slot, so later uploads need no AI.
  const parts=s.fx.parts||[]
  const skin=s.fx.bible||parts.length||['Split','Stamp','Drop','Dust','Grid','Layers'].includes(name)
  host.classList.toggle('rc-designed',!!skin)
  const item=(parent,i,cls='piece')=>{
    const src=s.parts[i],el=node(parent,cls,src?'img':'span')
    if(src)el.src=src
    else{
      el.classList.add('rc-proof')
      el.textContent=parts[i]?.name||''
    }
    return el
  }
  if(name==='Layers'||name==='Drop'){
    const objects=parts.map((_,i)=>{
      const el=item(host,i)
      const keys=s.fx.clip?.tracks?.find(track=>track.slot===i)?.keys
      return p=>{
        let x=parts.length===1?50:i?68:32,y=38,w=parts.length===1?65:42,r=0,alpha=1
        if(keys?.length){
          let j=1
          while(j<keys.length-1&&keys[j][0]<p)j++
          const a=keys[j-1],b=keys[j],u=clamp((p-a[0])/(b[0]-a[0]))
          const t=u*u*(3-2*u)
          const pose=a.map((val,k)=>val+t*(b[k]-val))
          ;[,x,y,w,r,alpha]=pose
        }else if(name==='Drop'){
          const dt=p-.46-i*.13,fall=clamp(1+dt/.38)
          y+=dt<0?-58*(1-fall*fall):-9*Math.exp(-10*dt)*Math.abs(Math.sin(34*dt))
          r=(1-fall)*-12
        }else{
          const t=pop((p-i*.17)/.34)
          x+=(i?1:-1)*12*(1-t);y+=4*(1-t)-p*(i?2:4)
          r=(i?1:-1)*(1-t)*7;w*=.94+.06*t+.04*p
        }
        el.style.cssText='left:'+fix(x)+'%;top:'+fix(y)+'%;width:'+fix(w)+'%;opacity:'+fix(alpha)+';transform:translate(-50%,-50%) rotate('+fix(r)+'deg)'
      }
    })
    return p=>objects.forEach(draw=>draw(p))
  }
  if(name==='Grid'){
    const n=seatCount(s.fx)
    if(!n)return
    const field=node(host,'matrix'),cols=Math.ceil(Math.sqrt(n*1.5))
    field.style.gridTemplateColumns='repeat('+cols+',1fr)'
    field.style.gridTemplateRows='repeat('+Math.ceil(n/cols)+',1fr)'
    const units=Array.from({length:n},()=>s.parts[0]?item(field,0,'unit'):node(field,'unit','i'))
    const count=node(host,'total')
    return p=>{
      const k=clamp(p/.76)*n
      count.textContent=String(Math.ceil(k))
      units.forEach((el,i)=>{
        const t=pop((k-i)/Math.max(1,n*.07))
        el.style.opacity=t
        el.style.transform='translateY('+fix(-40*(1-t))+'%) scale('+fix(.6+.4*t)+')'
      })
    }
  }
  if(name==='Split'){
    const panels=[0,1].map(i=>{
      const panel=node(host,'panel-door')
      panel.style.left=i*50+'%'
      if(s.parts[i])item(panel,i,'door-img')
      return panel
    })
    return p=>panels.forEach((el,i)=>{
      const t=clamp((p-.08-i*.035)/.66)
      el.style.transform='translateX('+fix((i?1:-1)*104*t*t*(3-2*t))+'%)'
    })
  }
  if(name==='Stamp'){
    const card=node(host,'leaf'),seal=node(card,'seal')
    if(s.parts[0])item(card,0,'document-img')
    else for(let i=0;i<5;i++)node(card,'stroke')
    if(s.parts[1])item(seal,1,'door-img')
    else seal.textContent='✓'
    card.append(seal)
    return p=>{
      const t=pop(p/.29),d=p-.43,u=clamp(1+d/.14)
      const impact=d<0?0:Math.exp(-21*d)*Math.sin(d*55)
      card.style.transform='translate(-50%,'+fix(-50+14*(1-t)+impact*3)+'%) rotate('+fix(-4+7*(1-t)+impact)+'deg)'
      seal.style.opacity=clamp(u*2)
      seal.style.transform='rotate(-14deg) scale('+fix(1+1.9*(1-u*u)-.14*impact)+')'
    }
  }
  if(name==='Petals'||name==='Dust'){
    const particles=Array.from({length:21},(_,i)=>{
      const el=node(host,'petal','i')
      const width=name==='Dust'?.26+(i%3)*.14:1.3+(i*7%9)*.35
      el.style.cssText='width:'+width+'%;height:'+width*.64+'cqw;left:'+(i*23%99)+'%;filter:blur('+(i%5===0?.6:.07)+'cqw)'
      return el
    })
    return p=>{
      particles.forEach((el,i)=>{
        const t=(p*(1.2+(i*3%7)*.17)+i*.421)%1
        const x=2.5*Math.sin(t*7+i)+t*3
        el.style.top=fix(t*115-7)+'%'
        el.style.transform='translateX('+fix(x)+'cqw) rotate('+fix(425*t+i*83)+'deg) scaleX('+fix(Math.cos(t*12+i))+')'
      })
    }
  }
  const set=node(host,'set')
  const part=(parent,i,extra='',style='')=>{
    const el=item(parent,i,'part')
    if(extra)el.classList.add('rc-'+extra)
    el.style.cssText=style
    return el
  }
  const count=node(set,'count')
  count.hidden=true
  let sample
  if(name==='Balance'){
    node(set,'foot');node(set,'post')
    const arm=node(set,'beam')
    const trays=[0,1].map(i=>{
      const tray=node(arm,'pan-arm')
      tray.style.left=(i?75:-25)+'%'
      node(tray,'pan')
      return {tray,item:part(tray,i)}
    })
    node(set,'hub')
    sample=p=>{
      const {angle,left,right}=balancePose(p)
      arm.style.transform='rotate('+fix(angle)+'deg)'
      trays.forEach(({tray,item},i)=>{
        const key=i?right:left
        tray.style.transform='rotate('+fix(-angle+key.sway*(i?-1:1))+'deg)'
        item.style.opacity=key.alpha
        item.style.transform='translateY('+fix(key.drop)+'%)'
      })
    }
  }else if(name==='Seats'){
    const n=seatCount(s.fx)
    const field=node(set,'arena')
    const seats=seatPlan(n).map(({x,y,size,angle})=>{
      const el=part(field,0,'seat','width:'+size+'%;height:'+size*1.7+'%;left:'+x+'%;top:'+y+'%;transform-origin:center')
      return {el,angle}
    })
    count.hidden=false
    let active=-1
    sample=p=>{
      const k=clamp((p-.045)/.69)*n
      const visible=Math.min(n,Math.ceil(k))
      if(visible!==active)count.textContent=String(visible)
      for(let i=0;i<n;i++){
        if(i>=visible){if(active<0||i<active)seats[i].el.hidden=true;continue}
        const fall=1-pop((k-i)/Math.max(1,n*.065))
        const {el,angle}=seats[i]
        el.hidden=false
        el.style.transform='translate(-50%,'+fix(-50-fall*105)+'%) rotate('+fix(angle)+'deg) scale('+fix(1+fall*.55)+')'
      }
      active=visible
    }
  }else if(name==='Salute'){
    const props=[0,1,2].map((i)=>{
      const x=29-i*24,y=12+i*11,w=60+12*i
      const img=part(set,0,'','left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+w*.82+'%')
      const flash=node(set,'flash'),smoke=node(set,'smoke')
      flash.style.left=(x+w*.94-10)+'%';flash.style.top=(y+w*.13-10)+'%'
      smoke.style.left=(x+w*.94-18)+'%';smoke.style.top=(y+w*.13-14)+'%'
      return {img,flash,smoke}
    })
    sample=p=>props.forEach(({img,flash,smoke},i)=>{
      const t=p-.28-i*.21
      const recoil=t>=0?Math.exp(-27*t)*Math.sin(42*t):0
      img.style.transform='translateX('+fix(-120*(1-pop((p+.08-i*.05)/.24))-17*recoil)+'%) rotate('+fix(-6*recoil)+'deg)'
      flash.style.opacity=t<0?0:clamp(1-t*22)
      smoke.style.opacity=t<0?0:clamp(1-t*3.4)
      smoke.style.transform='translate('+fix(t*185)+'%,'+fix(-t*265)+'%) scale('+fix(Math.max(0,.3+6*t))+')'
    })
  }else if(name==='Throne'){
    const chair=part(set,0,'shell')
    sample=p=>{
      const drop=clamp((p-.23)/.21),d=Math.max(0,p-.44)
      chair.style.opacity=clamp(drop*5)
      chair.style.transform='translateY('+fix(-155*(1-drop*drop)-9*Math.exp(-11*d)*Math.abs(Math.sin(30*d)))+'%) rotate('+fix((1-drop)*9)+'deg)'
    }
  }
  return p=>{
    const t=clamp(p+(Math.pow((s.fx.speed||100)/100,.6)-1)*p*(1-p))
    set.style.transform='translate(-50%,-50%) scale('+fix(.9+.065*pop(t*3)+.063*p)+')'
    sample?.(t)
  }
}

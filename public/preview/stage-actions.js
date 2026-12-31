// A scene can own a small, independently timed group of transparent objects.
// All arrays hold media references in the editor and image indices in the export.
export const actions=['None','Petals','Balance','Salute','Seats','Throne']
export const props={Cash:'assets/p-cash.webp',Throne:'assets/p-throne.webp',Cannon:'assets/p-salute.webp',Chair:'assets/p-chamber.webp'}
const parts={Balance:[props.Cash,props.Throne],Salute:[props.Cannon],Seats:[props.Chair],Throne:[props.Throne]}
export function layerRefs(s){
  const name=s.fx?.action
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
`
// Every property is sampled from absolute scene time, including non-monotonic seeks.
export function mountAction(host,s,node){
  host.replaceChildren()
  const {action:name}=s.fx
  const clamp=t=>Math.min(1,Math.max(0,t))
  const pop=t=>1-Math.pow(1-clamp(t),3)
  const fix=n=>+n.toFixed(3)
  host.hidden=!name||name==='None'
  if(host.hidden)return
  if(name==='Petals'){
    const particles=Array.from({length:21},(_,i)=>{
      const el=node(host,'petal','i')
      const width=1.3+(i*7%9)*.35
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
    const el=node(parent,'part','img')
    if(extra)el.classList.add('rc-'+extra)
    el.src=s.parts[i];el.style.cssText=style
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

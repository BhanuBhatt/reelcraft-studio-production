// Original coded illustrations for common subjects. Coordinates are normalized
// to the shot duration so a voiceover retime keeps the animation synchronized.
export function localArt(scene){
  if(scene.overlay||scene.fx.action!=='None'||scene.fx.chart&&scene.fx.chart!=='None'||scene.sec<1.2)return null
  const copy=scene.text.toLowerCase()
  if(/\b(?:domino(?:e?s)?|chain reaction)\b|डोमिनो/.test(copy))return dominoArt()
  if(/\b(orbit|gravity|revolve|rotation|chakkar|parikrama)\b|गुरुत्व|परिक्रमा/.test(copy)){
    return {
      html:'<div class="system"><div class="path"></div><div class="planet"></div><div class="moon"></div></div>',
      css:'.system{position:absolute;width:70%;height:40%;top:20%;left:15%;transform:rotate(-21deg)}.path{position:absolute;inset:30% 0;border:1px solid #fff9;border-radius:50%}.planet,.moon{border-radius:50%;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);aspect-ratio:1}.planet{width:41%;background:radial-gradient(ellipse at 23% 14%,#fff3bd,#c77438 41%,#3c1f23 67%,#160e1b 83%);box-shadow:-.7cqw -.5cqw 3cqw #ffb46452,inset .65cqw .5cqw 1.6cqw #ffe6a8}.moon{width:10%;left:0;background:radial-gradient(circle at 25% 25%,#fffdf5,#bcbbb3 36%,#433c38 72%);box-shadow:0 .4cqw .8cqw #0004}',
      js:'const moon=root.querySelector(".moon"), planet=root.querySelector(".planet");const orbit={angle:0};function place(){const a=orbit.angle;moon.style.left=(50-50*Math.cos(a))+"%";moon.style.top=(50+20*Math.sin(a))+"%";moon.style.zIndex=Math.sin(a)>=0?"2":"0";moon.style.scale=String(1+.24*Math.sin(a))}planet.style.zIndex="1";place();tl.fromTo(root.querySelector(".system"),{scale:.78},{scale:1.09,duration:D,ease:"power2.out"},0).to(orbit,{angle:Math.PI*2,duration:D,ease:"none",onUpdate:place},0)'
    }
  }
  if(/\b(saving|savings|money|paisa|paise|investment|rupees?|hazar|hajar|salary|cash)\b|₹|बचत|पैसे/.test(copy)&&scene.direction.subject==='money'){
    return {
      html:'<div class="bank">'+[0,1,2].map((_,i)=>'<div class="pile p'+i+'">'+'<i></i>'.repeat([3,6,9][i])+'</div>').join('')+'</div>',
      css:'.bank{position:absolute;inset:17% 10% 46%;display:flex;gap:5%;align-items:end}.pile{width:30%;display:flex;flex-direction:column-reverse;filter:drop-shadow(0 2cqw 1.5cqw #14060045)}i{position:relative;width:100%;height:min(2.3cqw,3vh);border-radius:0 0 50% 50%;background:linear-gradient(90deg,#85501e,#ffcc6b 25%,#d99b36 46%,#884310 78%,#d69125);border-bottom:1px solid #53280099}i:before{content:"";position:absolute;inset:-65% 0 48%;border:1px solid #ffe7ad;border-radius:50%;background:linear-gradient(15deg,#e7a93c,#ffe29b 60%,#c98a22);box-shadow:inset 0 0 0 .45cqw #d39639}',
      js:'const coins=root.querySelectorAll("i");tl.fromTo(coins,{yPercent:-950,rotation:-20,opacity:0},{yPercent:0,rotation:0,opacity:1,stagger:D*.036,duration:D*.23,ease:"bounce.out"},0);tl.fromTo(root.querySelector(".bank"),{scale:.92},{scale:1.06,duration:D,ease:"power1.inOut"},0)'
    }
  }
  return null
}

// Side-on chain reaction. Each block starts when its neighbor's front corner
// reaches it. The last block has open ground and falls all the way flat.
export function dominoArt(){
  const pitch=84,thickness=32,height=156,count=7
  const contact=Math.asin((pitch-thickness)/height)
  const tiles=Array.from({length:count},(_,i)=>{
    const x=104+i*pitch
    return `<g transform="translate(${x} 270)">
      <ellipse class="shade" cx="0" cy="3" rx="42" ry="6" fill="#050709" opacity=".46"/>
      <g class="slab">
        <path d="M-32 0V-156L-44 -163V-7Z" fill="#76634a"/>
        <path d="M-32 -156L-44 -163H-12L0 -156Z" fill="#fff1c7"/>
        <rect x="-32" y="-156" width="32" height="156" rx="3" fill="${i===count-1?'currentColor':'url(#ivory)'}"/>
        <path d="M-31 -78H-1" stroke="#59482d" opacity=".55" stroke-width="2"/>
        <path d="M-29 -152V-4" stroke="white" opacity=".46"/>
        <g fill="#332c27"><circle cx="-16" cy="-116" r="5"/><circle cx="-16" cy="-55" r="5"/><circle cx="-16" cy="-23" r="5"/></g>
      </g></g>`
  })
  return {
    html:`<svg viewBox="0 0 810 354" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ivory" x2="1" y2=".2"><stop stop-color="#b9a27b"/><stop offset=".26" stop-color="#fff3cd"/><stop offset="1" stop-color="#d4bc92"/></linearGradient>
        <radialGradient id="gold"><stop stop-color="#c18440" stop-opacity=".42"/><stop offset="1" stop-color="#b27b31" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="390" cy="259" rx="410" ry="96" fill="url(#gold)"/>
      <path d="M25 270H785" stroke="#e5c387" stroke-opacity=".5"/>
      ${tiles.join('')}
    </svg>`,
    css:'svg{position:absolute;width:100%;height:54%;top:7%;left:0;overflow:visible}.slab{transform-box:view-box}',
    js:`const shadows=root.querySelectorAll('.shade'),tiles=root.querySelectorAll('.slab')
      const clock={t:0}
      function place(){
        // The leading corner cannot cross the back face of the next tile.
        // Solve the contact angle back to front, starting with the floor.
        let limit=Math.PI/2
        tiles.forEach((_,k)=>{
          const i=tiles.length-1-k
          const age=Math.max(0,(clock.t-.08)/.092-i)
          const free=${contact}*age*age
          const theta=Math.min(free,limit)
          tiles[i].setAttribute('transform','rotate('+(theta*180/Math.PI)+')')
          const spread=Math.sin(theta)
          shadows[i].setAttribute('cx',54*spread)
          shadows[i].setAttribute('rx',42+36*spread)
          limit=theta+Math.asin((${pitch}*Math.cos(theta)-${thickness})/${height})
        })
      }
      place()
      tl.to(clock,{t:1,duration:D,ease:'none',onUpdate:place},0)`
  }
}

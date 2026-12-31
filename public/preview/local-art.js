// Original coded illustrations for two common subjects. Coordinates are normalized
// to the shot duration so a voiceover retime keeps the animation synchronized.
export function localArt(scene){
  if(scene.overlay||scene.fx.action!=='None'||scene.fx.chart&&scene.fx.chart!=='None'||scene.sec<1.2)return null
  const copy=scene.text.toLowerCase()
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

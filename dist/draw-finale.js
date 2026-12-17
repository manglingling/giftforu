// Visual layers only. Read the existing DOM milestones, never drive the reel or draw.
const dialog=document.getElementById('panel');
const turn=document.getElementById('turn-status');
const die=document.getElementById('die-preview');
const screen=document.querySelector('.screen');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=document.createElement('canvas');
canvas.className='market-fx';
canvas.setAttribute('aria-hidden','true');
const ctx=canvas.getContext('2d');
const tau=Math.PI*2;
const grades={S:'#ffca54',A:'#eeb1ff',B:'#86deff',C:'#9af8bf'};
const palettes={
  astral:['#ffd67d','#ebc2ff','#fff1c6'],
  kitchen:['#ff984f','#ffcc74','#fffbd0'],
  grove:['#b3ee79','#67ffd3','#fff5b4'],
  candy:['#ff9dd0','#a4eaff','#ffebb9'],
  scrap:['#ff9a82','#ffdf94','#8cebdc']
};
const flare=new Path2D('M0 -1Q.12 -.09 .82 0Q.12 .09 0 1Q-.12 .09 -.82 0Q-.12 -.09 0 -1');
const heart=new Path2D('M0 .87C-1.97 -.32 -.61 -1.35 0 -.54C.61 -1.35 1.97 -.32 0 .87');
const leaf=new Path2D('M-.95 .58Q-.82 -.64 .96 -.57Q.82 .69 -.95 .58');
const rhombus=new Path2D('M0 -1L.58 0 0 1 -.58 0Z');
const motifs={grove:leaf,scrap:heart,astral:flare,candy:rhombus,kitchen:flare};
const dust=Array.from({length:160},(_,i)=>({
  a:i*2.399963, u:((i+1)*.732051)%1, v:((i+1)*.414214)%1,
  rate:.5+.5*Math.sin(i*7.423), twist:Math.cos(3.247*i)
}));
let w,h,unit,frame=0,last=0,phase='',started=0,grade='',scene='',target=null,origin=[0,0];
let strokes=[];
function measure(){
  w=innerWidth; h=innerHeight; unit=Math.min(w,h);
  // Bound the extra buffer even on high-DPI phones and large external displays.
  const scale=Math.min(devicePixelRatio||1,1.6,Math.sqrt(2400000/(w*h)));
  if(canvas.width!==Math.round(w*scale))canvas.width=Math.round(w*scale);
  if(canvas.height!==Math.round(h*scale))canvas.height=Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  const box=target?.getBoundingClientRect();
  origin=box?[box.x+box.width/2,box.y+box.height/2]:[w/2,h/2];
}
function glyph(shape,x,y,r,tint,opacity,rotation=0,aspect=1){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(rotation);
  ctx.scale(r*aspect,r);
  ctx.fillStyle=tint;
  ctx.globalAlpha=Math.min(1,Math.max(0,opacity));
  ctx.fill(shape);
  ctx.restore();
}
function streak(x,y,X,Y,color,alpha,width){
  ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
  ctx.strokeStyle=color; ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
  ctx.globalAlpha=1;
}
function glow(x,y,r,color,alpha){
  const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color);
  gradient.addColorStop(.32,color+'66');
  gradient.addColorStop(1,color+'00');
  ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
  ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,2*r,2*r);
  ctx.globalAlpha=1;
}
function ripple(x,y,r,tint,alpha,width=2){
  ctx.globalAlpha=alpha;ctx.lineWidth=width;ctx.strokeStyle=tint;
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.stroke();ctx.globalAlpha=1;
}
function sky(time){
  const colors=palettes[scene]||palettes.astral;
  const falling=scene==='grove'||scene==='candy';
  const count=Math.min(102,Math.round(46+w*h/26000));
  for(let i=0;i<count;i++){
    const {u,v,a,rate}=dust[i];
    const y=(v+time*(.015+rate*.026))%1;
    const x=u*w+Math.sin(time*.62+a)*23;
    const dy=h*(falling?y:1-y);
    const edge=Math.abs(u-.5)>.34||Math.abs(y-.5)>.29;
    const pulse=.5+.5*Math.sin(time*(1.5+rate)+a);
    const tint=colors[i%3];
    const feature=i%3===0&&edge;
    const size=feature?4+5*rate+2*pulse:1.2+rate*2.2;
    if(feature)glow(x,dy,2.7*size,tint,pulse*.25);
    glyph(feature?motifs[scene]||flare:flare,x,dy,size,tint,
      (.18+.6*pulse)*(edge?1:.4),feature?Math.sin(a+time*.7):0);
  }
  // A roaming trail stays above the horizon, clear of the board.
  const pass=time%6.2;
  if(pass<1.5){
    const p=pass/1.5,alpha=Math.sin(Math.PI*p);
    const x=w*(1.15-p*1.35),y=h*(.08+.30*p);
    for(let i=1;i<=9;i++){
      streak(x+w*.021*(i-1),y-h*.0047*(i-1),x+w*.021*i,y-h*.0047*i,colors[2],(1-i/10)*alpha,2-i*.16);
    }
    glow(x,y,23,colors[0],alpha*.66);glyph(flare,x,y,10,colors[2],alpha);
  }
}
function charge(x,y,p,tint,reach){
  const power=p*p;
  for(let i=0;i<52;i++){
    const {a,u,v}=dust[i];
    const q=(u+p*1.36)%1,angle=a+q*.48;
    const r=(1-q*q)*reach;
    const dx=Math.cos(angle),dy=Math.sin(angle);
    streak(x+r*dx,y+r*dy,x+(r+q*25)*dx,y+(r+q*25)*dy,tint,Math.sin(q*Math.PI)*power*.75,1+v);
    glyph(flare,x+r*dx,y+r*dy,2+v*4,'#fff2c3',Math.sin(q*Math.PI)*power);
  }
  glow(x,y,reach*.56,tint,power*.32);
}
function scatter(x,y,p,tint,size,count){
  if(p>=1||p<0)return;
  const reach=1-(1-p)**3;
  for(let i=0;i<count;i++){
    const {a,u,v,twist}=dust[i],r=size*(.32+u)*reach;
    const dx=Math.cos(a),dy=Math.sin(a);
    const px=x+dx*r,py=y+dy*r+size*.49*p*p;
    const color=i%3?tint:'#fff7d0';
    if(p<.52)streak(px,py,px-dx*r*.24,py-dy*r*.24,color,(1-p*1.9)*.72,1+u);
    glyph(i%3?flare:rhombus,px,py,(3+v*7)*(1-p*.36),color,1-p*p,a+twist*p*5);
  }
}
function fireworks(x,y,t,tint,champion){
  const gold=grade==='S';
  const span=Math.min(w*.98,h*1.1,920);
  const reach=Math.hypot(w,h)*.62;
  const p=Math.min(1,t/1.4);
  ctx.globalCompositeOperation='lighter';
  glow(x,y,span*.64,tint,.54*(1-p)+.12);
  for(let i=0;i<36;i++){
    const {a,u,v}=dust[i];
    const angle=a+t*.095;
    const width=.009+v*.075, length=reach*(.42+u*.82);
    const ray=ctx.createLinearGradient(x,y,x+Math.cos(angle)*length,y+Math.sin(angle)*length);
    ray.addColorStop(0,tint);ray.addColorStop(1,tint+'00');
    ctx.fillStyle=ray;
    ctx.globalAlpha=(.14+u*.22)*(1-p*.8);
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x+Math.cos(angle+width)*length,y+Math.sin(angle+width)*length);
    ctx.lineTo(x+Math.cos(angle-width)*length,y+Math.sin(angle-width)*length);
    ctx.closePath();ctx.fill();
  }
  ctx.globalAlpha=1;
  for(let i=0;i<3;i++){
    const q=(t-i*.085)/.65;
    if(q>=0&&q<1)ripple(x,y,reach*(1-(1-q)**2),i===1?tint:'#fff9d0',.65*(1-q)**2,1+3*(1-q));
  }
  const stripe=Math.max(0,1-t/.62);
  if(stripe){
    glow(x,y,span*.32,'#fff5ca',stripe);
    streak(0,y,w,y,'#fff5c9',stripe*.86,1+stripe*5);
  }
  scatter(x,y,t/1.25,tint,Math.min(730,unit*.81),gold?126:70);
  if(gold||champion){
    for(let i=0;i<4;i++){
      const px=w*(i%2?.83:.17),py=h*(i<2?.23:.71);
      scatter(px,py,(t-.14-i*.115)/.84,i%2?tint:'#fff4bc',unit*.19,30);
    }
  }
  ctx.globalCompositeOperation='source-over';
}
function shower(t,tint,intensity){
  const fade=Math.max(0,Math.min(1,1.65-t*.85));
  for(let i=0;i<intensity;i++){
    const {a,u,v,twist,rate}=dust[i];
    const x=w*u+Math.sin(t*3+a)*28;
    const y=h*((v+t*(.29+rate*.35))%1);
    if(Math.abs(x-w*.5)<w*.27&&Math.abs(y-h*.5)<h*.26)continue;
    const turn=a+twist*t*3;
    glyph(i%3?rhombus:flare,x,y,3+rate*6,i%2?tint:'#fff7c8',fade*(.45+.49*rate),turn,Math.cos(turn));
  }
}
function paint(now){
  frame=0;
  if(document.hidden||reduced.matches||!phase)return;
  const elapsed=Math.max(0,now-started)/1000;
  const quiet=phase==='idle'&&!strokes.length;
  if(now-last>=(quiet?39:15)){
    last=now;ctx.clearRect(0,0,w,h);
    const tint=grades[grade]||'#ffda86';
    const [x,y]=origin;
    if(phase==='idle'||phase==='toss'||phase==='land')sky(now/1000);
    if(phase==='toss')charge(x,y,Math.min(elapsed/.75,1),'#ffe5a1',unit*.35);
    if(phase==='land')scatter(x,y,elapsed/.87,tint,unit*.33,grade==='S'?62:29);
    if(phase==='charge')charge(x,y,Math.min(1,elapsed/2.08),tint,Math.hypot(w,h)*.54);
    if(phase==='burst'){
      fireworks(x,y,elapsed,tint,dialog.dataset.stage==='spotlight');
      shower(elapsed,tint,grade==='S'?130:59);
    }
    if(phase==='after')shower(elapsed+.42,tint,grade==='S'?103:53);
    strokes=strokes.filter(effect=>{
      const p=(now-effect.at)/effect.life;
      if(p>=1)return false;
      if(p>=0){
        ripple(effect.x,effect.y,6+effect.size*p,effect.color,(1-p)*.8);
        scatter(effect.x,effect.y,p,effect.color,effect.size,13);
      }
      return true;
    });
    if(phase==='after'&&elapsed>1.6){ctx.clearRect(0,0,w,h);return;}
  }
  if(phase!=='grid'||strokes.length)frame=requestAnimationFrame(paint);
}
function play(){
  if(!frame&&phase&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(paint);
}
function pop(x,y,color,size,life){
  strokes.push({x,y,color,size,life,at:performance.now()});
  if(strokes.length>12)strokes.shift();
  play();
}
const seen=new WeakSet();
function sync(){
  let next='',focus=null,color='';
  scene=document.body.dataset.scene;
  if(!reduced.matches&&scene){
    if(dialog.open){
      const reel=dialog.querySelector('.reel-machine .prize-reel');
      if(reel){
        next=reel.classList.contains('settled')?'burst':'charge';
        color=reel.dataset.grade;
        focus=reel;
      }else if(dialog.querySelector('.reveal-grid')){
        next='grid';
      }else if(dialog.querySelector('.rewards')){
        next='after';
        color=grade;
      }
    }else if(turn.dataset.grade){
      next='land';focus=turn;color=turn.dataset.grade;
    }else if(die.classList.contains('rolling')){
      next='toss';focus=die;
    }else next='idle';
  }
  if(next!==phase||target!==focus){
    phase=next;target=focus;grade=color;started=performance.now();
    if(!phase){
      cancelAnimationFrame(frame);frame=0;strokes=[];
      canvas.remove();
      return;
    }
    const host=dialog.open?dialog:screen;
    if(canvas.parentNode!==host){
      strokes=[];
      if(dialog.open)host.prepend(canvas);
      else host.querySelector('.vignette').after(canvas);
    }
    measure();
    play();
  }
  if(phase==='grid'){
    for(const cell of dialog.querySelectorAll('.reveal-cell .settled')){
      if(seen.has(cell))continue;
      seen.add(cell);
      const b=cell.getBoundingClientRect();
      pop(b.x+b.width/2,b.y+b.height/2,grades[cell.dataset.grade],b.width*.62,465);
    }
  }
}
if(ctx){
  const observer=new MutationObserver(sync);
  observer.observe(dialog,{attributes:true,attributeFilter:['open','data-stage','class'],childList:true,subtree:true});
  observer.observe(document.body,{attributes:true,attributeFilter:['data-scene']});
  observer.observe(turn,{attributes:true,attributeFilter:['data-grade']});
  observer.observe(die,{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',()=>{if(phase){measure();play();}});
  document.addEventListener('visibilitychange',play);
  reduced.addEventListener('change',sync);
  screen.addEventListener('pointerdown',e=>{
    const button=e.target.closest('button:enabled');
    if(button&&phase==='idle')pop(e.clientX,e.clientY,'#ffdf9a',button.matches('.roll')?96:51,510);
  },{passive:true});
  sync();
}

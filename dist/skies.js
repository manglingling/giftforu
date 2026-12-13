import * as T from './three.module.min.js';

const stride=2.1;
const laneWidth=1.95;
const laneX=lane=>(lane-1)*laneWidth;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

function createCourse(canvas,rows,signal) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  const scene=new T.Scene();
  scene.fog=new T.Fog(0xffdfcd,14,39);
  const camera=new T.PerspectiveCamera(52,1,.1,75);
  const light=new T.DirectionalLight(0xffefd6,2.4);
  light.position.set(-6,11,4);
  scene.add(light,new T.HemisphereLight(0xfffaff,0xb0a6ff,1.95));
  const materials=new Map(), geometries=new Set();
  const cube=new T.BoxGeometry(), orb=new T.IcosahedronGeometry(1,1);
  function part(parent,geometry,color,x,y,z,w,h,d) {
    geometries.add(geometry);
    if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,flatShading:true}));
    const mesh=new T.Mesh(geometry,materials.get(color));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  }
  const box=(group,...args)=>part(group,cube,...args);
  const ball=(group,...args)=>part(group,orb,...args);
  function starShape() {
    const shape=new T.Shape();
    for(let i=0;i<10;i++) {
      const angle=i*Math.PI/5, radius=i%2?.47:1;
      const x=Math.sin(angle)*radius,y=Math.cos(angle)*radius;
      if(!i) shape.moveTo(x,y);
      else shape.lineTo(x,y);
    }
    shape.closePath();
    return new T.ExtrudeGeometry(shape,{depth:.28,bevelThickness:.12,bevelSize:.09,bevelSegments:1});
  }
  const star=starShape();
  // A stepped keycap profile keeps the writing visible from behind the runner.
  const cap=new T.CylinderGeometry(1.12,1.34,.42,4,1,false,Math.PI/4);
  const labels=['A','S','D'].map(letter=>{
    const bitmap=document.createElement('canvas');
    bitmap.width=bitmap.height=96;
    const ctx=bitmap.getContext('2d');
    ctx.font='bold 72px monospace';
    ctx.textAlign='center';
    ctx.fillStyle='#464178';
    ctx.fillText(letter,48,73);
    const map=new T.CanvasTexture(bitmap);
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshBasicMaterial({map,transparent:true,opacity:.78});
  });
  const labelGeometry=new T.PlaneGeometry(.66,.66);
  const keys=Array.from({length:18},()=>{
    const group=new T.Group();
    scene.add(group);
    const tiles=labels.map((material,lane)=>{
      const key=new T.Group();
      group.add(key);
      key.position.x=laneX(lane);
      box(key,0x36335e,0,-.52,0,1.90,.3,2.05);
      part(key,cap,lane===1?0xffedce:0x9ce8f5,0,-.22,0,1,1,1.05);
      const label=new T.Mesh(labelGeometry,material);
      label.rotation.x=-Math.PI/2;
      label.position.y=.005;
      key.add(label);
      const coin=part(key,star,0xffb416,0,.84,0,.41,.41,.41);
      const obstacle=new T.Group();
      key.add(obstacle);
      box(obstacle,0xb62250,0,.48,0,1.64,.99,.64);
      box(obstacle,0xff624e,0,.98,0,1.7,.12,.68);
      for(const x of [-.5,0,.5]) box(obstacle,0xffebc4,x,.5,.33,.17,.72,.02).rotation.z=-.42;
      const edge=box(key,0xff9236,0,.015,-.82,1.51,.035,.21);
      return {key,coin,obstacle,edge};
    });
    return {group,tiles};
  });
  const pilot=new T.Group();
  scene.add(pilot);
  const ivory=0xfff4da,teal=0x137597;
  ball(pilot,teal,0,.61,0,.4,.46,.32);
  ball(pilot,ivory,0,1.17,-.04,.58,.5,.49);
  const ear=new T.ConeGeometry(.22,.46,5);
  const feet=[];
  for(const side of [-1,1]) {
    part(pilot,ear,ivory,.34*side,1.61,-.04,1,1,1).rotation.z=-side*.27;
    ball(pilot,0x32547a,.52*side,1.18,0,.12,.22,.23);
    ball(pilot,0xffb84d,.605*side,1.18,0,.065,.14,.15);
    ball(pilot,ivory,.46*side,.62,0,.13,.24,.13).rotation.z=side*.55;
    feet.push(ball(pilot,0x283058,.21*side,.18,0,.16,.19,.24));
  }
  ball(pilot,0xfb5a45,0,.86,.01,.46,.11,.42);
  const scarf=box(pilot,0xee4945,-.18,.82,.6,.29,.075,.84);
  part(pilot,star,0xffcd4f,0,1.19,.46,.17,.17,.17);
  const shadow=new T.Mesh(new T.CircleGeometry(.55,22),new T.MeshBasicMaterial({color:0x232351,transparent:true,opacity:.33}));
  shadow.rotation.x=-Math.PI/2;
  scene.add(shadow);
  const scenery=[];
  const balloonGeo=new T.SphereGeometry(1,12,9);
  for(let i=0;i<14;i++) {
    const g=new T.Group();
    scene.add(g);
    const side=i%2?1:-1;
    g.position.set(side*(5.6+i%4*1.5),-2.2-(i%3)*.68,0);
    for(let k=0;k<4;k++) ball(g,0xfff0ef,k*1.13-1.6,k%3*.39,0,1.6,1.25,1.4);
    if(i%3===0) {
      part(g,balloonGeo,i%2?0xe95f68:0x24b8c0,0,5,0,1.13,1.43,1.13);
      ball(g,0xffcb6e,0,5,0,1.17,.27,1.17);
      box(g,0x985337,0,3.19,0,.59,.47,.59);
      for(const x of [-.23,.23]) box(g,0x6b4366,x,3.6,0,.04,.52,.04);
    }
    scenery.push(g);
  }
  function resize() {
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height) return;
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    camera.fov=Math.max(52,2*Math.atan(3.45/(7.6*camera.aspect))*180/Math.PI);
    camera.position.set(0,4.65,6.6);
    camera.lookAt(0,0,-5);
    camera.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    for(const geometry of geometries) geometry.dispose();
    for(const material of materials.values()) material.dispose();
    for(const label of labels) {label.map.dispose();label.dispose();}
    labelGeometry.dispose();
    shadow.geometry.dispose();
    shadow.material.dispose();
    renderer.dispose();
  },{once:true});

  return (progress,x,jump,elapsed,fall)=>{
    const index=Math.floor(progress);
    for(let i=0;i<keys.length;i++) {
      const {group,tiles}=keys[i];
      const step=index+i-2;
      const row=step<=0?'...':rows[step-1];
      group.visible=Boolean(row)&&row!=='---';
      if(!group.visible) continue;
      group.position.z=(progress-step)*stride;
      for(let lane=0;lane<3;lane++) {
        const {key,coin,obstacle,edge}=tiles[lane];
        key.position.y=Math.abs(x-key.position.x)<.85&&!jump?-.14*Math.max(0,1-Math.abs(step-progress)*2):0;
        coin.visible=row[lane]==='*'&&step>index;
        if(coin.visible) {
          coin.rotation.y=Math.sin(elapsed*.004+step)*.76;
          coin.position.y=.88+Math.sin(elapsed*.005+lane)*.09;
        }
        obstacle.visible=row[lane]==='X';
        edge.visible=rows[step]==='---';
      }
    }
    scenery.forEach((group,i)=>{group.position.z=((i*3.3+progress*.96)%46)-40;});
    const swing=Math.sin(progress*Math.PI*2);
    pilot.position.set(x,jump+.08*Math.abs(swing)-fall*3.5,0);
    pilot.rotation.z=-.04*swing+fall*.9;
    pilot.rotation.x=-.09-jump*.06;
    feet[0].position.z=.23*swing;
    feet[1].position.z=-.23*swing;
    scarf.rotation.x=.18*swing;
    scarf.rotation.y=-.24+Math.sin(progress*3)*.22;
    shadow.position.set(x,.025,0);
    shadow.visible=rows[Math.round(progress)-1]!=='---';
    shadow.scale.setScalar(1-jump*.18);
    renderer.render(scene,camera);
  };
}

export function skies(host,layout,saved,save,finish,signal,preview,best=0) {
  host.innerHTML=`<div class="skies-stage">
    <canvas aria-label="悬浮键盘跑道"></canvas>
    <div class="skies-hud"><strong>本局 <b>0</b></strong><span></span></div>
    <strong class="skies-call"></strong>
  </div>
  <div class="skies-controls">
    <button type="button" data-move="-1" aria-label="左移">←</button>
    <button type="button" data-move="0">跳跃 <small>空格</small></button>
    <button type="button" data-move="1" aria-label="右移">→</button>
  </div>`;
  const stage=host.querySelector('.skies-stage');
  const label=host.querySelector('.skies-call');
  const points=host.querySelector('b'),delta=host.querySelector('.skies-hud span');
  const trace=Array.isArray(saved?.trace)?saved.trace.slice():[];
  if(saved?.ended) {finish(trace);return;}
  const draw=createCourse(host.querySelector('canvas'),layout.rows,signal);
  let lane=trace.length?trace.at(-1)%3:1,x=laneX(lane),score=saved?.score??0;
  let jumpPending=false,landing=trace.at(-1)>=3,ending=0;
  let elapsed=0,previous=performance.now(),progress=0,countdown=1800;
  let jumpAt=-10,frameId;
  function updateScore() {
    points.textContent=score;
    delta.textContent=preview?'试玩':score>best?`星砂 +${score-best}`:`纪录 ${best}`;
  }
  updateScore();
  function move(direction) {
    if(ending||signal.aborted) return;
    if(direction) lane=Math.min(2,Math.max(0,lane+direction));
    else if(!landing&&!jumpPending&&!countdown) {
      jumpPending=true;
      jumpAt=trace.length+progress;
    }
  }
  const actions={ArrowLeft:-1,KeyA:-1,ArrowRight:1,KeyD:1,Space:0,ArrowUp:0,KeyW:0};
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.altKey||event.metaKey||!Object.hasOwn(actions,event.code)) return;
    event.preventDefault();
    if(!event.repeat) move(actions[event.code]);
  },{signal});
  for(const button of host.querySelectorAll('[data-move]')) {
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();
      move(Number(button.dataset.move));
    },{signal});
    button.addEventListener('click',event=>{if(event.detail===0) move(Number(button.dataset.move));},{signal});
  }
  let origin;
  stage.addEventListener('pointerdown',e=>{origin=[e.clientX,e.clientY];stage.setPointerCapture(e.pointerId);},{signal});
  stage.addEventListener('pointerup',e=>{
    if(!origin) return;
    const dx=e.clientX-origin[0],dy=e.clientY-origin[1];
    move(Math.abs(dx)>Math.max(18,Math.abs(dy))?Math.sign(dx):0);
    origin=null;
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    previous=performance.now();
    if(!document.hidden&&!ending) countdown=1500;
  },{signal});
  function crossRow() {
    const tile=layout.rows[trace.length][lane];
    trace.push(lane+(jumpPending?3:0));
    const failed=(tile==='-'||tile==='X')&&!jumpPending;
    if(!failed) {
      score+=tile==='*'?5:1;
      if(tile==='*'&&!reduced.matches) points.animate([{color:'#fff',transform:'scale(1.4)'},{transform:'scale(1)'}],300);
      updateScore();
    }
    landing=jumpPending;
    jumpPending=false;
    if(failed||trace.length===layout.rows.length) ending=1;
    save({trace,score,ended:Boolean(ending)});
  }
  function frame(now) {
    const dt=Math.min(100,Math.max(0,now-previous));
    previous=now;
    if(!document.hidden) {
      elapsed+=dt;
      if(countdown>0) countdown=Math.max(0,countdown-dt);
      else if(ending) {
        ending+=dt;
        if(ending>450) {finish(trace);return;}
      } else {
        progress+=dt/Math.max(310,layout.pace-4*trace.length);
        if(progress>=1) {progress-=1;crossRow();}
      }
      x+=(laneX(lane)-x)*(1-Math.exp(-dt/50));
      const distance=trace.length+progress;
      const jumpPhase=Math.min(1,(distance-jumpAt)/(Math.floor(jumpAt)+1.7-jumpAt));
      const jump=jumpPending||landing?1.64*Math.sin(Math.PI*jumpPhase):0;
      const gap=layout.rows[trace.length]==='---';
      label.textContent=countdown?Math.ceil(countdown/600):ending?'':gap&&!jumpPending?'跳跃 ↑':'';
      draw(distance,x,jump,elapsed,ending&&trace.length<layout.rows.length?ending/450:0);
    }
    frameId=requestAnimationFrame(frame);
  }
  frameId=requestAnimationFrame(frame);
  signal.addEventListener('abort',()=>cancelAnimationFrame(frameId),{once:true});
}

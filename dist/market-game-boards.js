import {engine,cue,meter,material} from './arcade-art.js';
const railNames={3:'上、右',5:'上、下',6:'右、下',9:'左、上',10:'左、右',12:'下、左'};
const railDirections=[[0,-1,1,4],[1,0,2,8],[0,1,4,1],[-1,0,8,2]];
const candyColors=['#f185ab','#6bd9ce','#eab570','#b5a0ff','#96cf74','#ef9075','#81bdf3','#e1a3d8','#f5d45f','#4fbc91'];
const food=[['🍲','番茄火锅'],['🍳','温泉蛋'],['🫕','芝士炖锅'],['🍜','高汤面'],['🥟','煎饺'],['🍤','炸虾'],['🍛','咖喱饭'],['🥘','寿喜烧']];
import {echo} from './echo.js';
const recycling=[['🥫','金属罐','#ecc46c'],['🗞️','旧报纸','#9cdbea'],['🧴','塑料瓶','#f9a88d'],['📦','纸箱','#c5afee'],['🍾','玻璃瓶','#a8daa6'],['🔋','废电池','#ecc293'],['🧦','旧织物','#f3acd3']];

const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const rotateTrack=mask=>(mask<<1&15)|(mask>>3);
const progress=(done,total,unit,preview)=>`${done}${preview?' / '+total:''} ${unit}`;
function animateFeedback(element,frames,duration,delay=0) {
  if(!reducedMotion.matches) element.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.8,.2,1)'});
}

function arrowGrid(grid,defaultColumns,signal) {
  grid.addEventListener('keydown',event=>{
    const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length||defaultColumns;
    const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns};
    if(!Object.hasOwn(steps,event.key)) return;
    const cells=Array.from(grid.querySelectorAll('button'));
    const at=cells.indexOf(event.target);
    if(at<0) return;
    event.preventDefault();
    if((event.key==='ArrowLeft'&&at%columns===0)||(event.key==='ArrowRight'&&at%columns===columns-1)) return;
    cells[at+steps[event.key]]?.focus();
  },{signal});
}

function traceRails(layout,tiles) {
  const {size,start,signals,exit}=layout;
  const reached=new Set();
  let cell=start,incoming=8,connected=false,gap=-1,edge=false;
  while(!reached.has(cell)) {
    if(!(tiles[cell]&incoming)) {gap=cell;break;}
    reached.add(cell);
    const outgoing=tiles[cell]^incoming;
    if(cell===exit&&outgoing===2) {connected=true;break;}
    const [dx,dy,,reverse]=railDirections.find(([, ,bit])=>bit===outgoing)??[];
    const x=cell%size+dx,y=Math.floor(cell/size)+dy;
    if(!(x>=0&&x<size&&y>=0&&y<size)) {gap=cell;edge=true;break;}
    cell=y*size+x;
    incoming=reverse;
  }
  const lit=signals.filter(cell=>reached.has(cell)).length;
  return {reached,lit,won:connected&&lit===signals.length,connected,gap,edge};
}

function railTile(mask) {
  const d={3:'M50 0Q50 50 100 50',5:'M50 0V100',6:'M100 50Q50 50 50 100',
    9:'M0 50Q50 50 50 0',10:'M0 50H100',12:'M0 50Q50 50 50 100'}[mask];
  return `<span class="rail-piece" aria-hidden="true"><svg viewBox="0 0 100 100">
    <path d="${d}" stroke="var(--track-shadow)" stroke-width="32"/>
    <path d="${d}" stroke="var(--track)" stroke-width="22"/>
    <path d="${d}" stroke="var(--track-shadow)" stroke-width="10" stroke-dasharray="7 5"/>
  </svg></span>`;
}

function rails(host,layout,restored,save,win,signal,preview) {
  const size=layout.size;
  const requiredSignals=layout.signals.length;
  const tiles=Array.isArray(restored)&&restored.length===layout.tiles.length&&restored.every(mask=>Object.hasOwn(railNames,mask))
    ?restored.slice():layout.tiles.slice();
  const entryRow=Math.floor(layout.start/size)+1;
  const exitRow=Math.floor(layout.exit/size)+1;
  const rotations=tiles.map(()=>0), turnHistory=[];
  let reverse=false,trainFrame=0;
  host.innerHTML=`<div class="arcade-board-head"><strong data-rail-status></strong>
    <button type="button" class="secondary" data-rail-reverse aria-pressed="false">↻ 顺时针</button></div>
    <div class="rail-board" style="--cells:${size}">
      <div class="rail-lane" aria-hidden="true"><div class="rail-port" data-rail-port="entry" style="grid-row:${entryRow}"><span>进站</span></div></div>
      <div class="arcade-grid rail-grid" role="group" aria-label="轨道棋盘"></div>
      <div class="rail-lane" aria-hidden="true"><div class="rail-port" data-rail-port="exit" style="grid-row:${exitRow}"><span>出站</span></div></div>
    </div>
    <span class="rail-runner" hidden><svg viewBox="-3 -4 92 58">${engine}</svg></span><div class="rail-tools"><p class="rail-guide" role="status" data-rail-guide></p>
      <button type="button" class="secondary" data-rail-test>试车</button>
      <button type="button" class="secondary" data-rail-undo>撤回</button></div>`;
  const grid=host.querySelector('.rail-grid'), status=host.querySelector('[data-rail-status]');
  const guide=host.querySelector('[data-rail-guide]');
  const undo=host.querySelector('[data-rail-undo]');
  const entryPort=host.querySelector('[data-rail-port=entry]'), exitPort=host.querySelector('[data-rail-port=exit]');
  const cells=tiles.map((mask,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='rail-cell';
    button.dataset.station=index===layout.start?'start':index===layout.exit?'exit':layout.signals.includes(index)?'signal':'';
    button.innerHTML=railTile(mask);
    function rotate(direction) {
      turnHistory.push([index,direction]);
      turn(index,direction);
    }
    button.addEventListener('click',()=>rotate(reverse?-1:1),{signal});
    button.addEventListener('contextmenu',event=>{
      event.preventDefault();
      if(!host.inert) rotate(reverse?1:-1);
    },{signal});
    grid.append(button);
    return button;
  });
  const train=host.querySelector('.rail-runner'),switcher=host.querySelector('[data-rail-reverse]');
  const trial=host.querySelector('[data-rail-test]');
  switcher.addEventListener('click',()=>{
    reverse=!reverse;
    switcher.setAttribute('aria-pressed',String(reverse));
    switcher.textContent=reverse?'↺ 逆时针':'↻ 顺时针';
  },{signal});
  function stopTrain() {
    cancelAnimationFrame(trainFrame);
    train.hidden=true;
    trial.disabled=false;
  }
  function ride(result) {
    stopTrain();
    const path=[...result.reached], end=path.at(-1);
    const stop=result.gap>=0?result.gap:end;
    const destination=result.connected?'已到出站口。':`断口在第 ${Math.floor(stop/size)+1} 行、第 ${stop%size+1} 列。`;
    const hint=result.won?'全线贯通，列车到站！':destination+(result.connected?'还有信标没点亮。':'');
    if(!path.length||reducedMotion.matches) {guide.textContent=hint;return;}
    const box=host.getBoundingClientRect();
    const centers=path.map(index=>{
      const r=cells[index].getBoundingClientRect();
      return {x:r.left-box.left+r.width/2,y:r.top-box.top+r.height/2,w:r.width};
    });
    const start=centers[0],last=centers.at(-1);
    centers.unshift({...start,x:start.x-start.w*.85});
    if(result.connected) centers.push({...last,x:last.x+last.w*.85});
    else if(result.gap>=0&&!result.edge) {
      const gap=cells[result.gap].getBoundingClientRect();
      centers.push({x:(last.x+gap.left-box.left+gap.width/2)/2,y:(last.y+gap.top-box.top+gap.height/2)/2});
    }
    const began=performance.now(), duration=Math.min(3400,centers.length*174);
    trial.disabled=true;
    train.hidden=false;
    train.style.width=Math.max(23,start.w*.84)+'px';
    guide.textContent=result.won?'星轨列车出发！':'正在沿亮起的轨道试车…';
    cue([523,784]);
    function run(now) {
      const t=Math.min(1,Math.max(0,(now-began)/duration))*(centers.length-1);
      const i=Math.min(centers.length-2,Math.floor(t)),a=centers[i],b=centers[i+1];
      train.style.left=a.x+(b.x-a.x)*(t-i)+'px';
      train.style.top=a.y+(b.y-a.y)*(t-i)+'px';
      train.style.transform='translate(-50%,-50%) rotate('+Math.atan2(b.y-a.y,b.x-a.x)+'rad)';
      if(t<centers.length-1) trainFrame=requestAnimationFrame(run);
      else {trial.disabled=false;guide.textContent=hint;train.hidden=result.won;cue(result.connected?[880]:[294,220]);}
    }
    trainFrame=requestAnimationFrame(run);
  }
  trial.addEventListener('click',()=>ride(traceRails(layout,tiles)),{signal});
  signal.addEventListener('abort',stopTrain,{once:true});
  function turn(index,direction) {
    stopTrain();
    const previous=traceRails(layout,tiles);
    const mask=tiles[index];
    tiles[index]=direction>0?rotateTrack(mask):(mask>>1)|((mask&1)<<3);
    rotations[index]+=90*direction;
    cells[index].firstElementChild.style.setProperty('--rail-rotation',rotations[index]+'deg');
    save(tiles);
    const result=draw();
    if(result.won) {ride(result);win(tiles);}
    else cue(result.lit>previous.lit?[523,659,784]:result.reached.size>previous.reached.size?[440,554]:[305]);
  }
  function draw() {
    const result=traceRails(layout,tiles);
    meter(host,(result.lit+Number(result.connected))/(requiredSignals+1));
    const entryAligned=Boolean(tiles[layout.start]&8), exitAligned=Boolean(tiles[layout.exit]&2);
    entryPort.classList.toggle('is-aligned',entryAligned);
    exitPort.classList.toggle('is-aligned',exitAligned);
    exitPort.classList.toggle('is-powered',result.connected);
    status.textContent='已点亮信标 '+progress(result.lit,requiredSignals,'座',preview);
    let hint='沿亮起的轨道找断口，把相邻两段接上。';
    if(!entryAligned) hint='先转动进站方块，让一端的开口接上左侧箭头。';
    else if(result.won) hint='进站、信标和出站都已接通。';
    else if(result.connected) hint='已接通出站口，把剩下的信标串入线路。';
    else if(!exitAligned) hint='进站已接上。转动出站方块，让一端的开口朝右。';
    else if(result.edge) hint='亮起的轨道在边缘断开，把标出的方块接回棋盘内。';
    if(guide.textContent!==hint) guide.textContent=hint;
    undo.disabled=!turnHistory.length;
    cells.forEach((button,index)=>{
      const mask=tiles[index];
      button.classList.toggle('is-live',result.reached.has(index));
      button.classList.toggle('is-next',entryAligned&&index===result.gap);
      const station={start:'进站口接左边，',exit:'出站口接右边，',signal:'信标，'}[button.dataset.station]??'';
      button.setAttribute('aria-label',`${Math.floor(index/size)+1} 行 ${index%size+1} 列，${station}开口朝${railNames[mask]}`);
    });
    return result;
  }
  undo.addEventListener('click',()=>{
    if(!turnHistory.length)return;
    const [index,dir]=turnHistory.pop();
    turn(index,-dir);
  },{signal});
  arrowGrid(grid,size,signal);
  const initial=draw();
  if(initial.won) queueMicrotask(()=>{if(!signal.aborted) win(tiles);});
}

function hotPot(kind) {
  const meals=[
    '<circle r="20" fill="#f04a3c"/><path d="M0-14 -18-20 -7-7 -12 1 1-6 13-1 8-10 16-19 3-14 0-23Z" fill="#51a257"/>',
    '<ellipse rx="25" ry="18" fill="#fff7da"/><circle r="12" fill="#ffad1f"/>',
    '<path fill="#ffe690" d="M-20 11V-7L12-21 22-12V15Z"/><path fill="#d79731" d="M-20-7 22-12V15L-20 11Z"/><circle cx="5" cy="1" r="6" fill="#ffdb71"/>',
    '<path fill="none" stroke="#ffe188" stroke-width="6" d="M-24-12Q-12-21 0-12T24-12M-24 0Q-12-9 0 0T24 0M-24 12Q-12 3 0 12T24 12"/>',
    '<path fill="#ffe4ba" d="M-25 5Q0-34 25 5Q0 22-25 5Z"/><path d="M-10-6 -5 6M0-12 3 6M9-7 13 5" stroke="#d9915f" stroke-width="4"/>',
    '<path d="M-20 0C-12-27 32-18 18 3Q8 18-11 10Z" fill="#ec8033"/><path d="M-15-4 -30-16 -28 7 -15 3" fill="#ffafa4"/>',
    '<rect x="-18" y="-16" width="36" height="32" rx="6" fill="#eda748"/><path d="M-12-8H9L-12 6Z" fill="#ffdb82"/>',
    '<path d="M-26 8Q-10-22 21-10L28 6Q-10-4-19 20Z" stroke="#ffe5b3" stroke-width="6" fill="#cd5848"/>'
  ];
  const broth=['#e04a2c','#efb846','#f7bb47','#c37a38','#c58853','#db994a','#c07731','#a84730'][kind];
  return `<svg viewBox="0 0 308 178" class="chef-pot" aria-hidden="true">
    <defs><linearGradient id="copper"><stop stop-color="#924747"/><stop offset=".29" stop-color="#f48154"/><stop offset=".74" stop-color="#c85843"/><stop offset="1" stop-color="#833842"/></linearGradient></defs>
    <ellipse cx="154" cy="160" rx="132" ry="16" fill="#2b1729"/>
    <g class="chef-fire">${Array.from({length:9},(_,i)=>`<path transform="translate(${56+i*24} 159)" fill="#ffb034" d="M0 5Q-19-1 1-36Q21-1 0 5"/>`).join('')}</g>
    <path d="M46 85C-10 39-5 112 52 107M262 85C318 39 313 112 256 107" fill="none" stroke="#ffd698" stroke-width="13"/>
    <path d="M35 64Q35 151 108 151H200Q273 151 273 64" fill="url(#copper)" stroke="#793142" stroke-width="4"/>
    <ellipse cx="154" cy="65" rx="120" ry="42" fill="#6e322d" stroke="#ffd09a" stroke-width="8"/>
    <ellipse cx="154" cy="65" rx="111" ry="34" fill="${broth||'#b87850'}"/>
    <g class="chef-food">${[-1,0,1].map((dx,i)=>`<g transform="translate(${154+dx*62} ${i===1?71:54}) rotate(${dx*20})">${meals[kind]??''}</g>`).join('')}</g>
    <path d="M116 50l7-12 11 10M195 73l11-11 11 10M66 72l16-3-1 12" fill="#92cb62"/>
    <g fill="#ffeabc" class="chef-bubbles"><circle cx="90" cy="38" r="5"/><circle cx="162" cy="48" r="6"/><circle cx="238" cy="67" r="4"/></g>
    <path d="M131 122v6m46-6v6" stroke="#402338" stroke-width="7" stroke-linecap="round"/>
    <path d="M147 126q7 13 14 0" stroke="#ffdd9b" stroke-width="4" fill="none"/>
  </svg>`;
}

function kitchen(host,layout,restored,save,win,signal,preview) {
  const {orders}=layout;
  const history=Array.isArray(restored)?restored:restored?.served;
  const served=Array.isArray(history)?history.slice(0,orders.length):[];
  let chain=Number(restored?.chain)||0, best=Number(restored?.best)||0, perfect=Number(restored?.perfect)||0, auto, paused=false;
  let ignited=null,frame=0,lastReading=null;
  host.innerHTML=`<div class="arcade-board-head"><strong data-kitchen-progress></strong>
    <span data-kitchen-streak></span></div>
    <div class="kitchen-tickets" aria-label="订单">${orders.map(order=>`<span aria-label="${food[order.ingredient][1]}">${food[order.ingredient][0]}</span>`).join('')}</div>
    <div class="kitchen-stove">
      <div class="kitchen-pot" aria-hidden="true">
        <div class="kitchen-steam"><i></i><i></i><i></i></div>
        <div data-cooking-art></div>
      </div>
      <strong data-kitchen-dish></strong>
      <div class="heat-meter" aria-label="火候"><span class="heat-zone"><i></i></span><span class="heat-needle"><i></i></span></div>
      <div class="heat-scale"><span>小火</span><span>大火</span></div>
      <div class="arcade-inline">
        <button type="button" class="confirm" data-kitchen-action>点火</button>
        <span role="status" data-kitchen-note>对准亮区起锅，正中为完美。也可以按空格。</span>
      </div>
    </div>`;
  const stove=host.querySelector('.kitchen-stove'), action=host.querySelector('[data-kitchen-action]');
  const needle=host.querySelector('.heat-needle'), zone=host.querySelector('.heat-zone');
  const note=host.querySelector('[data-kitchen-note]');
  const tickets=host.querySelectorAll('.kitchen-tickets span');
  const order=()=>orders[served.length];
  function stop() {
    clearTimeout(auto);
    ignited=null;
    lastReading=null;
    cancelAnimationFrame(frame);
    stove.classList.remove('is-cooking','is-ready');
  }
  function draw() {
    const pending=order();
    host.querySelector('[data-kitchen-progress]').textContent='已出餐 '+progress(served.length,orders.length,'道',preview);
    meter(host,served.length/orders.length);
    host.querySelector('[data-kitchen-streak]').textContent='完美 '+perfect+' · '+(pending?'连击 '+chain:'最高连击 '+best);
    tickets.forEach((ticket,index)=>{
      ticket.classList.toggle('is-served',index<served.length);
      if(index===served.length) ticket.setAttribute('aria-current','step');
      else ticket.removeAttribute('aria-current');
    });
    action.disabled=!pending;
    action.textContent=pending?'点火':'全部出餐';
    const name=pending?food[pending.ingredient][1]:'订单已送齐';
    host.querySelector('[data-cooking-art]').innerHTML=hotPot((pending??orders.at(-1)).ingredient);
    host.querySelector('[data-kitchen-dish]').textContent=name;
    if(pending) {
      zone.style.left=pending.low/10+'%';
      zone.style.width=(pending.high-pending.low)/10+'%';
      needle.style.transform='translateX(0%)';
    }
  }
  function reading(time) {
    const period=order().period, phase=Math.max(0,Math.floor(time-ignited))%period;
    return {phase,heat:Math.floor(2000*Math.min(phase,period-phase)/period)};
  }
  function tick(time) {
    if(ignited===null||signal.aborted) return;
    const current=reading(time),{heat}=current;
    lastReading={...current,time};
    needle.style.transform=`translateX(${heat/10}%)`;
    stove.classList.toggle('is-ready',heat>=order().low&&heat<=order().high);
    frame=requestAnimationFrame(tick);
  }
  function serve(event) {
    if(!order()) return;
    if(ignited===null) {
      clearTimeout(auto);
      ignited=performance.now();
      paused=false;
      cue([330,440]);
      stove.classList.add('is-cooking');
      action.textContent='起锅';
      note.textContent='进入亮区时起锅，瞄准中间的金线！';
      frame=requestAnimationFrame(tick);
      return;
    }
    const now=performance.now();
    const tappedAt=event.timeStamp>=ignited&&event.timeStamp<=now?event.timeStamp:now;
    const {phase,heat}=lastReading&&tappedAt>=lastReading.time&&tappedAt-lastReading.time<=40
      ?lastReading:reading(tappedAt);
    const {low,high}=order();
    if(heat<low||heat>high) {
      chain=0;
      save({served,best,perfect,chain});
      host.querySelector('[data-kitchen-streak]').textContent='完美 '+perfect+' · 连击 0';
      cue([220,165]);
      note.textContent=heat<low?'火候偏低，再等一等。':'火候偏高，等指针回落。';
      animateFeedback(action,[{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'translateX(0)'}],155);
      return;
    }
    const excellent=Math.abs(heat-(low+high)/2)<=(high-low)*.18;
    if(excellent) perfect++;
    best=Math.max(best,++chain);
    cue(excellent?[660,880,1100]:[523,784]);
    served.push(phase);
    save({served,best,perfect,chain});
    stop();
    draw();
    animateFeedback(stove.querySelector('.kitchen-pot'),[{transform:'translateY(5px) scale(.93)'},{transform:'translateY(-6px) scale(1.06)'},{transform:'none'}],255);
    note.textContent=(excellent?'完美火候！':'出餐成功！')+(order()?'下一道即将自动点火。':'所有订单都已完成。');
    if(!order()) win(served);
    else {
      action.textContent='立即点火';
      auto=setTimeout(()=>{if(!signal.aborted&&!paused&&!document.hidden) serve();},1250);
    }
  }
  action.addEventListener('click',serve,{signal});
  document.addEventListener('keydown',event=>{
    if(event.code!=='Space'||event.repeat||event.altKey||event.metaKey||event.ctrlKey||host.inert||
      (event.target.closest('button,a')&&event.target!==action)) return;
    event.preventDefault();
    serve(event);
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&order()) {
      paused=true;
      stop();
      draw();
      note.textContent='火已关上，继续时可重新点火。';
    }
  },{signal});
  signal.addEventListener('abort',stop,{once:true});
  draw();
  if(!order()) queueMicrotask(()=>{if(!signal.aborted) win(served);});
}

function turnCandy(points) {
  const right=Math.max(...points.map(([,y])=>y));
  return points.map(([x,y])=>[right-y,x]);
}

function candyShape(piece,turns) {
  for(let i=0;i<turns;i++) piece=turnCandy(piece);
  return piece;
}

function centeredCandyPlacement(shape,turns,size,[x,y]) {
  const centerX=shape.reduce((sum,[dx])=>sum+dx,0)/shape.length;
  const centerY=shape.reduce((sum,[,dy])=>sum+dy,0)/shape.length;
  const maxX=size-1-Math.max(...shape.map(([dx])=>dx));
  const maxY=size-1-Math.max(...shape.map(([,dy])=>dy));
  return [Math.max(0,Math.min(maxX,Math.round(x-centerX))),
    Math.max(0,Math.min(maxY,Math.round(y-centerY))),turns];
}

function candy(host,layout,restored,save,win,signal,preview) {
  const {size,pieces,blocked}=layout;
  const placed=pieces.map(()=>null),history=[];
  const remember=()=>history.push({placed:placed.slice(),selected,turns});
  let selected=-1,turns=0,target=null,drag=null,suppressClick=-1;
  host.innerHTML=`<div class="arcade-board-head"><strong data-candy-progress></strong><span>拖入盒子，或选中后点按定位</span></div>
    <div class="arcade-grid candy-grid" style="--cells:${size}" aria-label="棉糖盒"></div>
    <div class="candy-tray" aria-label="棉糖块"></div>
    <div class="arcade-inline"><button type="button" class="secondary" data-candy-turn>↻ 旋转</button>
      <button type="button" class="secondary" data-candy-undo>撤回</button>
      <button type="button" class="secondary" data-candy-peek>试摆</button>
      <button type="button" class="secondary" data-candy-drop disabled>放下</button>
      <span data-candy-note role="status">选择一块棉糖开始装盒。</span></div>`;
  const drop=host.querySelector('[data-candy-drop]');
  const undo=host.querySelector('[data-candy-undo]'),peek=host.querySelector('[data-candy-peek]');
  const grid=host.querySelector('.candy-grid'), tray=host.querySelector('.candy-tray');
  const note=host.querySelector('[data-candy-note]'), rotate=host.querySelector('[data-candy-turn]');
  const positions=Array.from({length:size**2},()=>{
    const button=document.createElement('button');
    button.type='button';
    grid.append(button);
    return button;
  });
  const tokens=pieces.map((_,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.style.setProperty('--piece',candyColors[i]);
    tray.append(button);
    return button;
  });
  const points=(index,[x,y,r])=>candyShape(pieces[index],r).map(([dx,dy])=>[x+dx,y+dy]);
  const toCell=([x,y])=>y*size+x;
  const placementAt=point=>centeredCandyPlacement(candyShape(pieces[selected],turns),turns,size,point);
  function boardPoint(button,index,event) {
    const x=index%size,y=Math.floor(index/size);
    if(!Number.isFinite(event.clientX)||(event.type==='click'&&event.detail===0)) return [x,y];
    const rect=button.getBoundingClientRect();
    const dx=event.clientX-rect.left-rect.width/2,dy=event.clientY-rect.top-rect.height/2;
    // Ignore subpixel rounding around the center, where even-sized pieces have a tie.
    return [x+(Math.abs(dx)<1?0:dx/rect.width),y+(Math.abs(dy)<1?0:dy/rect.height)];
  }
  function filled() {
    const cells=new Map(blocked.map(cell=>[cell,-1]));
    placed.forEach((placement,index)=>{
      if(placement) for(const point of points(index,placement)) cells.set(toCell(point),index);
    });
    return cells;
  }
  const fits=(shape,cells)=>shape.every(([x,y])=>x>=0&&x<size&&y>=0&&y<size&&!cells.has(toCell([x,y])));
  if(Array.isArray(restored)) restored.forEach((entry,index)=>{
    if(index<pieces.length&&Array.isArray(entry)&&entry.length===3&&entry.every(Number.isInteger)&&
       entry[2]>=0&&entry[2]<4&&fits(points(index,entry),filled())) placed[index]=entry;
  });
  function draw() {
    const cells=filled(), count=placed.filter(Boolean).length;
    const shape=selected>=0&&target?points(selected,placementAt(target)):[];
    const ghost=new Set(shape.map(toCell)), canPlace=fits(shape,cells);
    host.querySelector('[data-candy-progress]').textContent='已装入 '+progress(count,pieces.length,'块',preview);
    positions.forEach((button,index)=>{
      const piece=cells.get(index);
      button.dataset.filled=piece===-1?'blocked':piece===undefined?'':'candy';
      button.dataset.ghost=ghost.has(index)?(canPlace?'fit':'clash'):'';
      button.textContent=piece===-1?'✦':'';
      if(piece>=0)button.dataset.sweet=String(piece%4);
      else delete button.dataset.sweet;
      button.style.setProperty('--piece',piece>=0?candyColors[piece]:selected>=0?candyColors[selected]:'');
      const state=piece===-1?'盒角，仅可定位':piece===undefined?'空位':`已放棉糖 ${piece+1}`;
      button.setAttribute('aria-label',`${Math.floor(index/size)+1} 行 ${index%size+1} 列，${state}`);
    });
    tokens.forEach((button,index)=>{
      const pixels=candyShape(pieces[index],index===selected?turns:(placed[index]?.[2]??0));
      button.classList.toggle('is-placed',Boolean(placed[index]));
      button.setAttribute('aria-pressed',String(selected===index));
      button.setAttribute('aria-label',`棉糖 ${index+1}${placed[index]?'，已放置，点按取出':''}`);
      const w=1+Math.max(...pixels.map(([x])=>x)), h=1+Math.max(...pixels.map(([,y])=>y));
      button.innerHTML=`<span class="candy-shape" style="--w:${w};--h:${h}">${pixels.map(([x,y])=>`<i style="grid-column:${x+1};grid-row:${y+1}"></i>`).join('')}</span>`;
    });
    drop.disabled=!shape.length||!canPlace;
    undo.disabled=!history.length;
    rotate.disabled=peek.disabled=selected<0;
    meter(host,count/pieces.length);
    return count===pieces.length;
  }
  function selectPiece(index) {
    if(placed[index]) remember();
    target=null;
    cue([440+index*36]);
    turns=placed[index]?.[2]??(selected===index?turns:0);
    selected=index;
    if(placed[index]) {
      placed[index]=null;
      save(placed);
    }
    note.textContent='点盒子里想放棉糖中心的位置。';
    draw();
  }
  function aim(point) {
    const previous=selected>=0&&target?placementAt(target):null;
    target=point;
    if(selected<0) return;
    const next=target?placementAt(target):null;
    if(!previous&&!next) return;
    if(!next||!previous||next[0]!==previous[0]||next[1]!==previous[1]) draw();
  }
  function place(point) {
    target=point;
    const placement=placementAt(point), shape=points(selected,placement);
    if(!fits(shape,filled())) {
      cue([196,165]);
      note.textContent='这里放不下，换个空位或旋转一下。';
      draw();
      return;
    }
    remember();
    cue([523,659+selected*20]);
    placed[selected]=placement;
    selected=-1;
    save(placed);
    note.textContent='已装好这块。点已放的棉糖可以取出。';
    const cleared=draw();
    shape.forEach(point=>animateFeedback(positions[toCell(point)],
      [{transform:'scale(.85)',filter:'brightness(1.25)'},{transform:'none',filter:'none'}],185));
    if(cleared) win(placed);
  }
  function dragPoint(event) {
    const box=grid.getBoundingClientRect();
    if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom) return null;
    const first=positions[0].getBoundingClientRect(),step=positions[1].getBoundingClientRect().left-first.left;
    return [(event.clientX-first.left-first.width/2)/step,(event.clientY-first.top-first.height/2)/step];
  }
  function bindDrag(button,pick) {
    button.addEventListener('click',event=>{
      if(event.detail&&suppressClick===button) {
        suppressClick=null;
        event.stopImmediatePropagation();
        return;
      }
      if(tokens.includes(button))selectPiece(pick());
    },{signal});
    button.addEventListener('pointerdown',event=>{
      suppressClick=null;
      const index=pick();
      if(event.button!==0||!event.isPrimary||!(index>=0)) return;
      button.setPointerCapture(event.pointerId);
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,index,active:false,origin:placed[index]};
    },{signal});
    button.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId) return;
      if(!drag.active) {
        if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7) return;
        drag.active=true;
        target=null;
        selectPiece(drag.index);
        host.dataset.dragging='';
      }
      aim(dragPoint(event));
    },{signal});
    for(const name of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(name,event=>{
      if(drag?.id!==event.pointerId) return;
      const {active,origin,index}=drag;
      drag=null;
      if(!active) return;
      delete host.dataset.dragging;
      suppressClick=button;
      const point=name==='pointerup'?dragPoint(event):null;
      if(origin&&(!point||!fits(points(index,placementAt(point)),filled()))) {
        placed[index]=origin;
        history.pop();
        selected=-1;target=null;save(placed);draw();
        note.textContent='棉糖已放回原位。';
      } else if(point) place(point);
      else aim(null);
    },{signal});
  }
  tokens.forEach((button,index)=>bindDrag(button,()=>index));
  positions.forEach((button,index)=>bindDrag(button,()=>selected<0?filled().get(index):-1));
  signal.addEventListener('abort',()=>delete host.dataset.dragging,{once:true});
  function spin() {
    if(selected<0) return;
    cue([554]);
    turns=(turns+1)%4;
    draw();
  }
  undo.addEventListener('click',()=>{
    if(!history.length) return;
    const state=history.pop();
    placed.splice(0,placed.length,...state.placed);
    selected=state.selected;turns=state.turns;target=null;
    save(placed);draw();cue([392,330]);
    note.textContent='已撤回上一步。';
  },{signal});
  drop.addEventListener('click',()=>{if(selected>=0&&target)place(target);},{signal});
  peek.addEventListener('click',()=>{
    if(selected<0)return;
    const cells=filled(),options=[],seen=new Set();
    for(let i=0;i<positions.length;i++) {
      const point=[i%size,Math.floor(i/size)];
      const placement=placementAt(point),key=placement.join(',');
      if(!seen.has(key)&&fits(points(selected,placement),cells)) options.push(point);
      seen.add(key);
    }
    if(!options.length) {
      note.textContent='这个方向放不下，试试旋转或撤回。';
      cue([220]);return;
    }
    const at=options.findIndex(([x,y])=>target&&target[0]===x&&target[1]===y);
    target=options[(at+1)%options.length];
    draw();cue([659]);
    note.textContent='点「放下」确认，或再点「试摆」换位置。';
  },{signal});
  rotate.addEventListener('click',spin,{signal});
  document.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()==='r'&&!event.altKey&&!event.ctrlKey&&!event.metaKey) spin();
  },{signal});
  positions.forEach((button,index)=>{
    for(const name of ['pointerenter','pointermove','focus']) button.addEventListener(name,event=>{
      if(!drag?.active) aim(boardPoint(button,index,event));
    },{signal});
    button.addEventListener('click',event=>{
      if(selected<0) {
        const picked=filled().get(index);
        if(picked>=0) tokens[picked].click();
        return;
      }
      place(boardPoint(button,index,event));
    },{signal});
  });
  grid.addEventListener('pointerleave',()=>{
    if(target&&!drag?.active&&drop.disabled) aim(null);
  },{signal});
  // A piece's centroid can land in a gutter, including the four rounded corners
  // between cells. Treat the entire grid as a continuous placement surface.
  grid.addEventListener('pointermove',event=>{
    if(event.target===grid&&!drag?.active&&selected>=0) aim(dragPoint(event));
  },{signal});
  grid.addEventListener('click',event=>{
    if(event.target!==grid||drag?.active) return;
    const point=dragPoint(event);
    if(!point) return;
    if(selected>=0) place(point);
    else {
      const [x,y]=point.map(Math.round);
      if(x<0||x>=size||y<0||y>=size)return;
      const index=filled().get(y*size+x);
      if(index>=0) selectPiece(index);
    }
  },{signal});
  arrowGrid(grid,size,signal);
  if(draw()) queueMicrotask(()=>{if(!signal.aborted) win(placed);});
}

function canPour(bins,capacity,from,to) {
  const item=bins[from]?.at(-1),target=bins[to];
  return from!==to&&item!==undefined&&target&&target.length<capacity&&(!target.length||target.at(-1)===item);
}

function pour(bins,capacity,from,to) {
  if(!canPour(bins,capacity,from,to)) return false;
  const source=bins[from], target=bins[to], item=source?.at(-1);
  while(target.length<capacity&&source.at(-1)===item) target.push(source.pop());
  return true;
}

function sort(host,layout,restored,save,win,signal,preview) {
  const {capacity}=layout;
  const kindCount=new Set(layout.bins.flat()).size;
  const moves=[];
  let bins=layout.bins.map(items=>items.slice()), selected=-1;
  if(Array.isArray(restored)) for(const move of restored.slice(0,250)) {
    if(!Array.isArray(move)||move.length!==2||!move.every(Number.isInteger)||!pour(bins,capacity,...move)) break;
    moves.push(move);
  }
  host.innerHTML=`<div class="arcade-board-head"><strong data-sort-progress></strong><span>点起点桶，再点目标桶</span></div>
    <div class="sort-rack" style="--bins:${layout.bins.length}" aria-label="回收桶"></div>
    <div class="arcade-inline"><button type="button" class="secondary" data-sort-undo>撤回上一步</button>
      <span role="status" data-sort-note>空桶可以用来周转。</span></div>`;
  const rack=host.querySelector('.sort-rack'), undo=host.querySelector('[data-sort-undo]');
  const note=host.querySelector('[data-sort-note]');
  const buttons=bins.map((_,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='sort-bin';
    button.dataset.bin=index;
    rack.append(button);
    return button;
  });
  const cols=bins.length===9?3:bins.length<=6?3:4;
  rack.style.setProperty('--columns',cols);
  const topRun=items=>{
    let n=0;
    for(let i=items.length-1;i>=0&&items[i]===items.at(-1);i--) n++;
    return n;
  };
  function draw() {
    let count=0;
    rack.classList.toggle('is-selecting',selected>=0);
    bins.forEach((items,index)=>{
      const button=buttons[index], complete=items.length===capacity&&items.every(item=>item===items[0]);
      const target=canPour(bins,capacity,selected,index);
      const movable=target?Math.min(topRun(bins[selected]),capacity-items.length):0;
      if(complete) count++;
      button.classList.toggle('is-sorted',complete);
      button.classList.toggle('is-target',Boolean(target));
      button.setAttribute('aria-pressed',String(selected===index));
      button.setAttribute('aria-label',`${index+1} 号桶，${items.length?items.map(item=>recycling[item][1]).reverse().join('、'):'空桶'}${target?'，可以放入':''}`);
      button.innerHTML='<span class="sort-stack">'+Array.from({length:capacity},(_,slot)=>{
        const item=items[slot], token=recycling[item];
        return token?`<span class="${index===selected&&slot>=items.length-topRun(items)?'lifted':''}" title="${token[1]}" style="--item:${token[2]}">${material(item)}</span>`:'<span></span>';
      }).reverse().join('')+`</span><small>${target?'＋'+movable:complete?'✓':index+1}</small>`;
    });
    host.querySelector('[data-sort-progress]').textContent='已归类 '+progress(count,kindCount,'桶',preview);
    meter(host,count/kindCount);
    undo.disabled=!moves.length;
    if(count!==kindCount&&!bins.some((source,i)=>source.length&&bins.some((dest,j)=>
      canPour(bins,capacity,i,j)&&(dest.length||topRun(source)<source.length)))) {
      note.textContent='当前没有能合并的路线，试试撤回。';
    }
    return count===kindCount;
  }
  function pick(index) {
    const button=buttons[index];
    let moved=0,origin,finished=false;
    if(selected===index) selected=-1;
    else if(selected<0) {
      if(bins[index].length) {
        selected=index;
        cue([392]);
        note.textContent='选中'+recycling[bins[index].at(-1)][1]+'，亮起的桶可放入。';
      }
    } else {
      if(moves.length>=250) {
        note.textContent='可以撤回几步，重新试一条分拣路线。';
        return;
      }
      const before=bins[index].length;
      origin=buttons[selected].getBoundingClientRect();
      if(!pour(bins,capacity,selected,index)) {
        cue([220]);
        note.textContent='请选择空桶，或顶部同类且有空位的桶。';
        if(bins[index].length) selected=index;
        draw();
        return;
      }
      moved=bins[index].length-before;
      moves.push([selected,index]);
      selected=-1;
      save(moves);
      finished=bins[index].length===capacity&&bins[index].every(v=>v===bins[index][0]);
      cue(finished?[523,659,784]:[392,523]);
      note.textContent=finished?'整桶完成，爱心已送出！':'已移动 '+moved+' 件'+recycling[bins[index].at(-1)][1]+'。';
    }
    const cleared=draw();
    if(moved) {
      const row=capacity-bins[index].length;
      Array.from(button.querySelector('.sort-stack').children).slice(row,row+moved).reverse().forEach((chip,i)=>{
        const r=chip.getBoundingClientRect(),dx=origin.left+origin.width/2-r.left-r.width/2,dy=origin.top-r.top;
        animateFeedback(chip,[{transform:`translate(${dx}px,${dy}px) scale(.9)`},
          {transform:`translate(${dx/2}px,${dy/2-24}px) scale(1.05)`},{transform:'none'}],305,i*35);
      });
    }
    if(cleared) win(moves);
  }
  let drag=null,suppress=null;
  buttons.forEach((button,index)=>{
    button.addEventListener('click',event=>{
      if(event.detail&&suppress===button){suppress=null;return;}
      pick(index);
    },{signal});
    button.addEventListener('pointerdown',event=>{
      suppress=null;
      if(event.button!==0||!event.isPrimary||!bins[index].length)return;
      button.setPointerCapture(event.pointerId);
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,active:false};
    },{signal});
    const destination=e=>buttons.indexOf(document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-bin]'));
    button.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId)return;
      if(!drag.active) {
        if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<8)return;
        drag.active=true;
        selected=index;
        draw();
        note.textContent='拖到亮起的桶上松开。';
      }
      const target=destination(event);
      buttons.forEach((node,i)=>node.classList.toggle('aimed',i===target&&node.classList.contains('is-target')));
    },{signal});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,event=>{
      if(drag?.id!==event.pointerId)return;
      const active=drag.active;
      drag=null;
      if(!active)return;
      suppress=button;
      buttons.forEach(node=>node.classList.remove('aimed'));
      const to=destination(event);
      if(name==='pointerup'&&canPour(bins,capacity,index,to))pick(to);
      else {selected=-1;draw();note.textContent='已取消搬运。';}
    },{signal});
  });
  document.addEventListener('keydown',event=>{
    if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||host.inert||drag||!/^[1-9]$/.test(event.key))return;
    event.preventDefault();
    if(Number(event.key)<=buttons.length)pick(Number(event.key)-1);
  },{signal});
  undo.addEventListener('click',()=>{
    moves.pop();
    bins=layout.bins.map(items=>items.slice());
    for(const move of moves) pour(bins,capacity,...move);
    selected=-1;
    save(moves);
    note.textContent='已撤回一步。';
    draw();
  },{signal});
  arrowGrid(rack,cols,signal);
  if(draw()) queueMicrotask(()=>{if(!signal.aborted) win(moves);});
}

import {skies} from './skies.js';

export const marketGameBoards={rails,kitchen,echo,candy,sort,skies};

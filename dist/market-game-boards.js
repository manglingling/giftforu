const railNames={3:'上、右',5:'上、下',6:'右、下',9:'左、上',10:'左、右',12:'下、左'};
const railDirections=[[0,-1,1,4],[1,0,2,8],[0,1,4,1],[-1,0,8,2]];
const candyColors=['#f185ab','#6bd9ce','#eab570','#b5a0ff','#96cf74','#ef9075','#81bdf3','#e1a3d8','#f5d45f','#4fbc91'];
const food=[['🍲','番茄火锅'],['🍳','温泉蛋'],['🫕','芝士炖锅'],['🍜','高汤面'],['🥟','煎饺'],['🍤','炸虾'],['🍛','咖喱饭'],['🥘','寿喜烧']];
const bells=[['🍃','枝芽'],['💧','露滴'],['🌙','月光'],['☁️','流云']];
const recycling=[['🥫','金属罐','#ecc46c'],['🗞️','旧报纸','#9cdbea'],['🧴','塑料瓶','#f9a88d'],['📦','纸箱','#c5afee'],['🍾','玻璃瓶','#a8daa6'],['🔋','废电池','#ecc293'],['🧦','旧织物','#f3acd3']];

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const rotateTrack=mask=>(mask<<1&15)|(mask>>3);
const progress=(done,total,unit,preview)=>`${done}${preview?' / '+total:''} ${unit}`;
function animateFeedback(element,frames,duration,delay=0) {
  if(!reducedMotion.matches) element.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.8,.2,1)'});
}

function arrowGrid(grid,columns,signal) {
  grid.addEventListener('keydown',event=>{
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

function rails(host,layout,restored,save,win,signal,preview) {
  const size=layout.size;
  const requiredSignals=layout.signals.length;
  const tiles=Array.isArray(restored)&&restored.length===layout.tiles.length&&restored.every(mask=>Object.hasOwn(railNames,mask))
    ?restored.slice():layout.tiles.slice();
  const entryRow=Math.floor(layout.start/size)+1;
  const exitRow=Math.floor(layout.exit/size)+1;
  const rotations=tiles.map(()=>0), turnHistory=[];
  host.innerHTML=`<div class="arcade-board-head"><strong data-rail-status></strong>
    <span>↻ 点方块，顺时针转 90°</span></div>
    <div class="rail-board" style="--cells:${size}">
      <div class="rail-lane" aria-hidden="true"><div class="rail-port" data-rail-port="entry" style="grid-row:${entryRow}"><span>进站</span></div></div>
      <div class="arcade-grid rail-grid" role="group" aria-label="轨道棋盘"></div>
      <div class="rail-lane" aria-hidden="true"><div class="rail-port" data-rail-port="exit" style="grid-row:${exitRow}"><span>出站</span></div></div>
    </div>
    <div class="rail-tools"><p class="rail-guide" role="status" data-rail-guide></p>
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
    button.innerHTML=`<span class="rail-piece" aria-hidden="true"><span class="rail-center"></span>
      ${railDirections.map(([, ,bit],i)=>mask&bit?`<span class="rail-line rail-${i}"></span>`:'').join('')}
    </span>`;
    button.addEventListener('click',()=>{
      turnHistory.push(index);
      turn(index,1);
    },{signal});
    grid.append(button);
    return button;
  });
  function turn(index,direction) {
    const mask=tiles[index];
    tiles[index]=direction>0?rotateTrack(mask):(mask>>1)|((mask&1)<<3);
    rotations[index]+=90*direction;
    cells[index].firstElementChild.style.setProperty('--rail-rotation',rotations[index]+'deg');
    save(tiles);
    if(draw().won) win(tiles);
  }
  function draw() {
    const result=traceRails(layout,tiles);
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
    if(turnHistory.length) turn(turnHistory.pop(),-1);
  },{signal});
  arrowGrid(grid,size,signal);
  const initial=draw();
  if(initial.won) queueMicrotask(()=>{if(!signal.aborted) win(tiles);});
}

function kitchen(host,layout,restored,save,win,signal,preview) {
  const {orders}=layout;
  const served=Array.isArray(restored)?restored.slice(0,orders.length):[];
  let ignited=null,frame=0,lastReading=null;
  host.innerHTML=`<div class="arcade-board-head"><strong data-kitchen-progress></strong>
    <span>火候在高亮区间内时起锅</span></div>
    ${preview?`<div class="kitchen-tickets" aria-label="订单">${orders.map(order=>`<span aria-label="${food[order.ingredient][1]}">${food[order.ingredient][0]}</span>`).join('')}</div>`:''}
    <div class="kitchen-stove">
      <div class="kitchen-pot" aria-hidden="true">
        <div class="kitchen-steam"><i></i><i></i><i></i></div>
        <span></span><i class="kitchen-burner"></i>
      </div>
      <strong data-kitchen-dish></strong>
      <div class="heat-meter" aria-label="火候"><span class="heat-zone"></span><span class="heat-needle"><i></i></span></div>
      <div class="heat-scale"><span>小火</span><span>大火</span></div>
      <div class="arcade-inline">
        <button type="button" class="confirm" data-kitchen-action>点火</button>
        <span role="status" data-kitchen-note>准备好就点火。</span>
      </div>
    </div>`;
  const stove=host.querySelector('.kitchen-stove'), action=host.querySelector('[data-kitchen-action]');
  const needle=host.querySelector('.heat-needle'), zone=host.querySelector('.heat-zone');
  const note=host.querySelector('[data-kitchen-note]');
  const tickets=host.querySelectorAll('.kitchen-tickets span');
  const order=()=>orders[served.length];
  function stop() {
    ignited=null;
    lastReading=null;
    cancelAnimationFrame(frame);
    stove.classList.remove('is-cooking','is-ready');
  }
  function draw() {
    const pending=order();
    host.querySelector('[data-kitchen-progress]').textContent='已出餐 '+progress(served.length,orders.length,'道',preview);
    tickets.forEach((ticket,index)=>{
      ticket.classList.toggle('is-served',index<served.length);
      if(index===served.length) ticket.setAttribute('aria-current','step');
      else ticket.removeAttribute('aria-current');
    });
    action.disabled=!pending;
    action.textContent=pending?'点火':'全部出餐';
    const [icon,name]=pending?food[pending.ingredient]:['✓','订单已送齐'];
    host.querySelector('.kitchen-pot span').textContent=icon;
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
  action.addEventListener('click',event=>{
    if(!order()) return;
    if(ignited===null) {
      ignited=performance.now();
      stove.classList.add('is-cooking');
      action.textContent='起锅';
      note.textContent='指针进入高亮区间后起锅。';
      frame=requestAnimationFrame(tick);
      return;
    }
    const now=performance.now();
    const tappedAt=event.timeStamp>=ignited&&event.timeStamp<=now?event.timeStamp:now;
    const {phase,heat}=lastReading&&tappedAt>=lastReading.time&&tappedAt-lastReading.time<=40
      ?lastReading:reading(tappedAt);
    const {low,high}=order();
    if(heat<low||heat>high) {
      note.textContent=heat<low?'火候偏低，再等一等。':'火候偏高，等指针回落。';
      animateFeedback(action,[{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'translateX(0)'}],155);
      return;
    }
    served.push(phase);
    save(served);
    stop();
    draw();
    animateFeedback(stove.querySelector('.kitchen-pot'),[{transform:'translateY(5px) scale(.93)'},{transform:'translateY(-6px) scale(1.06)'},{transform:'none'}],255);
    note.textContent=order()?'出餐成功，准备下一道。':'所有订单都已完成。';
    if(!order()) win(served);
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&ignited!==null) {
      stop();
      draw();
      note.textContent='火已关上，继续时可重新点火。';
    }
  },{signal});
  signal.addEventListener('abort',stop,{once:true});
  draw();
  if(!order()) queueMicrotask(()=>{if(!signal.aborted) win(served);});
}

function echo(host,layout,restored,save,win,signal,preview) {
  // Older rounds keep their existing answers. Play that exact order for each round.
  const sequences=layout.stages.map(stage=>stage.reverse?[...stage.notes].reverse():stage.notes);
  const answers=Array.isArray(restored)?restored.slice(0,sequences.length):[];
  let input=[],phase='ready',audio,playback=0;
  host.innerHTML=`<div class="arcade-board-head"><strong data-echo-progress></strong>${preview?'<span data-echo-rule></span>':''}</div>
    <div class="echo-hill"><div class="echo-pads">${bells.map(([icon,name],i)=>`<button type="button" data-tone="${i}" aria-label="${name}，键盘 ${i+1}">
      <span>${icon}</span><small>${name}</small><kbd>${i+1}</kbd></button>`).join('')}</div></div>
    <div class="arcade-inline"><button type="button" class="confirm" data-echo-listen>聆听回声</button>
      <span data-echo-message role="status"></span></div>`;
  const pads=Array.from(host.querySelectorAll('[data-tone]'));
  const hill=host.querySelector('.echo-hill');
  const listen=host.querySelector('[data-echo-listen]'), message=host.querySelector('[data-echo-message]');
  const detail=host.querySelector('[data-echo-rule]');
  const sequence=()=>sequences[answers.length];
  function tone(index) {
    if(!audio||audio.state!=='running') return;
    const start=audio.currentTime, oscillator=audio.createOscillator(), gain=audio.createGain();
    oscillator.type='sine';
    oscillator.frequency.value=[392,494,587,698][index];
    gain.gain.setValueAtTime(.065,start);
    gain.gain.exponentialRampToValueAtTime(.001,start+.25);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start+.26);
  }
  function draw() {
    const active=sequence();
    hill.dataset.phase=phase;
    host.querySelector('[data-echo-progress]').textContent='已回应 '+progress(answers.length,sequences.length,'轮',preview);
    if(detail) detail.textContent=active?`本轮 ${active.length} 声`:'风铃全部回应';
    listen.disabled=phase==='listen'||!active;
    listen.textContent=phase==='listen'?'风铃播放中…':phase==='answer'?'重听本轮':'聆听回声';
    pads.forEach(button=>button.disabled=phase!=='answer');
  }
  listen.addEventListener('click',async()=>{
    const active=sequence();
    if(!active||phase==='listen') return;
    const run=++playback;
    phase='listen';
    input=[];
    draw();
    message.textContent='看风铃亮起的顺序。';
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(Audio) {
      try {
        audio??=new Audio();
        if(audio.state==='suspended') void audio.resume().catch(()=>{});
      } catch {}
    }
    await wait(340);
    const audible=audio?.state==='running';
    for(const index of active) {
      if(signal.aborted||run!==playback) return;
      pads[index].classList.add('is-lit');
      if(audible) tone(index);
      await wait(390);
      if(signal.aborted||run!==playback) return;
      pads[index].classList.remove('is-lit');
      await wait(150);
    }
    if(signal.aborted||run!==playback) return;
    phase='answer';
    message.textContent='轮到你，按刚才播放的顺序敲。';
    draw();
    if(document.activeElement===document.body) listen.focus();
  },{signal});
  function reply(index) {
    const active=sequence();
    if(!active||phase!=='answer') return;
    animateFeedback(pads[index],[{transform:'scale(.965)',filter:'brightness(1.8)'},{transform:'none',filter:'brightness(1)'}],215);
    tone(index);
    const expect=active[input.length];
    if(index!==expect) {
      phase='ready';
      message.textContent='有一声没对上，可以重听这一轮。';
      draw();
      listen.focus();
      return;
    }
    input.push(index);
    const feedback=preview?'已敲响 '+progress(input.length,active.length,'声',preview):'顺序正确，继续敲响风铃。';
    if(message.textContent!==feedback) message.textContent=feedback;
    if(input.length===active.length) {
      answers.push(input);
      save(answers);
      phase='ready';
      draw();
      message.textContent=sequence()?'这一轮接上了。':'所有风铃都已回应。';
      if(sequence()) listen.focus();
      else win(answers);
    }
  }
  pads.forEach((button,index)=>button.addEventListener('click',()=>reply(index),{signal}));
  document.addEventListener('keydown',event=>{
    if(phase==='answer'&&/^[1-4]$/.test(event.key)&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.repeat) {
      event.preventDefault();
      reply(Number(event.key)-1);
    }
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&phase==='listen') {
      playback++;
      phase='ready';
      pads.forEach(button=>button.classList.remove('is-lit'));
      message.textContent='已暂停播放，点「聆听回声」重新听本轮。';
      draw();
    }
  },{signal});
  signal.addEventListener('abort',()=>{if(audio) void audio.close().catch(()=>{});},{once:true});
  draw();
  if(!sequence()) queueMicrotask(()=>{if(!signal.aborted) win(answers);});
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
  const placed=pieces.map(()=>null);
  let selected=-1,turns=0,target=null,drag=null,suppressClick=-1;
  host.innerHTML=`<div class="arcade-board-head"><strong data-candy-progress></strong><span>拖入盒子，或选中后点按定位</span></div>
    <div class="arcade-grid candy-grid" style="--cells:${size}" aria-label="棉糖盒"></div>
    <div class="candy-tray" aria-label="棉糖块"></div>
    <div class="arcade-inline"><button type="button" class="secondary" data-candy-turn>旋转棉糖</button>
      <span data-candy-note role="status">选择一块棉糖开始装盒。</span></div>`;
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
    rotate.disabled=selected<0;
    return count===pieces.length;
  }
  function selectPiece(index) {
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
      note.textContent='这里放不下，换个空位或旋转一下。';
      draw();
      return;
    }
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
    const cell=document.elementFromPoint(event.clientX,event.clientY)?.closest('.candy-grid button');
    const index=positions.indexOf(cell);
    return index>=0?boardPoint(cell,index,event):null;
  }
  tokens.forEach((button,index)=>{
    button.addEventListener('click',event=>{
      if(event.detail&&suppressClick===index) {
        suppressClick=-1;
        return;
      }
      selectPiece(index);
    },{signal});
    button.addEventListener('pointerdown',event=>{
      if(suppressClick===index) suppressClick=-1;
      if(event.button!==0||!event.isPrimary||placed[index]) return;
      button.setPointerCapture(event.pointerId);
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,active:false};
    },{signal});
    button.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId) return;
      if(!drag.active) {
        if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7) return;
        drag.active=true;
        target=null;
        selectPiece(index);
        host.dataset.dragging='';
      }
      aim(dragPoint(event));
    },{signal});
    for(const name of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(name,event=>{
      if(drag?.id!==event.pointerId) return;
      const active=drag.active;
      drag=null;
      if(!active) return;
      delete host.dataset.dragging;
      suppressClick=index;
      const point=name==='pointerup'?dragPoint(event):null;
      if(point) place(point);
      else aim(null);
    },{signal});
  });
  signal.addEventListener('abort',()=>delete host.dataset.dragging,{once:true});
  function spin() {
    if(selected<0) return;
    turns=(turns+1)%4;
    draw();
  }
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
    if(target&&!drag?.active) aim(null);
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
    <div class="sort-rack" aria-label="回收桶"></div>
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
  function draw() {
    let count=0;
    rack.classList.toggle('is-selecting',selected>=0);
    bins.forEach((items,index)=>{
      const button=buttons[index], complete=items.length===capacity&&items.every(item=>item===items[0]);
      const target=canPour(bins,capacity,selected,index);
      if(complete) count++;
      button.classList.toggle('is-sorted',complete);
      button.classList.toggle('is-target',Boolean(target));
      button.setAttribute('aria-pressed',String(selected===index));
      button.setAttribute('aria-label',`${index+1} 号桶，${items.length?items.map(item=>recycling[item][1]).reverse().join('、'):'空桶'}${target?'，可以放入':''}`);
      button.innerHTML='<span class="sort-stack">'+Array.from({length:capacity},(_,slot)=>{
        const item=items[slot], token=recycling[item];
        return token?`<span title="${token[1]}" style="--item:${token[2]}">${token[0]}</span>`:'<span></span>';
      }).reverse().join('')+`</span><small>${complete?'✓':index+1}</small>`;
    });
    host.querySelector('[data-sort-progress]').textContent='已归类 '+progress(count,kindCount,'桶',preview);
    undo.disabled=!moves.length;
    return count===kindCount;
  }
  buttons.forEach((button,index)=>button.addEventListener('click',()=>{
    let moved=0;
    if(selected===index) selected=-1;
    else if(selected<0) {
      if(bins[index].length) {
        selected=index;
        note.textContent='点亮边框的桶可以放入。';
      }
    } else {
      if(moves.length>=250) {
        note.textContent='可以撤回几步，重新试一条分拣路线。';
        return;
      }
      const before=bins[index].length;
      if(!pour(bins,capacity,selected,index)) {
        note.textContent='请选择空桶，或顶部同类且有空位的桶。';
        if(bins[index].length) selected=index;
        draw();
        return;
      }
      moved=bins[index].length-before;
      moves.push([selected,index]);
      selected=-1;
      save(moves);
      note.textContent='可以继续分拣。';
    }
    const cleared=draw();
    if(moved) {
      const row=capacity-bins[index].length;
      Array.from(button.querySelector('.sort-stack').children).slice(row,row+moved).reverse().forEach((chip,i)=>{
        animateFeedback(chip,[{transform:'translateY(-9px) scale(.9)',opacity:.4},{transform:'none',opacity:1}],180,i*25);
      });
    }
    if(cleared) win(moves);
  },{signal}));
  undo.addEventListener('click',()=>{
    moves.pop();
    bins=layout.bins.map(items=>items.slice());
    for(const move of moves) pour(bins,capacity,...move);
    selected=-1;
    save(moves);
    note.textContent='已撤回一步。';
    draw();
  },{signal});
  arrowGrid(rack,4,signal);
  if(draw()) queueMicrotask(()=>{if(!signal.aborted) win(moves);});
}

import {skies} from './skies.js';

export const marketGameBoards={rails,kitchen,echo,candy,sort,skies};

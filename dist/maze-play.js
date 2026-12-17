import {request} from './api.js';
import {matchesPreviewDifficulty} from './game-library.js';

const directions={N:[0,-1,1],E:[1,0,2],S:[0,1,4],W:[-1,0,8]};
const keys={ArrowUp:'N',ArrowRight:'E',ArrowDown:'S',ArrowLeft:'W',w:'N',d:'E',s:'S',a:'W'};
const amount=new Intl.NumberFormat('zh-CN');
const zoneNames=['西北','东北','西南','东南'];
const zoneSpan=size=>size%2?size:size/2;
const zoneOf=(cell,size)=>Math.floor(Math.floor(cell/size)/zoneSpan(size))*2+Math.floor((cell%size)/zoneSpan(size));

function ink(canvas,size) {
  if(canvas.width!==size||canvas.height!==size) canvas.width=canvas.height=size;
  const context=canvas.getContext('2d');
  context.resetTransform();
  return context;
}

export function createMazeGame(preview=false) {
  const panel=document.querySelector('[data-maze-game]');
  const find=name=>panel.querySelector('[data-maze-'+name+']');
  const intro=find('intro'), introText=find('intro-text'), start=find('start'), play=find('play');
  const board=find('board'), feedback=find('feedback'), claim=find('claim'), next=find('new');
  const reward=find('reward'), steps=find('steps'), region=find('region'), usageLabel=find('usage');
  const zones=[...panel.querySelectorAll('[data-maze-zone]')];
  const arrows=[...panel.querySelectorAll('[data-maze-direction]')];
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const endpoint=preview?'admin/maze-preview':'games/maze';
  const hero=find('hero'), here=find('here'), portal=find('portal');
  if(preview) {
    find('reward-stat').hidden=true;
    start.textContent='开始试玩';
    claim.textContent='重试结算';
  }
  let settings, usage, round, position, route=[], moves='', visited, stepCount=0;
  let busy=false, checkingUsage=false, version=0, held='', timer, previewReplace='';
  let mask, mapKey='', paintedVisits, beaconTimer, gesture, blockedTimer;

  const storageKey=()=>`bazaar-maze:${preview?'preview:':''}${settings.workspace.id}`;
  const introMessage=()=>round?.skipped?'管理员已结束上一局。'
    :preview?'试玩采用独立的迷宫局。':`走到金色出口即可通关，奖励 ${amount.format(settings.reward)} 星砂。`;
  const canMove=()=>!panel.hidden&&!play.hidden&&!busy&&round&&!round.completed&&!round.skipped&&position!==round.exit_cell;
  const limitReached=()=>Boolean(usage?.limit&&usage.used>=usage.limit);
  const sameRound=challenge=>challenge?.id===round?.id&&challenge?.completed===round?.completed&&challenge?.skipped===round?.skipped;

  function syncRoundControls() {
    usageLabel.hidden=!preview&&!usage;
    if(preview) usageLabel.textContent='管理员试玩 · 独立测试记录';
    else if(usage) {
      const capHint=limitReached()?(round&&!round.completed&&!round.skipped?' · 本局可继续':' · 今日次数已用完'):'';
      const current=usage.limit
        ?`今日开局 ${amount.format(usage.used)} / ${amount.format(usage.limit)}${capHint}`
        :`今日开局 ${amount.format(usage.used)} 次 · 不限次数`;
      const previous=round?.started_day&&!round.skipped&&round.started_day!==usage.day?` · 本局计入 ${round.started_day}`:'';
      usageLabel.textContent=current+previous;
    }
    start.disabled=next.disabled=busy||limitReached();
    next.hidden=!round||round.skipped||(!preview&&!round.completed);
    if(!preview) start.textContent=round?.skipped?'开始新局':'开始迷宫';
    if(preview) next.textContent='新测试局';
  }

  function stop() {
    clearTimeout(timer);
    if(held) panel.querySelector(`[data-maze-direction=${held}]`).removeAttribute('data-held');
    held='';
  }

  function addVisitedCell(context,cell,left,top) {
    if(cell===round.exit_cell||paintedVisits.has(cell)) return;
    const x=cell%round.size-left,y=Math.floor(cell/round.size)-top;
    context.fillStyle='#ff81bd24';
    context.fillRect(x+.13,y+.13,.74,.74);
    context.beginPath();
    context.arc(x+.5,y+.5,.12,0,Math.PI*2);
    context.fillStyle='#ffabcfac';
    context.fill();
    paintedVisits.add(cell);
  }

  function advance(direction) {
    const [dx,dy,flag]=directions[direction];
    if(!(mask[position]&flag)) return false;
    position+=dx+dy*round.size;
    if(position===route.at(-2)) {
      route.pop();
      moves=moves.slice(0,-1);
    } else {
      route.push(position);
      moves+=direction;
    }
    visited.add(position);
    stepCount++;
    return true;
  }

  function saveProgress() {
    try {
      sessionStorage.setItem(storageKey(),JSON.stringify({id:round.id,moves,steps:stepCount,visited:[...visited]}));
    } catch {}
  }

  function restoreProgress() {
    try {
      const saved=JSON.parse(sessionStorage.getItem(storageKey()));
      if(saved?.id!==round.id||typeof saved.moves!=='string') return;
      for(const direction of saved.moves.slice(0,round.size**2-1)) {
        if(!directions[direction]||position===round.exit_cell||!advance(direction)) break;
      }
      if(Number.isSafeInteger(saved.steps)) stepCount=Math.max(stepCount,saved.steps);
      if(Array.isArray(saved.visited)) {
        for(const cell of saved.visited) if(Number.isInteger(cell)&&cell>=0&&cell<round.size**2) visited.add(cell);
      }
    } catch {}
  }

  function drawZone(context,size,side,left,top,zone) {
    const floor=context.createRadialGradient(side*.42,side*.32,0,side*.5,side*.5,side*.8);
    floor.addColorStop(0,['#202350','#21234f','#24204a','#232555'][zone]);
    floor.addColorStop(1,'#0b1028');
    context.fillStyle=floor;
    context.fillRect(0,0,side,side);
    paintedVisits=new Set();
    const walls=new Path2D(), gates=new Path2D();
    for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
      const cell=(top+y)*size+left+x, open=mask[cell];
      if(visited.has(cell)) addVisitedCell(context,cell,left,top);
      if(!(open&1)) {walls.moveTo(x,y);walls.lineTo(x+1,y);}
      if(!(open&8)) {walls.moveTo(x,y);walls.lineTo(x,y+1);}
      if(x===side-1&&!(open&2)) {walls.moveTo(x+1,y);walls.lineTo(x+1,y+1);}
      if(y===side-1&&!(open&4)) {walls.moveTo(x,y+1);walls.lineTo(x+1,y+1);}
      if(y===0&&open&1) gates.rect(x+.1,0,.8,.2);
      if(x===side-1&&open&2) gates.rect(x+.8,y+.1,.2,.8);
      if(y===side-1&&open&4) gates.rect(x+.1,y+.8,.8,.2);
      if(x===0&&open&8) gates.rect(0,y+.1,.2,.8);
    }
    const width=Math.max(.085,1.25*side/board.width);
    context.lineCap='round';
    context.lineWidth=width*1.9;
    context.strokeStyle='#090e2d';
    context.stroke(walls);
    const light=context.createLinearGradient(0,0,side,side);
    light.addColorStop(0,'#c2b2ff');
    light.addColorStop(.55,['#87a2e0','#8ac5db','#bc96df','#94aae9'][zone]);
    light.addColorStop(1,'#b2a2ea');
    context.strokeStyle=light;
    context.lineWidth=width;
    context.stroke(walls);
    context.save();
    context.fillStyle=context.shadowColor='#60ffeb';
    context.shadowBlur=6;
    context.fill(gates);
    context.restore();
    portal.hidden=zoneOf(round.exit_cell,size)!==zone;
    if(!portal.hidden) {
      portal.style.left=(round.exit_cell%size-left+.5)*100/side+'%';
      portal.style.top=(Math.floor(round.exit_cell/size)-top+.5)*100/side+'%';
    }
  }

  function dismissBeacon() {
    clearTimeout(beaconTimer);
    here.hidden=true;
    hero.classList.remove('locating');
  }

  function locate(manual=false) {
    if(!round||panel.hidden||play.hidden) return;
    dismissBeacon();
    if(manual) {
      paint();
      hero.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    here.textContent=position===round.exit_cell?'已到达出口':'你在这里';
    here.hidden=false;
    // Restart the pulse even when the player clicks twice without moving.
    void hero.offsetWidth;
    hero.classList.add('locating');
    beaconTimer=setTimeout(dismissBeacon,manual?2200:1600);
  }

  function paint(glide=false) {
    if(panel.hidden||play.hidden||!round) return;
    const size=round.size,side=zoneSpan(size),zone=zoneOf(position,size);
    const left=(zone%2)*side,top=Math.floor(zone/2)*side;
    const col=position%size-left,row=Math.floor(position/size)-top;
    const x=(col+.5)*100/side+'%',y=(row+.5)*100/side+'%';
    const changed=board.dataset.region!==String(zone);
    // Keep the player in an unclipped layer. Its position never depends on a canvas frame.
    hero.classList.toggle('moving',glide&&!changed&&!motion.matches);
    hero.style.left=x;
    hero.style.top=y;
    hero.setAttribute('aria-label',`我的位置，第 ${row+1} 行，第 ${col+1} 列`);
    for(const arrow of arrows) {
      const flag=directions[arrow.dataset.mazeDirection][2];
      arrow.toggleAttribute('data-open',position!==round.exit_cell&&Boolean(mask[position]&flag));
    }
    here.style.left=`clamp(42px, ${x}, 100% - 42px)`;
    here.style.top=y;
    here.classList.toggle('below',row<side/2);
    if(changed) {
      board.dataset.region=String(zone);
      region.textContent=side===size?'单区迷宫':`所在区域 · ${zoneNames[zone]}`;
      zones.forEach((node,index)=>node.setAttribute('aria-current',String(side!==size&&index===zone)));
      panel.classList.toggle('single-zone',side===size);
    }
    steps.textContent=amount.format(stepCount);
    const width=board.getBoundingClientRect().width;
    if(!width) return;
    const backing=Math.round(width*Math.min(3,Math.max(2,devicePixelRatio||1)));
    const tile=backing/side, key=`${round.id}:${zone}:${backing}`;
    const context=ink(board,backing);
    context.setTransform(tile,0,0,tile,0,0);
    if(mapKey!==key) {
      board.parentElement.style.setProperty('--cell',width/side+'px');
      drawZone(context,size,side,left,top,zone);
      mapKey=key;
    } else addVisitedCell(context,position,left,top);
  }

  function completed(payout,celebrate=false) {
    round.completed=1;
    panel.classList.add('is-won');
    panel.classList.toggle('celebrating',celebrate);
    feedback.textContent=preview?'试玩完成。':payout?`已通关，获得 ${amount.format(payout)} 星砂。`:'已通关。';
    claim.hidden=true;
    syncRoundControls();
  }

  function setRound(challenge) {
    dismissBeacon();
    mapKey='';
    panel.classList.remove('celebrating');
    panel.classList.toggle('is-won',Boolean(challenge?.completed));
    round=challenge;
    const showBoard=Boolean(round&&!round.skipped);
    intro.hidden=showBoard;
    play.hidden=!showBoard;
    if(!showBoard) {
      introText.textContent=introMessage();
      start.hidden=false;
      return;
    }
    position=round.start_cell;
    mask=Uint8Array.from(round.passages,bit=>parseInt(bit,16));
    route=[position];
    moves='';
    visited=new Set(route);
    stepCount=0;
    feedback.textContent='';
    claim.hidden=true;
    delete board.dataset.region;
    reward.textContent=`${amount.format(round.reward)} 星砂`;
    restoreProgress();
    if(round.completed) {
      position=round.exit_cell;
      visited.add(position);
      completed(round.reward);
    }
    else if(position===round.exit_cell) claim.hidden=false;
    paint();
    if(!round.completed) locate();
  }

  async function loadRound(body,notice='') {
    if(busy) return;
    stop();
    busy=true;
    const run=++version;
    syncRoundControls();
    const message=play.hidden?introText:feedback;
    message.textContent='正在读取迷宫…';
    try {
      const payload=preview&&body?{...body,difficulty:settings.difficulty}:body;
      const {challenge,usage:currentUsage}=await request(endpoint,'',payload);
      if(run===version) {
        usage=currentUsage;
        previewReplace=preview&&challenge&&!matchesPreviewDifficulty(challenge,settings.difficulty)?challenge.id:'';
        setRound(previewReplace?null:challenge);
        if(notice&&!previewReplace&&!challenge?.skipped) (play.hidden?introText:feedback).textContent=notice;
      }
    } catch(error) {
      if(run!==version) return;
      if(error.status===401) {
        usage=null;
        round=null;
        play.hidden=true;
        intro.hidden=false;
        start.hidden=true;
        introText.textContent=preview?'请返回后台，重新登录后试玩。':'请返回集市，登录主角后开始迷宫。';
      } else {
        if(error.code==='errMazeLimit') usage=error.values;
        message.textContent=error.message;
        if(play.hidden) start.hidden=false;
      }
    } finally {
      if(run===version) {busy=false;syncRoundControls();}
    }
  }

  async function refreshRound() {
    if(checkingUsage) return;
    const run=version;
    checkingUsage=true;
    try {
      const {challenge,usage:today}=await request(endpoint);
      if(run===version&&!panel.hidden) {
        usage=today;
        if(!sameRound(challenge)) {
          stop();
          setRound(challenge);
        }
        syncRoundControls();
      }
    } catch {
      // The next status poll can retry without interrupting the current round.
    } finally {checkingUsage=false;}
  }

  async function claimReward() {
    if(busy||!round||round.completed||position!==round.exit_cell) return;
    busy=true;
    const run=++version;
    let reconcile=false;
    claim.hidden=true;
    next.disabled=true;
    feedback.textContent='已抵达出口，正在结算…';
    try {
      const {reward:paid}=await request(endpoint+'/finish','',{id:round.id,moves});
      if(run===version) completed(paid,true);
    } catch(error) {
      if(run===version) {
        reconcile=error.code==='errMazeReplaced'||error.code==='errMazeSkipped'||error.status===401;
        claim.hidden=reconcile;
        feedback.textContent=error.message;
      }
    } finally {
      if(run===version) {
        busy=false;
        syncRoundControls();
        if(reconcile) void loadRound(undefined,'本局记录已变更，已同步最新迷宫。');
      }
    }
  }

  function move(direction) {
    if(!canMove()) return false;
    const before=zoneOf(position,round.size);
    if(!advance(direction)) {
      const button=panel.querySelector(`[data-maze-direction=${direction}]`);
      panel.querySelector('[data-blocked]')?.removeAttribute('data-blocked');
      button.dataset.blocked='';
      clearTimeout(blockedTimer);
      blockedTimer=setTimeout(()=>delete button.dataset.blocked,145);
      return false;
    }
    delete panel.querySelector(`[data-maze-direction=${direction}]`).dataset.blocked;
    saveProgress();
    const crossed=zoneOf(position,round.size)!==before;
    dismissBeacon();
    paint(!crossed);
    if(crossed) {
      stop();
      locate();
      if(!motion.matches) board.animate([{opacity:.62,filter:'brightness(1.45)'},{opacity:1,filter:'brightness(1)'}],{duration:185});
    }
    if(position===round.exit_cell) {
      stop();
      void claimReward();
    }
    return true;
  }

  function hold(direction) {
    if(!canMove()||held===direction) return;
    stop();
    held=direction;
    panel.querySelector(`[data-maze-direction=${direction}]`).setAttribute('data-held','');
    const repeat=()=>{
      if(held===direction&&move(direction)&&held===direction) timer=setTimeout(repeat,82);
    };
    if(move(direction)&&held===direction) timer=setTimeout(repeat,175);
  }

  arrows.forEach(button=>{
    const direction=button.dataset.mazeDirection;
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0) return;
      button.setPointerCapture(event.pointerId);
      hold(direction);
    });
    for(const release of ['pointerup','pointercancel','lostpointercapture']) {
      button.addEventListener(release,()=>{if(held===direction) stop();});
    }
    button.addEventListener('click',event=>{if(event.detail===0) move(direction);});
  });
  board.addEventListener('pointerdown',event=>{
    if(!canMove()||event.pointerType==='mouse'||!event.isPrimary) return;
    board.setPointerCapture(event.pointerId);
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  board.addEventListener('pointermove',event=>{
    if(gesture?.id!==event.pointerId||!canMove()) return;
    const x=event.clientX-gesture.x,y=event.clientY-gesture.y;
    if(Math.max(Math.abs(x),Math.abs(y))<15) return;
    const direction=Math.abs(x)>Math.abs(y)?x>0?'E':'W':y>0?'S':'N';
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY};
    move(direction);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture']) board.addEventListener(name,event=>{
    if(gesture?.id===event.pointerId) gesture=null;
  });
  window.addEventListener('keydown',event=>{
    const direction=keys[event.key]||keys[event.key.toLowerCase()];
    if(direction&&canMove()&&!event.altKey&&!event.ctrlKey&&!event.metaKey) {
      event.preventDefault();
      if(!event.repeat) hold(direction);
    }
  });
  window.addEventListener('keyup',event=>{
    if(held&&(keys[event.key]||keys[event.key.toLowerCase()])===held) stop();
  });
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop();});
  find('locate').addEventListener('click',()=>locate(true));
  const resize=new ResizeObserver(()=>paint());
  resize.observe(board);
  start.addEventListener('click',()=>{
    const replace=round?.skipped?round.id:previewReplace;
    void loadRound(replace?{replace}:{});
  });
  next.addEventListener('click',()=>{
    if(round&&(preview||round.completed)&&!limitReached()) void loadRound({replace:round.id});
  });
  claim.addEventListener('click',()=>void claimReward());

  return {
    show(config) {
      settings=config;
      if(panel.hidden) {
        panel.hidden=false;
        intro.hidden=false;
        play.hidden=true;
        start.hidden=true;
        void loadRound();
      } else if(usage&&!busy&&(usage.day!==config.day||('maze_round' in config&&!sameRound(config.maze_round)))) {
        void refreshRound();
      } else if(usage&&usage.limit!==config.daily_limit) {
        usage.limit=config.daily_limit;
        syncRoundControls();
      } else if(!round&&!busy&&!start.hidden) {
        introText.textContent=introMessage();
      }
    },
    hide() {
      if(panel.hidden) return;
      panel.hidden=true;
      stop();
      dismissBeacon();
      gesture=null;
      version++;
      busy=false;
      round=null;
      usage=null;
      previewReplace='';
    },
    isVisible() {return !panel.hidden;}
  };
}

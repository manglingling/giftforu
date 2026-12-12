import {createScene, donationButton, tilesFor} from './scene.js';
import {fallbackIcon} from './prize-icon.js';
import {collectionIcon,collectionEmpty,poolOverview,poolTile,recordTabs,recordsNavigation,recordWallet,prizeRequestCard} from './collection-panels.js';
import {escapeHtml as safe, fillCopy, giftImage, loadCopy, PRIZE_GRADES, request, workspaceAlias, workspaceUrl} from './api.js';

const PRICE = 160;
const nf = new Intl.NumberFormat('zh-CN');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const panel = $('panel');
const content = $('panel-content');
const closePanel = panel.querySelector('.dialog-close');
const indicator = $('die-preview');
const status = $('turn-status');
const spinButtons = [$('roll-one'), $('roll-ten')];
const cameraModes = [
  {id:'overview', icon:'#i-wide'},
  {id:'closeup', icon:'#i-closeup'},
  {id:'detail', icon:'#i-detail'}
];
const marketIcons={
  astral:{brand:'star',gem:'✦',pool:'gift',records:'log',roll:'die'},
  kitchen:{brand:'chef',gem:'✧',pool:'cloche',records:'menu-card',roll:'timer'},
  grove:{brand:'leaf',gem:'❋',pool:'leaf-gift',records:'satchel',roll:'grove-die'},
  candy:{brand:'lollipop',gem:'✦',pool:'candy-box',records:'candy-bag',roll:'candy-die'},
  scrap:{brand:'scrap-heart',gem:'✦',pool:'scrap-crate',records:'scrap-clipboard',roll:'scrap-die'}
};
const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const timings = {dice:750,step:82,land:900,reel:2080,grid:1140};
const [markets, groups, initialCatalog]=await Promise.all([
  fetch('./markets.json').then(response=>response.json()),
  loadCopy(),
  request('site').catch(error=>error.code==='errWorkspace'?error:null)
]);
const defaults=Object.fromEntries(Object.values(groups).flatMap(([,fields])=>
  Object.entries(fields).map(([key,[,value]])=>[key,value])));
const defaultPity=Object.fromEntries(Object.entries(markets).map(([id,m])=>[id,{...m.pity,price:PRICE}]));
const tracks=Object.fromEntries(Object.entries(markets).map(([id,config])=>[id,tilesFor(config)]));
let state={wallet:null,progress:{},items:[],gifts:[],pity:defaultPity,copy:{},...initialCatalog};
const emptyProgress={position:0,pity:0,total:0};
const returnMarket=new URLSearchParams(location.search).get('market');
let market=Object.hasOwn(markets,returnMarket)?returnMarket:'astral';
let track=tracks[market];
let playerSession=null, choosing=true;
localStorage.removeItem('astral-market');
localStorage.removeItem('astral-player');
if(location.hash) history.replaceState(null,'',location.pathname+location.search);
const soundPreference='astral-sound'+(initialCatalog?.workspace?.id?'::'+initialCatalog.workspace.id:'');
let audioEnabled=(localStorage.getItem(soundPreference)??(!workspaceAlias&&localStorage.getItem('astral-sound')))==='on';
let board, busy=false, audio, shownProgress, recordBusy=false, cameraIndex=0;
let sharedBoard=state.board, visibleTile=0, visibleRevision=0, following, profileRevision=-1;

const copy=(key,fields,scope=market)=>fillCopy(state.copy?.[scope]?.[key]??state.copy?.global?.[key]??defaults[key],fields);
const esc=(key,fields)=>safe(copy(key,fields));
const gradeName=grade=>copy('grade'+grade);
const marketName=id=>copy(id+'Name',{},'global');
const marketMark=id=>copy(id+'Mark',{},'global');
const walletBalance=key=>copy(key,{stars:nf.format(state.wallet.stars),gold:nf.format(state.wallet.gold)});
const errorText=error=>defaults[error.code]
  ? copy(error.code,{...error.values,...(error.values?.grade&&{grade:gradeName(error.values.grade)})})
  : error.message;
const symbol=gift=>{
  const url=giftImage(gift.image);
  return url?'<img class="gift-image" src="'+url+'" alt="" decoding="async">':fallbackIcon(gift.icon);
};
function refreshLabels() {
  $('market-title').textContent=marketName(market);
  $('market-mark').textContent=marketMark(market);
  document.title=copy('pageTitle',{market:marketName(market),mark:marketMark(market)});
  document.querySelector('meta[name=description]').content=copy('siteDescription');
  const labels={
    '#world':'boardLabel','#wallet':'walletLabel','.market-switch':'marketSwitch','.journey':'journey',
    '#pity-progress':'pityProgress','.quick-actions':'tools','.roll-actions':'rollGroup','.dialog-close':'close',
    '[data-open=settings], [data-open=rules]':'settingsTitle','#sound':'sound'
  };
  Object.entries(labels).forEach(([selector,key])=>{
    const node=document.querySelector(selector);
    node.setAttribute('aria-label',copy(key));
    if(node.matches('[data-open=settings],[data-open=rules],#sound')) node.title=copy(key);
  });
  const titles={
    '#journey-title':'journey','.drag-hint':'drag','.wheel-hint':'wheel','.touch-hint':'touch',
    '[data-open=pool] span':'poolButton','[data-open=history] span':'historyButton','#games-link span':'gamesButton'
  };
  Object.entries(titles).forEach(([selector,key])=>{
    const node=document.querySelector(selector);
    if(node) node.textContent=copy(key);
  });
  document.querySelectorAll('[data-market] span').forEach(node=>{node.textContent=marketName(node.parentElement.dataset.market);});
  $('loading').textContent=copy($('loading').classList.contains('fallback-note')?'flatBoard':'loading');
  syncCamera();
}

function syncGamesLink() {
  const link=$('games-link');
  if(!link) return;
  const enabled=sharedBoard?.games_enabled===true;
  if(enabled) {
    const games=new URL(workspaceUrl(workspaceAlias),location.origin);
    games.pathname='/games.html';
    games.searchParams.set('market',market);
    link.href=games.pathname+games.search;
  }
  link.hidden=!enabled;
}

function rememberBoard(snapshot) {
  if(!snapshot||snapshot.serial<sharedBoard?.serial) return;
  const changed=snapshot.games_enabled!==sharedBoard?.games_enabled;
  sharedBoard=snapshot;
  if(changed) syncGamesLink();
}

function receiveState(result) {
  if(result.board&&sharedBoard&&result.board.revision<sharedBoard.revision) return;
  rememberBoard(result.board);
  state=result;
  if(result.wallet&&result.board) profileRevision=result.board.revision;
  refreshLabels();
  update();
}

function positionForMarket() {
  return sharedBoard?.markets[market]?.position??state.progress[market]?.position??0;
}

async function followBoard() {
  if(!board||busy||!sharedBoard) return;
  const scene=board, target=positionForMarket(), revision=sharedBoard.revision;
  if(visibleTile===target&&visibleRevision===revision) return;
  const hops=(target-visibleTile+track.length)%track.length;
  if(visibleRevision!==revision||hops>8||document.hidden) {
    await scene.moveTo(target,0);
    if(board===scene) visibleTile=target;
  } else {
    for(let step=0;step<hops&&board===scene&&!busy;step++) {
      const next=(visibleTile+1)%track.length;
      await scene.moveTo(next,motion.matches?0:Math.min(timings.step,420/hops));
      if(board===scene) visibleTile=next;
    }
  }
  if(board===scene) visibleRevision=revision;
}

async function syncBoard() {
  const snapshot=await request('board');
  const reset=sharedBoard&&snapshot.revision>sharedBoard.revision;
  rememberBoard(snapshot);
  if(reset&&panel.open&&panel.dataset.stage==='pool') openPanel('pool');
  if(!following&&!busy) {
    following=followBoard();
    try {await following;}
    finally {following=null;}
  }
  if(playerSession&&sharedBoard.revision>profileRevision) {
    const current=playerSession;
    const snapshot=await request('state');
    if(playerSession!==current) return;
    receiveState(snapshot);
    if(panel.open&&panel.dataset.stage==='records'&&!recordBusy) renderRecords();
    if(panel.open&&panel.dataset.stage==='records-form'&&!recordBusy) showRecords('held');
  }
}

async function pollBoard() {
  try {await syncBoard();}
  catch(error) {
    if(error.code==='errWorkspace') {
      if(busy||recordBusy) {setTimeout(pollBoard,380);return;}
      closeWorkspace(error.message);
      return;
    }
  }
  setTimeout(pollBoard,document.hidden?2000:380);
}

function playerWalk(run) {
  let pending=Promise.resolve(), failure;
  return {
    async hop(step,position) {
      if(failure) throw failure;
      await board.moveTo(position,timings.step);
      visibleTile=position;
      const previous=pending;
      // Publish in sequence while the next hop starts, with at most one step waiting.
      pending=previous.then(async()=>{
        if(failure) return;
        try {
          const snapshot=await request('board/step','',{market,run,step},true);
          rememberBoard(snapshot);
          visibleRevision=snapshot.revision;
        } catch(error) {failure=error;}
      });
      await previous;
      if(failure) throw failure;
    },
    async settled() {
      await pending;
      if(failure) throw failure;
    }
  };
}

async function resumeMotion() {
  const current=state.motions?.[market];
  if(!current||!playerSession||busy) return;
  busy=true;
  update();
  try {
    await following;
    const walk=playerWalk(current.run);
    for(let step=current.step+1;step<=current.route.length;step++) {
      await walk.hop(step,current.route[step-1]);
    }
    await walk.settled();
    receiveState(await request('state'));
  } catch {
    try { receiveState(await request('state')); } catch {}
  } finally {busy=false;update();}
}

function sound(freq, time = .12, span = .06) {
  if (!audioEnabled) return;
  try {
    audio ??= new AudioContext();
    const tone=audio.createOscillator();
    const level=audio.createGain();
    tone.type='triangle';
    tone.frequency.value=freq;
    const t=audio.currentTime;
    level.gain.setValueAtTime(.001,t);
    level.gain.linearRampToValueAtTime(span,t+.014);
    level.gain.exponentialRampToValueAtTime(.001,t+time);
    tone.connect(level).connect(audio.destination);
    tone.start(t);
    tone.stop(t+time+.01);
  } catch {}
}

function update() {
  const progress=shownProgress||state.progress[market]||emptyProgress;
  const {grade,limit,price=PRICE}=state.pity[market];
  $('balance').textContent=state.wallet?nf.format(state.wallet.stars):copy('blankBalance');
  $('coins').textContent=state.wallet?nf.format(state.wallet.gold):copy('blankBalance');
  $('wallet').title=state.wallet?walletBalance('walletBalance'):copy('loginTitle');
  $('total').textContent=copy('total',{count:nf.format(progress.total)});
  const badge=copy('pityBadge',{grade:'{grade}'});
  $('pity-badge').innerHTML=safe(badge).replaceAll('{grade}','<b>'+safe(gradeName(grade))+'</b>');
  $('pity-count').textContent=copy('pityCount',{count:Math.min(progress.pity,limit),limit});
  $('pity-progress').max=limit;
  $('pity-progress').value=progress.pity;
  $('sound').setAttribute('aria-pressed', String(audioEnabled));
  $('sound').querySelector('use').setAttribute('href', audioEnabled?'#i-sound':'#i-muted');
  spinButtons.forEach((button,index)=>{
    const count=index?10:1;
    button.disabled=busy || !board;
    button.querySelector('.roll-title').innerHTML=esc(index?'rollTen':'rollOne').replaceAll('{count}','<b>'+count+'</b>');
    button.querySelector('.roll-price').textContent=copy('rollCost',{cost:nf.format(price*count)});
  });
  document.querySelectorAll('[data-market]').forEach(button=>{button.disabled=busy;});
  $('wallet').disabled=busy;
  closePanel.disabled=busy||choosing;
}

function display(title, html, stage='sheet') {
  const heading=$('panel-title');
  heading.textContent=title;
  panel.dataset.stage=stage;
  content.innerHTML=html;
  if (!panel.open) panel.showModal();
  const confirm=content.querySelector('[data-confirm]');
  if(confirm) confirm.focus();
  else if(busy) heading.focus();
}

function rewardCards(items) {
  return `<div class="rewards">${items.map(gift=>`<div class="reward" data-grade="${safe(gift.grade)}"><span class="reward-symbol" aria-hidden="true">${symbol(gift)}</span><span class="reward-grade">${esc('gradeLabel',{grade:gradeName(gift.grade)})}</span><strong class="reward-name">${safe(gift.name)}</strong>${gift.description?`<small class="gift-description">${safe(gift.description)}</small>`:''}</div>`).join('')}</div>`;
}

let poolGrade='',poolQuery='';
const collectionSearch=(query,...values)=>{
  const terms=values.join(' ').normalize('NFKC').toLowerCase();
  return query.trim().normalize('NFKC').toLowerCase().split(/\s+/).every(word=>terms.includes(word));
};
const marketPrizes=()=>state.gifts.filter(gift=>gift.market===market&&gift.drawable&&gift.stock>0);
function poolResults() {
  const gifts=marketPrizes().filter(gift=>(!poolGrade||gift.grade===poolGrade)&&collectionSearch(poolQuery,gift.name,gift.description));
  const slot=content.querySelector('[data-pool-results]');
  if(!slot) return;
  content.querySelector('[data-pool-count]').textContent=copy('collectionCount',{count:nf.format(gifts.length)});
  slot.innerHTML=gifts.length?'<div class="collection-grid">'+gifts.map(gift=>poolTile(gift,esc,gradeName,symbol)).join('')+'</div>':
    collectionEmpty('pool',esc(poolGrade||poolQuery?'poolNoMatches':'poolEmpty'));
}

function renderPool() {
  const gifts=marketPrizes();
  const {grade,limit}=state.pity[market];
  const count=Math.min(state.progress[market]?.pity||0,limit);
  const overview=poolOverview({name:marketName(market),grade,limit,count,copy:esc,gradeName});
  const tabs=['',...[...PRIZE_GRADES].reverse()].map(value=>{
    const total=value?gifts.filter(gift=>gift.grade===value).length:gifts.length;
    const label=value?esc('gradeLabel',{grade:gradeName(value)}):esc('allGrades');
    return `<button type="button" data-pool-grade="${value}" ${value?`data-grade="${value}"`:''} aria-pressed="${value===poolGrade}"><span>${label}</span><small>${nf.format(total)}</small></button>`;
  }).join('');
  const requests=playerSession?`<div class="pool-request-action"><button type="button" class="secondary" data-prize-requests>${collectionIcon('pool')}${esc('prizeRequestsOpen')}</button></div>`:'';
  display(copy('poolTitle'),`${overview}${requests}<div class="collection-filterbar">
    <div class="pool-filters" role="group" aria-label="${esc('poolFilter')}">${tabs}</div>
    <label class="collection-search">${collectionIcon('search')}<input type="search" data-pool-search value="${safe(poolQuery)}" placeholder="${esc('collectionSearch')}" aria-label="${esc('collectionSearch')}" maxlength="80"></label>
  </div><div class="collection-count" data-pool-count role="status"></div><div data-pool-results></div>`,'pool');
  poolResults();
}

let prizeRequestLoad=0;
function openPrizeRequests() {
  if(!playerSession) return showLogin();
  display(copy('prizeRequestsOpen'),`<div class="prize-request-intro">
    <p>${esc('prizeRequestsIntro',{market:marketName(market)})}</p></div>
    <form class="gift-form prize-request-form" data-form="prize-request" method="post">
      <label>${esc('prizeRequestName')}<input name="name" maxlength="80" required></label>
      <label>${esc('prizeRequestDescription')}<textarea name="description" maxlength="500" rows="3"></textarea></label>
      <div class="form-actions"><button type="button" class="secondary" data-prize-back>${esc('prizeRequestBack')}</button><button class="confirm" type="submit">${esc('prizeRequestSubmit')}</button></div>
      <div class="form-note" role="status"></div>
    </form>
    <section class="prize-request-history" aria-labelledby="prize-request-history-title">
      <div class="prize-request-heading"><h3 id="prize-request-history-title">${esc('prizeRequestHistory')}</h3>
      <button type="button" class="secondary" data-prize-refresh>${esc('prizeRequestRefresh')}</button></div>
      <div class="prize-request-list" data-prize-request-list></div>
    </section>`,'prize-requests');
  panel.scrollTop=0;
  $('panel-title').focus({preventScroll:true});
  void refreshPrizeRequests();
}

async function refreshPrizeRequests() {
  const current=playerSession, load=++prizeRequestLoad;
  const list=content.querySelector('[data-prize-request-list]');
  const button=content.querySelector('[data-prize-refresh]');
  const stillOpen=()=>load===prizeRequestLoad&&panel.open&&list.isConnected&&playerSession===current;
  button.disabled=true;
  list.setAttribute('aria-busy','true');
  list.innerHTML=`<p role="status">${esc('prizeRequestLoading')}</p>`;
  try {
    const {requests}=await request('prize-requests');
    if(!stillOpen()) return;
    const statuses={pending:'prizeRequestPending',approved:'prizeRequestApproved',rejected:'prizeRequestRejected'};
    list.innerHTML=requests.length?requests.map(item=>prizeRequestCard(item,{
      market:marketName(item.market),status:copy(statuses[item.status]),replyLabel:copy('prizeRequestReply')
    })).join(''):`<p role="status">${esc('prizeRequestEmpty')}</p>`;
  } catch(error) {
    if(!stillOpen()) return;
    if(error.status===401) showLogin(errorText(error));
    else list.innerHTML=`<p role="status">${safe(errorText(error))}</p>`;
  } finally {
    if(stillOpen()) {button.disabled=false;list.removeAttribute('aria-busy');}
  }
}

async function submitPrizeRequest(form,values,button) {
  recordBusy=true;
  button.disabled=true;
  const note=form.querySelector('.form-note');
  note.textContent='';
  try {
    await request('prize-requests','',{...values,market,revision:sharedBoard?.revision},true);
    form.reset();
    note.textContent=copy('prizeRequestSubmitted');
    await refreshPrizeRequests();
  } catch(error) {
    if(error.status===401) showLogin(errorText(error));
    else note.textContent=errorText(error);
  } finally {recordBusy=false;button.disabled=false;}
}

const confirmButton=()=>`<button type="button" class="confirm" data-confirm>${esc('accept')}</button>`;
function openPanel(name) {
  if(busy) return;
  if(name==='settings'||name==='rules') {
    const {grade,limit,price=PRICE}=state.pity[market];
    const account=playerSession?`<button type="button" class="secondary" data-logout>${esc('logout')}</button>`:'';
    display(copy('settingsTitle'), `<section class="settings-rules"><h3>${esc('rulesTitle')}</h3>
      <p>${esc('rulesDraw',{cost:nf.format(price),limit,grade:gradeName(grade)})}</p><p>${esc('rulesBatch')}</p><p>${esc('rulesCamera')}</p></section>
      ${account?`<footer class="settings-account">${account}<p class="form-note" role="status"></p></footer>`:''}`,'settings');
  } else if (name==='pool') {
    const selectedMarket=market;
    const viewingPool=()=>panel.open&&panel.dataset.stage==='pool'&&market===selectedMarket;
    if(!viewingPool()) {poolGrade='';poolQuery='';}
    display(copy('poolTitle'),`<p role="status">${esc('poolLoading')}</p>`,'pool');
    request('site').then(catalog=>{
      if(!viewingPool()) return;
      rememberBoard(catalog.board);
      state={...state,...catalog};
      refreshLabels();update();
      renderPool();
    }).catch(error=>{
      if(viewingPool()) display(copy('poolTitle'),`<p role="status">${safe(errorText(error))}</p>`,'pool');
    });
  } else if (name==='history') {
    if(!state.wallet) return showLogin();
    recordQuery='';recordMarket='';
    showRecords('held');
    const current=playerSession;
    request('state').then(result=>{
      if(playerSession!==current) return;
      receiveState(result);
      if(panel.open&&panel.dataset.stage==='records'&&!recordBusy) renderRecords();
    }).catch(error=>{
      if(error.status===401&&playerSession===current&&panel.open&&panel.dataset.stage==='records'&&!recordBusy) showLogin(errorText(error));
    });
  }
}

function chooseIdentity() {
  choosing=true;
  display(copy('chooseIdentity'),`<div class="identity-choices"><button type="button" data-identity="guest"><svg aria-hidden="true"><use href="#i-orbit"></use></svg><strong>${esc('guest')}</strong><small>${esc('guestHint')}</small></button><button type="button" data-identity="hero"><svg aria-hidden="true"><use href="#i-star"></use></svg><strong>${esc('hero')}</strong><small>${esc('heroHint')}</small></button></div>`,'identity');
  update();
  content.querySelector('[data-identity=guest]').focus();
}

function clearPlayerSession() {
  playerSession=null;
  profileRevision=-1;
  state={...state,wallet:null,items:[],progress:{},motions:{}};
}

function showLogin(message='') {
  if(message) clearPlayerSession();
  display(copy('loginTitle'),`<form class="gift-form" data-form="login" method="post"><label>${esc('username')}<input name="username" required autocomplete="username" spellcheck="false"></label><label>${esc('password')}<input type="password" name="password" autocomplete="current-password" required></label><div class="form-actions"><button type="button" class="secondary" data-identity="back">${esc(choosing?'back':'cancel')}</button><button type="submit" class="confirm">${esc('login')}</button></div></form><p class="form-note" role="status">${safe(message)}</p>`,'login');
  update();
  content.querySelector('[name=username]').focus();
}

function wallet() {
  if(!state.wallet) return showLogin();
  display(copy('walletTitle'), `<p>${safe(state.wallet.name)}</p><p>${safe(walletBalance('walletBalance'))}</p><button type="button" class="secondary" data-logout>${esc('logout')}</button><p class="form-note" role="status"></p>`);
}

async function logout(button) {
  recordBusy=true;
  button.disabled=true;
  const note=content.querySelector('.form-note');
  note.textContent='';
  try {
    await request('logout','',{});
    clearPlayerSession();
    market='astral';
    mountMarket();
    chooseIdentity();
  } catch(error) {
    note.textContent=errorText(error);
  } finally {recordBusy=false;button.disabled=false;}
}

const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));

async function playRoll(plan, index, total, walk, offset) {
  const {roll,start,count,pity}=plan;
  const {grade}=roll;
  const prefix=total>1?copy('turnNumber',{index:index+1,total}):'';
  status.textContent=`${prefix}${copy('rolling')}`;
  sound(258,.19,.09);
  if(!motion.matches) {
    let frame=1;
    indicator.textContent=faces[0];
    indicator.classList.add('rolling');
    const ticker=setInterval(()=>{indicator.textContent=faces[frame++%6];},85);
    try { await board.rollDie(roll.die,timings.dice); }
    finally { clearInterval(ticker); indicator.classList.remove('rolling'); }
  } else {
    await delay(100);
  }
  indicator.textContent=faces[roll.die-1];
  status.textContent=`${prefix}${copy('dieResult',{die:roll.die})}`;
  for(let step=1;step<=roll.die;step++) {
    sound(330+step*42,.09,.035);
    await walk.hop(offset+step,(start+step)%track.length);
  }
  await walk.settled();
  indicator.textContent='';
  status.textContent=`${prefix}${copy('poolGrade',{grade:gradeName(grade)})}`;
  status.dataset.grade=grade;
  shownProgress={total:count,pity};
  update();
  sound(grade==='S'?830:grade==='A'?660:523,.31,.095);
  try { await board.celebrateLanding(grade,motion.matches?210:timings.land); }
  finally { delete status.dataset.grade; }
}

function reel({grade}) {
  return `<div class="prize-reel" data-grade="${safe(grade)}"><div class="reel-strip" aria-hidden="true"></div></div>`;
}

function reelFace(gift) {
  return `<div class="reel-face"><span class="reward-symbol" aria-hidden="true">${symbol(gift)}</span><strong>${safe(gift.name)}</strong></div>`;
}

async function spinReel(element, {roll,pool}, duration, vertical=false, wait=0) {
  const strip=element.querySelector('.reel-strip');
  const landing=vertical?9:16;
  const winner=pool.findIndex(gift=>gift.name===roll.name&&gift.icon===roll.icon&&gift.image===roll.image);
  const offset=(winner-landing%pool.length+pool.length)%pool.length;
  strip.innerHTML=Array.from({length:landing+3},(_,i)=>reelFace(pool[(offset+i)%pool.length])).join('');
  if(!motion.matches) {
    const center=card=>vertical
      ? (element.clientHeight-card.offsetHeight)/2-card.offsetTop
      : (element.clientWidth-card.offsetWidth)/2-card.offsetLeft;
    const translate=px=>vertical?`translateY(${px}px)`:`translateX(${px}px)`;
    const movement=strip.animate([
      {transform:translate(center(strip.children[1]))},
      {transform:translate(center(strip.children[landing]))}
    ],{duration,delay:wait,easing:'cubic-bezier(.18,.66,.25,1)',fill:'both'});
    await movement.finished;
    movement.cancel();
  } else {
    await delay(130);
  }
  strip.innerHTML=reelFace(roll);
  strip.removeAttribute('aria-hidden');
  element.classList.add('settled');
}

async function revealSingle(plan, spotlight) {
  const {grade,name}=plan.roll;
  display(spotlight?copy('spotlight'):copy('poolGrade',{grade:gradeName(grade)}),
    `<div class="reel-machine">${reel(plan.roll)}</div><p class="reel-caption" role="status">${esc('reelSpinning',{grade:gradeName(grade)})}</p>`,
    spotlight?'spotlight':'roulette');
  const machine=content.querySelector('.reel-machine');
  await spinReel(machine.querySelector('.prize-reel'),plan,timings.reel);
  machine.classList.add('reel-hit');
  content.querySelector('.reel-caption').textContent=copy('reelWinner',{grade:gradeName(grade),name});
  sound(spotlight?830:660,.34,.10);
  await delay(motion.matches?200:spotlight?1320:680);
}

async function revealBatch(plans) {
  const top=plans.reduce((best,{roll},i)=>PRIZE_GRADES.indexOf(roll.grade)>PRIZE_GRADES.indexOf(plans[best].roll.grade)?i:best,0);
  const grid=plans.filter((_,i)=>i!==top);
  display(copy('batchTitle'),`<div class="reveal-grid">${grid.map(({roll})=>`<div class="reveal-cell"><span>${esc('poolGrade',{grade:gradeName(roll.grade)})}</span>${reel(roll)}</div>`).join('')}</div><p class="reel-caption" role="status">${esc('batchSpinning')}</p>`,'batch');
  await Promise.all(Array.from(content.querySelectorAll('.prize-reel'),(el,i)=>spinReel(el,grid[i],timings.grid,true,i*75)));
  content.querySelector('.reel-caption').textContent=copy('batchCompleted');
  sound(590,.27,.08);
  await delay(motion.matches?290:1160);
  await revealSingle(plans[top],true);
}

async function draw(count) {
  if(busy||!board||panel.open) return;
  if(!state.wallet) return showLogin();
  if(state.motions?.[market]) return resumeMotion();
  busy=true;
  const revision=sharedBoard?.revision;
  const cost=(state.pity[market].price??PRICE)*count;
  shownProgress=state.progress[market]||emptyProgress;
  update();
  let plans, finished=false;
  try {
    await following;
    const result=await request('draw','',{market,count,cost,revision,record_movement:true},true);
    plans=result.plans;
    receiveState(result.state);
    if(sharedBoard?.revision!==revision) return;
    visibleTile=plans[0].start;
    await board.moveTo(visibleTile,0);
    const walk=playerWalk(result.run);
    let offset=0;
    for(const [i,plan] of plans.entries()) {
      await playRoll(plan,i,count,walk,offset);
      offset+=plan.roll.die;
    }
    if(state.motions) delete state.motions[market];
    if(sharedBoard?.revision!==revision) return;
    status.textContent='';
    finished=true;
    if(count===1) await revealSingle(plans[0],false);
    else await revealBatch(plans);
  } catch(error) {
    if(plans||['errMotionPending','errBoardChanged','errDrawPriceChanged'].includes(error.code)) {
      try {receiveState(await request('state'));} catch {}
    }
    if(!finished) {
      if(error.status===401) showLogin(errorText(error));
      else display(copy('drawFailed'),`<p>${safe(errorText(error))}</p>`);
    }
  } finally {
    indicator.textContent='';
    indicator.classList.remove('rolling');
    status.textContent='';
    delete status.dataset.grade;
    busy=false;
    shownProgress=null;
    update();
    if(finished&&sharedBoard?.revision===revision) {
      display(count===1?copy('individualReward'):copy('tenRewards'),`${rewardCards(plans.map(p=>p.roll))}${confirmButton()}`);
    } else if(sharedBoard?.revision!==revision&&panel.open&&['roulette','spotlight','batch'].includes(panel.dataset.stage)) {
      panel.close();
    }
  }
}

function allowDonation() {
  if(busy||recordBusy||choosing||panel.open) return false;
  sound(740,.19,.10);
  return true;
}

function fallback(host) {
  const board=document.createElement('div');
  board.className='flat-board';
  host.append(board);
  const scrap=market==='scrap';
  const columns=scrap?15:13, rows=scrap?10:9;
  if(scrap) {
    board.classList.add('flat-board-scrap');
    const button=donationButton(copy('donationAction'));
    button.classList.add('flat-donation-trigger');
    button.addEventListener('click',()=>{
      if(!allowDonation()) return;
      button.animate(motion.matches?[{background:'#ab6549'},{background:'#6f3f37'}]:
        [{transform:'scale(1)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:760});
    });
    board.append(button);
  }
  const cells=track.map(({col,row,kind})=>{
    const cell=document.createElement('div');
    cell.className=`flat-cell ${kind}`;
    cell.style.gridColumn=col+(scrap?8:7);
    cell.style.gridRow=row+5;
    cell.textContent=(scrap?{start:'➜',violet:'▤',blue:'♻',gold:'⚙',ruby:'▣'}:
      {start:'✦',violet:'⬢',blue:'◈',gold:'⬡',ruby:'◇'})[kind];
    board.append(cell);
    return cell;
  });
  let selected=positionForMarket();
  const marker=document.createElement('span');
  marker.className='flat-player-marker';
  marker.setAttribute('aria-hidden','true');
  marker.innerHTML=`<svg><use href="#i-${marketIcons[market].brand}"></use></svg>`;
  function focusCell() {
    const {gridColumn,gridRow}=cells[selected].style;
    board.style.setProperty('--focus-x',`${(Number(gridColumn)-.5)/columns*100}%`);
    board.style.setProperty('--focus-y',`${(Number(gridRow)-.5)/rows*100}%`);
  }
  cells[selected].classList.add('selected');
  cells[selected].append(marker);
  focusCell();
  return {
    setView(view) { board.dataset.view=view; },
    async moveTo(next,duration) {
      cells[selected].classList.remove('selected');
      cells[next].classList.add('selected');
      cells[next].append(marker);
      selected=next;
      focusCell();
      if(!motion.matches) await delay(duration);
    },
    rollDie(_value,duration) { return delay(duration); },
    async celebrateLanding(grade,duration) {
      const cell=cells[selected];
      cell.dataset.landing=grade;
      await delay(duration);
      delete cell.dataset.landing;
    },
    dispose() { board.remove(); }
  };
}

const recycleRefund=item=>({stars:item.recycle_stars??100,gold:item.recycle_gold??60});
const refundValues=({stars,gold})=>({stars:nf.format(stars),gold:nf.format(gold)});
const refundText=(item,standard,custom,exchanged)=>{
  const refund=recycleRefund(item);
  const key=item.source==='exchange'?exchanged:refund.stars===100&&refund.gold===60?standard:custom;
  return esc(key,refundValues(refund));
};
let recordView='held', batchMode=false, recordQuery='', recordMarket='';
const recordClock=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
function recordTime(item) {
  const timestamp=item.status==='held'?item.created:item.changed;
  if(!timestamp) return '';
  const date=new Date(timestamp.replace(' ','T')+'Z');
  return Number.isNaN(date.valueOf())?'':esc('recordDate',{date:recordClock.format(date)});
}
const recordSelection=new Set();
const batchLimit=300;
const formatGift=gift=>`<span class="item-icon" data-grade="${safe(gift.grade)}" aria-hidden="true">${symbol(gift)}</span><div class="item-info"><strong>${safe(gift.name)}</strong><small>${esc('itemSubtitle',{market:marketName(gift.market),grade:gradeName(gift.grade)})}${gift.source==='exchange'?' · '+esc('exchanged'):''}</small>${gift.description?`<small class="gift-description">${safe(gift.description)}</small>`:''}</div>`;
function showRecords(view) {
  if(!recordTabs.includes(view)) return;
  if(recordView!==view) {recordQuery='';recordMarket='';}
  if(recordView!==view||panel.dataset.stage!=='records-form') {
    batchMode=false;
    recordSelection.clear();
  }
  recordView=view;
  renderRecords();
}

function recordPicker(item, group) {
  return batchMode?`<input class="batch-pick" type="checkbox" value="${safe(item.id)}" data-pick="${group}" aria-label="${esc('selectGift',{name:item.name})}">`:'';
}

function updateBatch() {
  if(!batchMode) return;
  const picks=[...content.querySelectorAll('[data-pick]')];
  const group=picks.find(check=>recordSelection.has(check.value))?.dataset.pick;
  const count=recordSelection.size;
  for(const check of picks) {
    check.checked=recordSelection.has(check.value);
    check.disabled=Boolean(group&&group!==check.dataset.pick)||(!check.checked&&count>=batchLimit);
    check.closest('.record-card')?.toggleAttribute('data-selected',check.checked);
  }
  const label=content.querySelector('[data-batch-count]');
  if(label) label.textContent=copy('batchSelected',{count});
  content.querySelectorAll('[data-batch-action]').forEach(button=>{
    button.disabled=!count||button.dataset.group!==group;
  });
}

function recordLists() {
  const lists={held:[],recycled:[],shipped:[],exchange:state.gifts.filter(gift=>gift.stock>0&&(gift.redeemable??Boolean(gift.stars||gift.gold)))};
  for(const item of state.items) lists[item.status==='pending'?'held':item.status]?.push(item);
  return lists;
}

function recordCard(item,canBatch) {
  const id=safe(item.id), exchange=recordView==='exchange';
  const group=exchange?'exchange':item.status;
  const affordable=exchange&&state.wallet.stars>=item.stars&&state.wallet.gold>=item.gold;
  let detail='', actions='';
  if(exchange) {
    detail=`<span class="record-price">${esc('exchangeCost',{stars:nf.format(item.stars),gold:nf.format(item.gold)})}</span><small>${esc('recordStock',{stock:nf.format(item.stock)})}</small>`;
    if(!batchMode) actions=`<button type="button" class="secondary primary" data-action="exchange" data-id="${id}" ${affordable?'':'disabled'}>${esc('exchange')}</button>`;
  } else if(item.status==='held') {
    if(!batchMode) actions=`<button type="button" class="secondary" data-action="recycle" data-id="${id}">${esc('recycle')}</button><button type="button" class="secondary primary" data-action="ship" data-id="${id}">${esc('ship')}</button>`;
  } else if(item.status==='pending') {
    detail=`<span class="record-state" data-status="pending">${collectionIcon('shipped')}${esc('pending')}</span>`;
    if(!batchMode) actions=`<button type="button" class="secondary" data-action="cancel" data-id="${id}">${esc('cancelShip')}</button>`;
  } else if(item.status==='recycled') {
    detail=`<span class="record-state" data-status="recycled">${collectionIcon('recycled')}${refundText(item,'recycleValue','customRecycleValue','exchangeRecycleValue')}</span>`;
  } else {
    detail=`<span class="record-state" data-status="shipped">${collectionIcon('shipped')}${esc('tracking',{carrier:item.carrier,tracking:item.tracking})}</span>`;
  }
  const date=exchange?'':recordTime(item);
  return `<li class="record-card" data-grade="${safe(item.grade)}">
    <div class="record-card-body">${canBatch?recordPicker(item,group):''}${formatGift(item)}</div>
    ${detail||actions||date?`<div class="record-card-footer"><div class="record-card-meta">${detail}${date?`<small>${date}</small>`:''}</div>${actions?`<div class="item-actions">${actions}</div>`:''}</div>`:''}</li>`;
}

function renderRecordResults(lists=recordLists()) {
  const list=lists[recordView];
  const filtered=list.filter(item=>(!recordMarket||item.market===recordMarket)&&collectionSearch(recordQuery,item.name,item.description,marketName(item.market)));
  const canBatch=['held','exchange'].includes(recordView);
  const toolbar=canBatch&&filtered.length?`<div class="record-batch">
    <button type="button" class="secondary" data-batch-toggle aria-pressed="${batchMode}">${esc(batchMode?'batchDone':'batchMode')}</button>${batchMode?batchActions():''}</div>`:'';
  const empty={held:'emptyHeld',exchange:'emptyExchange',recycled:'emptyRecycled',shipped:'emptyShipped'};
  content.querySelector('[data-record-count]').textContent=copy('collectionCount',{count:nf.format(filtered.length)});
  content.querySelector('[data-record-results]').innerHTML=toolbar+(filtered.length?
    `<ul class="item-list record-cards">${filtered.map(item=>recordCard(item,canBatch)).join('')}</ul>`:
    collectionEmpty(recordView,esc(list.length?'recordNoMatches':empty[recordView])));
  if(batchMode) {
    const valid=new Set([...content.querySelectorAll('[data-pick]')].map(check=>check.value));
    for(const id of recordSelection) if(!valid.has(id)) recordSelection.delete(id);
    updateBatch();
  }
}

function renderRecords(message='') {
  const lists=recordLists();
  const nav=recordsNavigation(recordView,esc);
  const wallet=recordWallet(esc('recordWalletTitle'),safe(walletBalance('recordBalance')));
  const options=Object.keys(markets).map(id=>`<option value="${safe(id)}" ${id===recordMarket?'selected':''}>${safe(marketName(id))}</option>`).join('');
  const field=content.querySelector('[data-record-search]');
  const caret=field&&document.activeElement===field?[field.selectionStart,field.selectionEnd]:null;
  display(copy('recordsTitle'),`${nav}<div class="record-controls">${wallet}
    <div class="record-filters">
      <label class="collection-search">${collectionIcon('search')}<input type="search" data-record-search value="${safe(recordQuery)}" placeholder="${esc('collectionSearch')}" aria-label="${esc('collectionSearch')}" maxlength="80"></label>
      <select data-record-market aria-label="${esc('recordMarketFilter')}"><option value="">${esc('recordAllMarkets')}</option>${options}</select>
    </div></div>
    <div class="collection-count" data-record-count role="status"></div><div class="form-note" role="status">${safe(message)}</div>
    <div data-record-results></div>`,'records');
  renderRecordResults(lists);
  if(caret) {
    const search=content.querySelector('[data-record-search]');
    search.focus({preventScroll:true});search.setSelectionRange(...caret);
  }
}

function batchActions() {
  const buttons=recordView==='exchange'?[['exchange','exchange','batchExchange']]
    :[['recycle','held','batchRecycle'],['ship','held','batchShip'],['cancel','pending','batchCancel']];
  const actions=buttons.map(([action,group,label])=>
    `<button type="button" class="secondary primary" data-batch-action="${action}" data-group="${group}" disabled>${esc(label)}</button>`).join('');
  return `<button type="button" class="secondary" data-select-all>${esc('selectAll')}</button><button type="button" class="secondary" data-clear-selection>${esc('clearSelection')}</button><small data-batch-count></small><div class="batch-actions">${actions}</div>`;
}

function itemForm(action,ids,batch=false) {
  const items=state.items.filter(gift=>ids.includes(gift.id)&&gift.status==='held');
  if(items.length!==ids.length) return renderRecords(copy('errChanged'));
  const isShip=action==='ship';
  const fields=isShip?`<label>${esc('recipient')}<input name="recipient" autocomplete="shipping name" maxlength="80" required></label><label>${esc('phone')}<input name="phone" type="tel" autocomplete="shipping tel" maxlength="32" required></label><label>${esc('address')}<textarea name="address" autocomplete="shipping street-address" maxlength="250" required></textarea></label>`:'';
  const refund=items.reduce((total,item)=>{
    const {stars,gold}=recycleRefund(item);
    return {stars:total.stars+stars,gold:total.gold+gold};
  },{stars:0,gold:0});
  const context=batch?(isShip?esc('batchShippingNote',{count:ids.length})
    :esc('batchRecycleValue',{count:ids.length,...refundValues(refund)})):safe(items[0].name);
  const detail=!isShip&&!batch?`<p>${refundText(items[0],'recycleExplain','customRecycleExplain','exchangeRecycleExplain')}</p>`:'';
  const prices=isShip?{}:Object.fromEntries(items.map(item=>{
    const {stars,gold}=recycleRefund(item);
    return [item.id,[stars,gold]];
  }));
  display(isShip?copy('ship'):copy('recycleTitle'),`<p>${context}</p>${detail}<form class="gift-form" data-form="${action}" data-ids="${safe(JSON.stringify(ids))}" data-batch="${batch}" data-prices="${safe(JSON.stringify(prices))}">${fields}<div class="form-actions"><button type="button" class="secondary" data-record="held">${esc('backToBag')}</button><button class="confirm">${esc(isShip?'submitShip':'confirmRecycle')}</button></div></form><p class="form-note" role="status"></p>`,'records-form');
}

async function recordAction(action,body,button,batch=false) {
  if(recordBusy) return;
  recordBusy=true;
  button.disabled=true;
  try {
    const revision=sharedBoard?.revision;
    const payload=batch?{...body,action,revision}:{...body,revision};
    if(action==='exchange') {
      const ids=new Set(batch?body.ids:[body.gift]);
      payload.prices=Object.fromEntries(state.gifts.filter(gift=>ids.has(gift.id))
        .map(gift=>[gift.id,[gift.stars,gift.gold]]));
    }
    receiveState((await request(batch?'batch-items':action,'',payload,true)).state);
    if(panel.open) {
      recordSelection.clear();
      if(action==='exchange') {recordView='held';batchMode=false;}
      const changes={ship:'successShip',recycle:'successRecycle',exchange:'successExchange',cancel:'successCancel'};
      renderRecords(copy(changes[action]));
    }
  } catch(error) {
    if(error.status===401) return showLogin(errorText(error));
    if(['errBoardChanged','errChanged','errMissingItem','errExchangeChanged','errNoExchange','errGiftStock','errRecycleChanged'].includes(error.code)) {
      try {
        receiveState(await request('state'));
        if(panel.open) {
          if(error.code==='errBoardChanged') showRecords('held');
          else if(error.code==='errRecycleChanged') itemForm(action,batch?body.ids:[body.item],batch);
          else renderRecords();
        }
      } catch(refreshError) {
        if(refreshError.status===401) return showLogin(errorText(refreshError));
      }
    }
    const note=content.querySelector('.form-note');
    if(note) note.textContent=errorText(error);
  } finally {
    recordBusy=false;
    button.disabled=false;
  }
}

async function login(values) {
  const result=await request('login','',values);
  playerSession=Symbol();
  receiveState(result.state);
  choosing=false;
  await following;
  visibleTile=positionForMarket();
  visibleRevision=sharedBoard?.revision||0;
  await board.moveTo(visibleTile,0);
  update();
}

function mountMarket() {
  const host=$('world');
  board?.dispose();
  track=tracks[market];
  visibleTile=positionForMarket();
  visibleRevision=sharedBoard?.revision||0;
  const icons=marketIcons[market];
  document.body.dataset.scene=market;
  syncGamesLink();
  $('brand-icon').setAttribute('href',`#i-${icons.brand}`);
  panel.querySelector('.dialog-mark use').setAttribute('href','#i-'+icons.brand);
  $('wallet-icon').textContent=icons.gem;
  document.querySelector('[data-open="pool"] use').setAttribute('href',`#i-${icons.pool}`);
  document.querySelector('[data-open="history"] use').setAttribute('href',`#i-${icons.records}`);
  spinButtons.forEach(button=>button.querySelector('use').setAttribute('href',`#i-${icons.roll}`));
  document.querySelectorAll('[data-market]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.market===market)));
  cameraIndex=0;
  $('loading').classList.remove('fallback-note');
  refreshLabels();
  try {
    board=createScene(host,{
      position:visibleTile,track,market,reducedMotion:motion.matches,onDonate:allowDonation,
      donationLabels:{action:copy('donationAction'),sign:copy('donationSign'),sort:copy('scrapSortSign'),recycle:copy('scrapRecycleSign')}
    });
    $('loading').hidden=true;
    document.querySelector('.view-hint').hidden=false;
  } catch(error) {
    console.warn('3D renderer unavailable',error);
    host.replaceChildren();
    board=fallback(host);
    if(!motion.matches) host.firstElementChild?.animate([{opacity:0,scale:.94},{opacity:1,scale:1}],{duration:920,easing:'cubic-bezier(.22,.61,.36,1)'});
    $('loading').hidden=false;
    $('loading').classList.add('fallback-note');
    $('loading').textContent=copy('flatBoard');
    document.querySelector('.view-hint').hidden=true;
  }
  update();
}

document.querySelectorAll('[data-open]').forEach(button=>button.addEventListener('click',()=>openPanel(button.dataset.open)));
$('wallet').addEventListener('click',()=>wallet());
$('sound').addEventListener('click',()=>{
  audioEnabled=!audioEnabled;
  localStorage.setItem(soundPreference,audioEnabled?'on':'off');
  update();
  if(audioEnabled) sound(465);
});
const cameraButton=$('camera');
function syncCamera() {
  const {id,icon}=cameraModes[cameraIndex];
  const label=copy(id), next=copy(cameraModes[(cameraIndex+1)%cameraModes.length].id);
  cameraButton.dataset.view=id;
  cameraButton.title=copy('cameraTitle',{next});
  cameraButton.setAttribute('aria-label',copy('cameraLabel',{current:label,next}));
  cameraButton.querySelector('use').setAttribute('href',icon);
  $('camera-label').textContent=label;
}
cameraButton.addEventListener('click',()=>{
  if(!board) return;
  cameraIndex=(cameraIndex+1)%cameraModes.length;
  board.setView(cameraModes[cameraIndex].id);
  syncCamera();
});
document.querySelectorAll('[data-market]').forEach(button=>button.addEventListener('click',()=>{
  if(busy||button.dataset.market===market) return;
  market=button.dataset.market;
  mountMarket();
  void resumeMotion();
}));
spinButtons.forEach((button,i)=>button.addEventListener('click',()=>void draw(i===0?1:10)));
closePanel.addEventListener('click',()=>{if(!busy&&!recordBusy&&!choosing) panel.close();});
panel.addEventListener('cancel',event=>{ if(busy||recordBusy||choosing) event.preventDefault(); });
panel.addEventListener('click',event=>{
  if(busy||recordBusy) return;
  const choice=event.target.closest('[data-identity]')?.dataset.identity;
  if(choice==='guest') {choosing=false;update();panel.close();return;}
  if(choice==='hero') {showLogin();return;}
  if(choice==='back') {if(choosing) chooseIdentity();else panel.close();return;}
  if(choosing) return;
  if(event.target===panel || event.target.closest('[data-confirm]')) panel.close();
  if(event.target.closest('[data-prize-requests]')) return openPrizeRequests();
  if(event.target.closest('[data-prize-back]')) return renderPool();
  if(event.target.closest('[data-prize-refresh]')) return void refreshPrizeRequests();
  const poolFilter=event.target.closest('[data-pool-grade]');
  if(poolFilter) {
    poolGrade=poolFilter.dataset.poolGrade;
    content.querySelectorAll('[data-pool-grade]').forEach(button=>button.setAttribute('aria-pressed',String(button===poolFilter)));
    poolResults();
  }
  const tab=event.target.closest('[data-record]');
  if(tab) showRecords(tab.dataset.record);
  const button=event.target.closest('[data-action]');
  if(button) {
    const {action,id}=button.dataset;
    if(action==='recycle'||action==='ship') itemForm(action,[id]);
    else void recordAction(action,action==='exchange'?{gift:id}:{item:id},button);
  }
  if(event.target.closest('[data-batch-toggle]')) {
    batchMode=!batchMode;
    recordSelection.clear();
    renderRecords();
  }
  if(event.target.closest('[data-clear-selection]')) {recordSelection.clear();updateBatch();}
  if(event.target.closest('[data-select-all]')) {
    const picks=[...content.querySelectorAll('[data-pick]')];
    const group=picks.find(check=>check.checked)?.dataset.pick||picks.find(check=>check.dataset.pick==='held')?.dataset.pick||picks[0]?.dataset.pick;
    picks.filter(check=>check.dataset.pick===group).slice(0,batchLimit).forEach(check=>recordSelection.add(check.value));
    updateBatch();
  }
  const batchButton=event.target.closest('[data-batch-action]');
  if(batchButton&&recordSelection.size) {
    const action=batchButton.dataset.batchAction, ids=[...recordSelection];
    if(action==='ship'||action==='recycle') itemForm(action,ids,true);
    else void recordAction(action,{ids},batchButton,true);
  }
  const logoutButton=event.target.closest('[data-logout]');
  if(logoutButton) void logout(logoutButton);
});
function searchCollection(event) {
  if(event.isComposing||recordBusy) return;
  if(event.target.matches('[data-pool-search]')) {
    poolQuery=event.target.value;
    poolResults();
  }
  if(event.target.matches('[data-record-search]')) {
    recordQuery=event.target.value;
    recordSelection.clear();
    renderRecordResults();
  }
}
panel.addEventListener('input',searchCollection);
panel.addEventListener('compositionend',searchCollection);
panel.addEventListener('change',event=>{
  if(event.target.matches('[data-record-market]')&&!recordBusy) {
    recordMarket=event.target.value;
    recordSelection.clear();
    renderRecordResults();
  }
  const check=event.target.closest('[data-pick]');
  if(!check) return;
  if(check.checked) recordSelection.add(check.value);
  else recordSelection.delete(check.value);
  updateBatch();
});
panel.addEventListener('submit',async event=>{
  event.preventDefault();
  if(recordBusy) return;
  const form=event.target;
  const values=Object.fromEntries(new FormData(form));
  const button=form.querySelector('[type=submit], .confirm');
  const action=form.dataset.form;
  if(action==='prize-request') return submitPrizeRequest(form,values,button);
  if(action!=='login') {
    const ids=JSON.parse(form.dataset.ids);
    const batch=form.dataset.batch==='true';
    if(action==='recycle') values.prices=JSON.parse(form.dataset.prices);
    return recordAction(action,{...values,...(batch?{ids}:{item:ids[0]})},button,batch);
  }
  recordBusy=true;
  button.disabled=true;
  try { await login(values); panel.close(); void resumeMotion(); }
  catch(error) { content.querySelector('.form-note').textContent=errorText(error); }
  finally { recordBusy=false; button.disabled=false; }
});

function closeWorkspace(message) {
  choosing=true;
  clearPlayerSession();
  if($('games-link')) $('games-link').hidden=true;
  display('集市暂不可用',`<p>${safe(message)}</p>`,'unavailable');
  update();
}

async function start() {
  if(initialCatalog instanceof Error) return closeWorkspace(initialCatalog.message);
  try {
    const {state:profile}=await request('player-session');
    if(profile) {
      playerSession=Symbol();
      choosing=false;
      receiveState(profile);
    }
  } catch(error) {
    if(error.code==='errWorkspace') return closeWorkspace(error.message);
  }
  mountMarket();
  if(playerSession) void resumeMotion();
  else chooseIdentity();
  void pollBoard();
}

window.addEventListener('pageshow',async event=>{
  if(!event.persisted||!playerSession||busy||recordBusy) return;
  const current=playerSession;
  try {
    const snapshot=await request('state');
    if(playerSession===current) receiveState(snapshot);
  } catch(error) {
    if(playerSession===current&&error.status===401) {clearPlayerSession();chooseIdentity();}
  }
});

await start();

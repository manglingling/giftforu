import {escapeHtml, request, workspaceAlias, workspaceUrl} from './api.js';
import {createMazeGame} from './maze-play.js';
import {createMarketGames} from './market-games.js';
import {gameLibrary,hasGame} from './game-library.js';

const query=new URLSearchParams(location.search);
const preview=query.get('preview')==='1';
const requested=query.get('game');
const previewGame=hasGame(requested)?requested:'maze';
const returnTo=new URL(workspaceUrl(workspaceAlias,preview),location.origin);
if(preview) returnTo.searchParams.set('section','games');
const gameList=new URL(location.href);
gameList.searchParams.delete('game');
gameList.searchParams.delete('preview');
gameList.searchParams.delete('difficulty');
const market=query.get('market');
if(market&&!preview) returnTo.searchParams.set('market',market);
for(const link of document.querySelectorAll('[data-games-return]')) {
  link.href=returnTo.pathname+returnTo.search;
  if(preview) link.textContent='返回后台';
  link.hidden=false;
}
for(const link of document.querySelectorAll('[data-games-list]')) {
  link.href=gameList.pathname+gameList.search;
  link.hidden=preview;
}

const placeholder=document.querySelector('[data-games-placeholder]');
const status=document.querySelector('.games-status');
const description=document.querySelector('.games-description');
const catalog=document.querySelector('[data-game-catalog]');
const cards=catalog.querySelector('[data-catalog-grid]');
const notice=catalog.querySelector('[data-catalog-notice]');
const maze=createMazeGame(preview);
const marketGames=createMarketGames(preview);
const count=new Intl.NumberFormat('zh-CN');
let catalogState='',checking=false,timer;
let previewDraft;
if(preview&&query.has('difficulty')) {
  try {
    const raw=JSON.parse(query.get('difficulty'));
    previewDraft=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:null;
  } catch {previewDraft=null;}
}
if(preview) {
  document.title='试玩'+gameLibrary[previewGame].name+' · 集市后台';
  document.querySelector('#games-title').textContent='试玩'+gameLibrary[previewGame].name;
  document.querySelector('#maze-title').textContent='星砂迷宫 · 试玩';
}

function renderCatalog(library,unavailable) {
  const state=JSON.stringify([library,unavailable]);
  if(state===catalogState) return;
  catalogState=state;
  notice.hidden=!unavailable;
  notice.textContent=unavailable?'这款游戏目前未开放，可以选择其他游戏。':'';
  const focused=cards.contains(document.activeElement)?document.activeElement.dataset.game:null;
  cards.innerHTML=library.map(entry=>{
    const {game:kind,daily_limit:limit,used,done,active,round}=entry;
    const exhausted=Boolean(!active&&limit&&used>=limit);
    const game=gameLibrary[kind];
    const url=new URL(gameList);
    url.searchParams.set('game',kind);
    const quota=done===undefined?(limit?`每天最多 ${count.format(limit)} 局`:'每日不限次数')
      :limit?`今日完成 ${count.format(done)} / ${count.format(limit)} 局`:`今日完成 ${count.format(done)} 局`;
    const reward=active?round.reward:entry.reward;
    const rewardText=kind==='skies'
      ?`超越最高分赚星砂 · 纪录 ${count.format(round?.best_score??0)}`
      :`${active?'本局奖励':'通关奖励'} ${count.format(reward)} 星砂`;
    const body=`<span class="catalog-art" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="catalog-icon" aria-hidden="true">${game.icon}</span>
      <h2>${game.name}</h2><p>${game.rules}</p>
      <span class="catalog-reward">${rewardText}</span>
      <small>${quota}</small>
      <span class="catalog-action">${exhausted?'✓ 今日已完成':active?'继续本局 →':'开始游戏 →'}</span>`;
    return exhausted
      ?`<li><article class="catalog-card is-complete" data-game="${kind}">${body}</article></li>`
      :`<li><a class="catalog-card" data-game="${kind}" href="${escapeHtml(url.pathname+url.search)}">${body}</a></li>`;
  }).join('');
  if(focused) cards.querySelector(`a[data-game="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
}

function play(config) {
  placeholder.hidden=true;
  catalog.hidden=true;
  if(config.type==='maze') {
    marketGames.hide();
    maze.show(config);
  } else {
    maze.hide();
    marketGames.show(config);
  }
}

function renderSettings(settings) {
  const library=(settings.library??[]).filter(entry=>hasGame(entry.game));
  const selected=requested&&library.find(entry=>entry.game===requested);
  if(preview&&settings.enabled&&hasGame(settings.type)) {
    const fields=settings.difficulty_fields??{};
    if(previewDraft===null||Object.entries(previewDraft??{}).some(([key,value])=>{
      const field=Object.hasOwn(fields,key)&&fields[key];
      return !field||!Number.isInteger(value)||value<field.min||value>field.max;
    })) {
      status.textContent='试玩难度无效，请返回小游戏管理重新设置。';
      placeholder.hidden=false;
      return;
    }
    const difficulty={...settings.difficulty,...previewDraft};
    const label=Object.entries(fields).map(([key,field])=>field.label+' '+difficulty[key]).join(' · ');
    for(const node of document.querySelectorAll('[data-preview-difficulty]')) {
      node.textContent=label;
      node.hidden=!label;
    }
    play({...settings,difficulty});
  } else if(settings.enabled&&selected) {
    play({...settings,...selected,type:selected.game,maze_round:selected.round,game_round:selected.round});
  } else {
    maze.hide();
    marketGames.hide();
    catalog.hidden=!settings.enabled||!library.length;
    placeholder.hidden=!catalog.hidden;
    if(catalog.hidden) {
      status.textContent=settings.enabled?'正在施工中':'本组小游戏暂未开放。';
      description.hidden=!settings.enabled;
    } else renderCatalog(library,Boolean(requested));
  }
}

async function refreshStatus() {
  clearTimeout(timer);
  if(checking) return;
  if(!document.hidden) {
    checking=true;
    try {
      const previewStatus=previewGame==='maze'?'admin/maze-preview/status':'admin/game-preview/'+previewGame+'/status';
      renderSettings(await request(preview?previewStatus:'games'));
    } catch(error) {
      const unavailable=error.code==='errWorkspace'||(preview&&error.status===401);
      if(unavailable||(!maze.isVisible()&&!marketGames.isVisible()&&catalog.hidden)) {
        status.textContent=preview&&error.status===401?'请登录本组管理后台后试玩。'
          :unavailable?error.message:'暂时无法读取小游戏状态。';
        description.hidden=true;
        marketGames.hide();
        maze.hide();
        catalog.hidden=true;
        placeholder.hidden=false;
      }
    } finally {
      checking=false;
    }
  }
  timer=setTimeout(refreshStatus,3000);
}
window.addEventListener('pageshow',event=>{if(event.persisted) void refreshStatus();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden) void refreshStatus();});
void refreshStatus();

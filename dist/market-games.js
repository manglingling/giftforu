import {request} from './api.js';
import {gameLibrary,matchesPreviewDifficulty} from './game-library.js';
import {marketGameBoards} from './market-game-boards.js';
import {wakeChimes} from './echo.js';
import {prepareScene,meter,celebrate} from './arcade-art.js';

const count=new Intl.NumberFormat('zh-CN');
const sameRound=(a,b)=>a?.id===b?.id&&a?.completed===b?.completed&&a?.skipped===b?.skipped;

export function createMarketGames(preview) {
  const panel=document.querySelector('[data-market-game]');
  const find=name=>panel.querySelector(`[data-arcade-${name}]`);
  const intro=find('intro'), play=find('play'), host=find('board'), message=find('message');
  const start=find('start'), next=find('next'), reset=find('reset'), claim=find('claim');
  let config,round,usage,board,answer,busy=false,reading=false,version=0,previewReplace='';

  const endpoint=()=>preview?'admin/game-preview/'+config.type:'games/'+config.type;
  const limitReached=()=>Boolean(usage?.limit&&usage.used>=usage.limit);
  const storageKey=()=>`bazaar-game:${config.workspace.id}:${preview?'preview:':''}${config.type}`;
  function rewardMessage() {
    if(config.type==='skies') {
      if(preview) return `试玩结束 · 本局 ${round.score} 分`;
      const balance=round.stars===undefined?'':` · 余额 ${count.format(round.stars)}`;
      return `${round.reward?'新纪录！':'本局结束'} 星砂 +${round.reward}${balance}`;
    }
    return preview?'试玩完成。':round.reward?`通关成功，获得 ${count.format(round.reward)} 星砂。`:'通关成功。';
  }

  function loadProgress() {
    try {
      const progress=JSON.parse(sessionStorage.getItem(storageKey()));
      return progress?.id===round.id?progress.state:undefined;
    } catch {return undefined;}
  }

  function saveProgress(state) {
    try {sessionStorage.setItem(storageKey(),JSON.stringify({id:round.id,state}));}
    catch {}
  }

  function syncControls() {
    const active=Boolean(round&&!round.completed&&!round.skipped);
    intro.hidden=Boolean(round&&!round.skipped);
    start.textContent=preview?'开始试玩':round?.skipped?'开始新局':'开始游戏';
    start.disabled=busy||limitReached();
    next.textContent=preview?'新测试局':'再玩一局';
    next.hidden=!round||(!preview&&!round.completed);
    next.disabled=busy||limitReached();
    reset.hidden=!active||config.type==='skies';
    reset.disabled=busy;
    claim.hidden=!answer||!active||busy;
    const practice=config.type==='echo'&&(!round||round.skipped);
    host.inert=busy||(!active&&!practice)||Boolean(answer);
    if(practice&&!preview) start.textContent='开始挑战';
    find('reward').textContent=preview?'管理员试玩':config.type==='skies'
      ?`历史最高 ${round?.best_score??0} 分 · 每超 1 分得 1 星砂`
      :`通关奖励 ${count.format(round&&!round.skipped?round.reward:config.reward)} 星砂`;
    const perDay=usage?.day&&round?.started_day&&round.started_day!==usage.day&&!round.skipped
      ?` · 本局计入 ${round.started_day}`:'';
    const limitHint=limitReached()?(active?' · 可继续本局':' · 今日次数已用完'):'';
    find('usage').textContent=usage
      ?`今日已开 ${count.format(usage.used)}${usage.limit?' / '+count.format(usage.limit)+' 局':' 局'}${limitHint}${perDay}`
      :preview?'独立测试记录':'';
  }

  function mount(nextRound,autoPlay=false) {
    board?.abort();
    round=nextRound;
    answer=null;
    host.replaceChildren();
    meter(host,round?.completed?1:0);
    panel.classList.remove('celebrating');
    panel.classList.toggle('is-won',Boolean(round?.completed));
    play.hidden=!round||Boolean(round.skipped);
    start.hidden=false;
    message.textContent=round?.skipped?'管理员已结束上一局。':round?.completed?rewardMessage():'';
    if(config.type==='echo'&&play.hidden) {
      play.hidden=false;
      board=new AbortController();
      marketGameBoards.echo(host,null,null,null,null,board.signal,preview);
    } else if(round&&!round.skipped) {
      if(round.completed) {
        host.innerHTML='<div class="arcade-win"><span aria-hidden="true">✓</span><strong>本局已通关</strong></div>';
        if(config.type==='skies') {
          host.querySelector('span').textContent='✦';
          host.querySelector('strong').textContent=`本局 ${round.score} 分`;
        }
      } else {
        board=new AbortController();
        const roundId=round.id;
        const checkpointPath=endpoint()+'/checkpoint';
        const checkpoint=solution=>request(checkpointPath,'',{id:roundId,solution});
        const begin=marketGameBoards[config.type](host,round.layout,loadProgress(),saveProgress,solution=>{
          if(answer||!round||round.id!==roundId||round.completed) return;
          answer=structuredClone(solution);
          queueMicrotask(()=>void finish());
        },board.signal,preview,()=>round?.best_score??0,checkpoint);
        if(config.type==='echo'&&autoPlay) void begin();
      }
    }
    syncControls();
  }

  async function load(body) {
    if(busy) return;
    if(body&&config.type==='echo') wakeChimes();
    busy=true;
    reading=false;
    const run=++version;
    message.textContent='正在读取关卡…';
    syncControls();
    try {
      const payload=preview&&body?{...body,difficulty:config.difficulty}:body;
      const result=await request(endpoint(),'',payload);
      if(run!==version) return;
      usage=result.usage;
      const candidate=result.challenge;
      previewReplace=preview&&candidate&&!matchesPreviewDifficulty(candidate,config.difficulty)?candidate.id:'';
      const nextRound=previewReplace?null:candidate;
      if(!sameRound(nextRound,round)||!round) mount(nextRound,Boolean(body));
      else message.textContent=round.skipped?'管理员已结束上一局。':round.completed?rewardMessage():'';
    } catch(error) {
      if(run!==version) return;
      if(error.status===401) {
        usage=undefined;
        mount(null);
        start.hidden=true;
        message.textContent=preview?'请返回后台登录后试玩。':'请返回集市，登录主角后开始游戏。';
      } else {
        if(error.code==='errGameLimit') usage=error.values;
        start.hidden=false;
        message.textContent=error.message;
      }
    } finally {
      if(run===version) {busy=false;syncControls();}
    }
  }

  async function refreshRound() {
    if(reading) return;
    reading=true;
    const run=version;
    try {
      const result=await request(endpoint());
      if(run===version&&!panel.hidden&&!busy) {
        usage=result.usage;
        if(!sameRound(result.challenge,round)) mount(result.challenge);
        else {
          if(round&&config.type==='skies') round.best_score=result.challenge.best_score;
          syncControls();
        }
      }
    } catch {
      // Scheduled status checks retry without touching the current board.
    } finally {
      if(run===version) reading=false;
    }
  }

  async function finish() {
    if(busy||!answer||!round||round.completed||round.skipped) return;
    busy=true;
    const run=++version;
    message.textContent='正在结算…';
    syncControls();
    let reconcile=false;
    try {
      const result=await request(endpoint()+'/finish','',{id:round.id,solution:answer});
      if(run===version) {
        round={...round,...result,completed:1};
        answer=null;
        if(config.type==='skies') mount(round);
        else if(config.type!=='rails') board?.abort();
        panel.classList.add('is-won','celebrating');
        celebrate(panel);
        message.textContent=rewardMessage();
      }
    } catch(error) {
      if(run!==version) return;
      reconcile=error.status===401||['errGameReplaced','errGameSkipped'].includes(error.code);
      if(error.code==='errGameSolution') answer=null;
      message.textContent=error.message;
    } finally {
      if(run===version) {
        busy=false;
        reading=false;
        syncControls();
        if(reconcile) void load();
      }
    }
  }

  start.addEventListener('click',()=>{
    const replace=round?.skipped?round.id:previewReplace;
    void load(replace?{replace}:{});
  });
  next.addEventListener('click',()=>void load({replace:round.id}));
  reset.addEventListener('click',()=>{
    if(!round||busy||!confirm('清除这一局的操作进度？会保留当前关卡。')) return;
    saveProgress(null);
    mount(round);
  });
  claim.addEventListener('click',()=>void finish());

  function hide() {
    if(panel.hidden) return;
    version++;
    board?.abort();
    panel.hidden=true;
    round=usage=answer=undefined;
    busy=reading=false;
    previewReplace='';
  }

  return {
    show(settings) {
      if(config?.type!==settings.type||config?.workspace.id!==settings.workspace.id) hide();
      config=settings;
      if(panel.hidden) {
        const game=gameLibrary[settings.type];
        panel.dataset.game=settings.type;
        prepareScene(panel,settings.type);
        find('title').textContent=game.name+(preview?' · 试玩':'');
        find('rules').textContent=settings.type==='skies'
          ?'WASD 或方向键移动，空格跳跃，Shift 减速。手机用左侧摇杆移动，右侧跳跃。只有向前突破本局最远位置才得分。复活机会全程共用，用完后再次失误自动结算，也可随时点「结算」。'
          :game.rules;
        find('icon').textContent=game.icon;
        panel.hidden=false;
        play.hidden=true;
        intro.hidden=false;
        start.hidden=true;
        void load();
      } else if(!preview&&!busy&&usage) {
        if(usage.day!==settings.day||('game_round' in settings&&!sameRound(settings.game_round,round))) void refreshRound();
        else {
          usage.limit=settings.daily_limit;
          if(round&&settings.type==='skies'&&settings.game_round) round.best_score=settings.game_round.best_score;
          syncControls();
        }
      }
    },
    hide,
    isVisible() {return !panel.hidden;},
  };
}

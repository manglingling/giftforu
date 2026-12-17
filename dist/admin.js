import {cropPrize} from './prize-crop.js';
import {openEmojiPicker} from './emoji-picker.js';
import {isLibraryIcon, fallbackIcon} from './prize-icon.js';
import {copyScenes,copyPreview} from './copy-preview.js';
import {prizeRequestCard} from './collection-panels.js';
import {gameLibrary,gamePreviewUrl} from './game-library.js';
import {playerActivityPage,renderPlayerActivity} from './admin-activity.js';
import {createDesk, catalogTools, queueTools, gameTools} from './admin-desk.js';
import {escapeHtml as t, fillCopy, giftImage, loadCopy, PRIZE_GRADES, request, formLinks, useWorkspaceAlias, workspaceAlias, workspaceUrl} from './api.js';

const $=id=>document.getElementById(id);
const content=$('admin-content');
const login=$('admin-login');
const note=$('admin-note');
const work=$('admin-workspace');
const settings=Promise.all([fetch('./markets.json').then(res=>res.json()),loadCopy()]);
const linkedSection=new URLSearchParams(location.search).get('section');
let section=[...$('admin-nav').querySelectorAll('[data-page]')].some(el=>el.dataset.page===linkedSection)?linkedSection:'gifts';
let markets, groups, market='astral', selected='', scope='global', group='home';
let data, busy=false, filter='', showOverrides=false;
const drafts=new Map();
const defaultHistoryFilters={query:'',market:'',source:'',status:'',from_date:'',to_date:''};
let historyFilters={...defaultHistoryFilters}, historyPage=1, historyLoad=0, historyDailyEnd='';
const defaultActivityFilters={kind:'',market:'',game:'',query:'',from_date:'',to_date:''};
let activityFilters={...defaultActivityFilters}, activityPage=1, activityLoad=0, activityToday='';
let copyActive='',previewScene='home',previewMarket='astral',previewDevice='wide',previewRecord='held';
const copyIndex=new Map();
const batchLimit=300;
const batchGiftNumbers={stars:'兑换星砂',gold:'兑换金币',recycle_stars:'回收星砂',recycle_gold:'回收金币',stock:'库存数量',weight:'抽取权重'};
const numeric=[...Object.keys(batchGiftNumbers),'limit','active','price','exchange_enabled'];
const batchGiftFields=[...Object.keys(batchGiftNumbers),'grade','active','exchange_enabled'];
const giftFields=[...batchGiftFields,'name','icon','description','image'];
const cropped=new WeakMap();
const desk=createDesk({content,work,note,limit:batchLimit,updateAdminBatch,busy:()=>busy});
const giftDrafts=new Map();
const giftContext=new WeakMap();
const newKey=()=>section+':'+market;
const hasDrafts=()=>desk.hasDrafts()||[...drafts.values()].some(map=>map.size);
window.addEventListener('beforeunload',event=>{
  if(!hasDrafts())return;
  event.preventDefault();event.returnValue=true;
});
sessionStorage.removeItem('bazaar-admin');
if(location.hash) history.replaceState(null,'',location.pathname+location.search);

const option=(value,label,isSelected)=>'<option value="'+t(value)+'" '+(isSelected?'selected':'')+'>'+t(label)+'</option>';
const input=(name,label,value,{min=0,max=1000000}={})=>'<label>'+label+'<input name="'+name+'" type="number" min="'+min+'" max="'+max+'" value="'+t(value)+'" required></label>';
const grades=(value,all=false)=>(all?PRIZE_GRADES:['A','S']).map(g=>option(g,g+' 级',value===g)).join('');
const marketLabel=id=>data.copy.global?.[id+'Name']??markets[id].name;
const marketOptions=id=>Object.keys(markets).map(key=>option(key,marketLabel(key),key===id)).join('');
const mediaMarkup=(gift,size='')=>gift.image
  ? '<img class="gift-image '+size+'" alt="" src="'+giftImage(gift.image)+'">'
  : '<span aria-hidden="true">'+fallbackIcon(gift.icon)+'</span>';

function batchGiftEditor() {
  const numbers=Object.entries(batchGiftNumbers).map(([key,label])=>
    '<label>'+label+'<input type="number" name="'+key+'" min="0" max="1000000" step="1" placeholder="留空则保留"></label>'
  ).join('');
  return '<fieldset class="admin-batch-fields" data-batch-edit hidden disabled><legend>批量设置</legend>'+
    '<p>填写的值将应用到所有选中的奖品，留空的字段保留原值。填写 0 会将该项设为 0。</p>'+
    numbers+
    '<label>等级<select name="grade"><option value="">保留原值</option>'+grades('',true)+'</select></label>'+
    '<label>抽奖状态<select name="active"><option value="">保留原值</option><option value="1">上架</option><option value="0">下架</option></select></label>'+
    '<label>兑换状态<select name="exchange_enabled"><option value="">保留原值</option><option value="1">开放</option><option value="0">关闭</option></select></label></fieldset>';
}

function giftPage(exchange=false) {
  const gifts=data.gifts.filter(g=>g.market===market);
  const totals=Object.fromEntries(PRIZE_GRADES.map(grade=>[grade,0]));
  gifts.forEach(gift=>{if(gift.active&&gift.stock>0) totals[gift.grade]+=gift.weight;});
  const rows=gifts.map(gift=>{
    const percent=gift.active&&gift.stock>0&&totals[gift.grade]>0?(100*gift.weight/totals[gift.grade]).toFixed(1)+'%':'—';
    return `<tr class="${gift.id===selected?'active-gift':''}" data-grade="${gift.grade}">
      <td><input type="checkbox" class="batch-pick" data-admin-pick="gifts" value="${t(gift.id)}" aria-label="选择 ${t(gift.name)}"></td>
      <td><button type="button" class="gift-edit" data-edit="${t(gift.id)}" aria-pressed="${gift.id===selected}"><span class="admin-prize-icon">${mediaMarkup(gift)}</span><span>${t(gift.name)}</span></button>
        <small class="admin-gift-price${exchange?' desk-mobile-only':''}" data-jump="stars">兑换 ${gift.stars} 星砂 · ${gift.gold} 金币${gift.exchange_enabled?'':' · 已关闭'}</small>
        <small class="admin-gift-price" data-jump="recycle_stars">回收 ${gift.recycle_stars??100} 星砂 · ${gift.recycle_gold??60} 金币</small>
        ${exchange?'':`<small class="admin-gift-price desk-mobile-only" data-jump="weight">权重 ${gift.weight} · 同级 ${percent}</small>`}</td>
      <td data-jump="grade"><b class="desk-grade">${gift.grade}</b></td>
      <td class="${gift.stock===0?'desk-empty-stock':''}" data-jump="stock" title="编辑库存">${gift.stock}</td>
      <td data-jump="${exchange?'stars':'weight'}">${exchange?gift.stars+' · '+gift.gold:gift.weight+' · '+percent}</td>
      <td data-jump="${exchange?'exchange_enabled':'active'}"><span class="desk-state" data-on="${exchange?gift.exchange_enabled:gift.active}">${exchange?(gift.exchange_enabled?'开放':'关闭'):(gift.active?'上架':'下架')}</span></td>
    </tr>`;
  }).join('');
  return `<div class="admin-heading desk-title"><h2>${exchange?'兑换管理':'奖品管理'}</h2><label>集市 <select id="admin-market">${marketOptions(market)}</select></label>
    <button type="button" class="secondary" data-reload-desk>刷新</button>
    <button type="button" class="confirm" data-new>＋ 新增奖品</button></div>
    <div class="admin-gift-layout">
      <section class="admin-gift-list" aria-label="奖品列表">
        ${catalogTools(exchange)}
        <p>${exchange?'库存与抽奖共用。 <a href="#redemption-title">查看兑换记录 ↓</a>':'同级概率按抽奖权重计算。抽奖、兑换分别设置，删除会关闭两项。'}</p>
        ${gifts.length?`<form class="gift-form admin-batch" data-task="batch-gifts">
          <input type="hidden" name="market" value="${t(market)}"><span data-admin-count="gifts">已选 0 件</span>
          <label><select name="action" aria-label="批量操作" required><option value="">批量操作</option><option value="edit">批量修改</option>${exchange?'<option value="exchange-on">开放兑换</option><option value="exchange-off">关闭兑换</option>':'<option value="on">抽奖上架</option><option value="off">抽奖下架</option><option value="remove">从奖池删除</option>'}</select></label>
          <button type="button" class="secondary" data-uncheck="gifts">取消选择</button>
          ${batchGiftEditor()}<button type="submit" class="confirm" disabled>执行</button>
        </form>`:''}
        <div class="table-scroll"><table><thead><tr><th><input type="checkbox" class="batch-pick" data-admin-all="gifts" aria-label="全选筛选结果" ${gifts.length?'':'disabled'}></th><th>奖品</th><th>等级</th><th>库存</th><th>${exchange?'星砂 · 金币':'权重 · 同级概率'}</th><th>${exchange?'兑换':'抽奖'}</th></tr></thead><tbody>${rows}</tbody></table><div data-no-results hidden>没有符合条件的奖品</div></div>
      </section>
      <section class="admin-gift-editor" aria-labelledby="gift-editor-title">${giftEditor(exchange)}</section></div>`;
}

function giftEditor(exchange) {
  const working=giftDrafts.get(selected||newKey())?.values||data.gifts.find(g=>g.market===market&&g.id===selected)||{id:'',name:'',icon:'✦',grade:'C',stock:0,
    weight:exchange?0:10,stars:exchange?105:0,gold:exchange?60:0,active:Number(!exchange),exchange_enabled:Number(exchange)};
  const libraryChoice=isLibraryIcon(working.icon);
  return `<div class="admin-heading"><h3 id="gift-editor-title">${working.id?'编辑奖品':exchange?'新增兑换奖品':'新增奖品'}</h3>
      <button type="button" class="secondary" data-back-list>返回列表</button>
      <div class="desk-step"><button type="button" data-step="-1" aria-label="上一件">‹</button><span data-position></span><button type="button" data-step="1" aria-label="下一件">›</button></div></div>
    <form class="gift-form admin-fields admin-card" data-task="gift" id="desk-editor">
      <input type="hidden" name="id" value="${t(working.id)}"><input type="hidden" name="market" value="${t(market)}">
      <input type="hidden" name="image" value="${t(working.image)}">
      <label>奖品名称<input name="name" maxlength="80" value="${t(working.name)}" required></label>
      <div class="admin-icon-field">
        <label for="gift-icon">备用图标或 Emoji</label>
        <div class="admin-icon-control">
          <span class="admin-icon-preview" aria-hidden="true" data-icon-preview>${fallbackIcon(working.icon)}</span>
          <input type="hidden" name="icon" value="${t(working.icon)}">
          <input id="gift-icon" data-manual-icon maxlength="24" value="${libraryChoice?'':t(working.icon)}" placeholder="${libraryChoice?'已选库内图标':'输入符号或 Emoji'}" spellcheck="false" ${libraryChoice?'':'required'}>
          <button type="button" class="secondary" data-pick-emoji aria-haspopup="dialog">选图标</button>
        </div>
      </div>
      <label>等级<select name="grade">${grades(working.grade,true)}</select></label>
      ${input('weight','抽取权重',working.weight)}${input('stock','可用库存',working.stock)}
      <fieldset class="admin-gift-prices admin-wide">
        <legend>兑换价格与回收金额</legend>
        ${input('stars','兑换星砂',working.stars)}${input('gold','兑换金币',working.gold)}
        ${input('recycle_stars','回收星砂',working.recycle_stars??100)}${input('recycle_gold','回收金币',working.recycle_gold??60)}
        <small>开放兑换时，至少一种货币的价格需大于 0，且兑换与回收金额要有差额。兑换来的礼物回收时，各币种以实付金额为上限，至少保留 1 点差额。</small>
      </fieldset>
      <label>抽奖状态<select name="active">${option(1,'上架',working.active===1)+option(0,'下架',working.active===0)}</select></label>
      <label>兑换状态<select name="exchange_enabled">${option(1,'开放',working.exchange_enabled===1)+option(0,'关闭',working.exchange_enabled===0)}</select></label>
      <label class="admin-wide">奖品说明<textarea name="description" rows="3" maxlength="500">${t(working.description)}</textarea></label>
      <div class="admin-wide admin-media">
        <div class="admin-media-preview">${mediaMarkup(working)}</div>
        <label>奖品图片 · 支持拖入或粘贴<input type="file" name="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp,image/avif"><small data-crop-info>最长边 640 像素，自动压缩到 256 KB 以内</small></label>
        <button type="button" class="secondary" data-clear-image>移除图片</button>
      </div>
    </form>
    <div class="desk-editor-actions">
      <button type="button" class="secondary" data-revert>还原</button>
      ${working.id?'<button type="button" class="secondary" data-duplicate>复制新增</button>':''}
      <button type="submit" form="desk-editor" class="confirm" title="Ctrl / ⌘ + S">保存奖品</button>
      ${working.id?'<button type="submit" form="desk-editor" class="secondary" data-save-next>保存并下一件</button>':''}
    </div>`;
}

const exchangeStatus={held:'在背包',pending:'待发货',recycled:'已回收',shipped:'已发货'};
const itemSources={draw:'抽奖获得',exchange:'兑换获得'};
const historyDate=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Shanghai'});
const historyNumber=new Intl.NumberFormat('zh-CN');

function itemHistoryPage() {
  const {query,market,source,status,from_date,to_date}=historyFilters;
  return `<div class="admin-heading"><h2>主角奖品记录</h2><button type="button" class="secondary" data-history-refresh>刷新</button></div>
    ${data.account?`<p class="admin-history-owner">玩家昵称 · ${t(data.account.name)}</p>`:''}
    <div class="admin-history-overview">
      <section aria-labelledby="history-daily-title">
        <div class="admin-history-overview-head"><div><h3 id="history-daily-title">每日抽奖次数</h3>
        <small>北京时间 · 全部集市 · 十连计 10 次</small></div>
        <label class="gift-form admin-history-daily-date"><span>截至日期</span><input type="date" data-history-daily-end value="${t(historyDailyEnd)}"></label></div>
        <div class="admin-history-daily" data-history-daily></div>
        <p class="admin-history-chart-hint">点选日期查看当天抽到的奖品。</p>
      </section>
      <section aria-labelledby="history-pity-title">
        <div class="admin-history-overview-head"><h3 id="history-pity-title">当前保底进度</h3></div>
        <div class="admin-history-pity" data-history-pity></div>
      </section>
    </div>
    <div class="desk-ranges"><button type="button" class="secondary" data-days="1">今天</button><button type="button" class="secondary" data-days="7">近 7 天</button><button type="button" class="secondary" data-days="30">近 30 天</button><button type="button" class="secondary" data-days="0">清除筛选</button></div>
    <form class="gift-form admin-history-filters" data-history-filters>
      <label>奖品名称<input type="search" name="query" placeholder="搜索奖品" maxlength="80" value="${t(query)}"></label>
      <label>集市<select name="market">${option('','全部集市',!market)+marketOptions(market)}</select></label>
      <label>获得方式<select name="source">${option('','全部来源',!source)+Object.entries(itemSources).map(([id,label])=>option(id,label,id===source)).join('')}</select></label>
      <label>处理状态<select name="status">${option('','全部状态',!status)+Object.entries(exchangeStatus).map(([id,label])=>option(id,label,id===status)).join('')}</select></label>
      <label>起始日期<input type="date" name="from_date" value="${t(from_date)}"></label>
      <label>结束日期<input type="date" name="to_date" value="${t(to_date)}"></label>
      <button type="submit" class="confirm">查询</button>
    </form>
    <p class="admin-history-summary" data-history-summary role="status"></p>
    <div data-history-results></div>`;
}

function renderHistoryOverview(days,end,progress) {
  content.querySelector('[data-history-daily-end]').value=end;
  const scale=Math.max(1,...days.map(day=>day.count));
  content.querySelector('[data-history-daily]').innerHTML=days.map(({day,count})=>{
    const active=historyFilters.from_date===day&&historyFilters.to_date===day&&historyFilters.source==='draw';
    const label=`${day}，${historyNumber.format(count)} 次抽奖，查看奖品`;
    return `<button type="button" data-history-day="${t(day)}" aria-label="${t(label)}" aria-pressed="${active}">
      <time datetime="${t(day)}">${t(day.slice(5))}</time><progress max="${scale}" value="${count}" aria-hidden="true"></progress>
      <strong>${historyNumber.format(count)} 次</strong></button>`;
  }).join('');
  const byMarket=new Map(progress.map(row=>[row.market,row]));
  content.querySelector('[data-history-pity]').innerHTML=data.account?Object.keys(markets).map(id=>{
    const row=byMarket.get(id);
    if(!row) return '';
    const {grade,goal,progress,total}=row;
    const name=marketLabel(id);
    return `<article data-pity-market="${t(id)}" data-grade="${t(grade)}">
      <header><strong>${t(name)}</strong><span>${t(grade)} 级 · <b>${historyNumber.format(progress)} / ${historyNumber.format(goal)}</b></span></header>
      <progress max="${goal}" value="${Math.min(goal,progress)}" aria-label="${t(name)}保底进度"></progress>
      <footer><small>距触发 ${historyNumber.format(Math.max(1,goal-progress))} 抽</small><small>累计 ${historyNumber.format(total)} 抽</small></footer>
    </article>`;
  }).join(''):'<p>本组尚未设置主角账号。</p>';
}

function historyTime(stamp) {
  const date=new Date(stamp.replace(' ','T')+'Z');
  return Number.isNaN(date.valueOf())?'':`<time datetime="${date.toISOString()}">${t(historyDate.format(date))}</time>`;
}

function historyAmount(stars,gold) {
  return stars==null||gold==null?'历史记录未保存金额':`${historyNumber.format(stars)} 星砂 · ${historyNumber.format(gold)} 金币`;
}

function itemHistoryCard(item) {
  return `<article class="admin-history-card">
    <header><span class="admin-prize-icon">${mediaMarkup(item)}</span>
      <div><h3>${t(item.name)}</h3><small>${t(marketLabel(item.market))} · ${t(item.grade)} 级 · ${t(itemSources[item.source])}</small></div>
      <span class="admin-history-state" data-status="${t(item.status)}">${t(exchangeStatus[item.status])}</span></header>
    ${item.description?`<p class="admin-history-description">${t(item.description)}</p>`:''}
    <dl>
      <div><dt>${item.source==='draw'?'抽奖时间':'兑换时间'}</dt><dd>${historyTime(item.created)}</dd></div>
      ${item.status!=='held'||item.changed!==item.created?`<div><dt>状态更新时间</dt><dd>${historyTime(item.changed)}</dd></div>`:''}
      ${item.source==='exchange'?`<div><dt>兑换支出</dt><dd>${historyAmount(item.exchange_stars,item.exchange_gold)}</dd></div>`:''}
      ${item.status==='recycled'?`<div class="admin-history-refund"><dt>回收返还</dt><dd>${historyAmount(item.recycle_stars,item.recycle_gold)}</dd></div>`:''}
    </dl></article>`;
}

async function loadItemHistory() {
  const results=content.querySelector('[data-history-results]');
  const summary=content.querySelector('[data-history-summary]');
  const load=++historyLoad;
  const isCurrent=()=>load===historyLoad&&results.isConnected;
  results.setAttribute('aria-busy','true');
  results.replaceChildren();
  summary.textContent='正在读取奖品记录…';
  try {
    const {items,count,page,pages,daily_draws,daily_end,pity_progress}=await request('admin/item-history','',{
      ...historyFilters,page:historyPage,daily_end:historyDailyEnd
    });
    if(!isCurrent()) return;
    renderHistoryOverview(daily_draws,daily_end,pity_progress);
    historyPage=page;
    summary.textContent=count?`共 ${historyNumber.format(count)} 条${pages>1?` · 第 ${page} / ${pages} 页`:''}`:'没有符合条件的奖品记录。';
    if(items.length) results.innerHTML=`<div class="admin-history-grid">${items.map(itemHistoryCard).join('')}</div>`+
      (pages>1?`<nav class="admin-history-pagination" aria-label="奖品记录分页">
        <button type="button" class="secondary" data-history-page="${page-1}" ${page===1?'disabled':''}>上一页</button>
        <button type="button" class="secondary" data-history-page="${page+1}" ${page===pages?'disabled':''}>下一页</button>
      </nav>`:'');
  } catch(error) {
    if(!isCurrent()) return;
    if(error.status===401) signedOut(error.message);
    else summary.textContent=error.message;
  } finally {
    if(isCurrent()) results.removeAttribute('aria-busy');
  }
}

function prizeRequestsPage() {
  const statuses={pending:'待审批',approved:'已批准',rejected:'已驳回'};
  const requests=[...data.prize_requests].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));
  const cards=requests.map(item=>prizeRequestCard(item,{
    market:marketLabel(item.market),status:statuses[item.status],replyLabel:'管理员回复',
    actions:item.status==='pending'?`<form class="gift-form prize-request-review" data-task="prize-review">
      <input type="hidden" name="id" value="${t(item.id)}">
      <label>回复主角（选填）<textarea name="reply" maxlength="500" rows="2"></textarea></label>
      <div class="form-actions"><button type="submit" class="secondary" value="rejected">驳回</button>
      <button type="submit" class="confirm" value="approved">批准</button></div>
      </form>`:''
  })).join('');
  return `<div class="admin-heading"><h2>奖品申请</h2><button type="button" class="secondary" data-request-reload>刷新申请</button></div>
    <p class="admin-request-intro">审批结果会显示给本组主角。新增奖品仍在「奖品管理」中操作。</p>
    ${requests.length?queueTools('requests'):''}
    <div class="prize-request-list">${cards||'<p>本组暂无奖品申请。</p>'}</div>`;
}

function exchangePage() {
  const clock=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short'});
  const rows=data.redemptions.map(item=>{
    const when=clock.format(new Date(item.created.replace(' ','T')+'Z'));
    const cost=item.exchange_stars==null?'—':`${item.exchange_stars} 星砂 · ${item.exchange_gold} 金币`;
    const action=item.status==='pending'?`<button class="secondary" type="button" data-ship-item="${t(item.id)}">处理发货</button>`
      :item.status==='shipped'?`${t(item.carrier)} · ${t(item.tracking)}`:'—';
    return `<tr><td><span class="admin-prize-icon">${mediaMarkup(item)}</span> ${t(item.name)}</td><td>${t(marketLabel(item.market))}</td><td>${t(when)}</td>
      <td>${t(cost)}</td><td>${exchangeStatus[item.status]}</td><td>${action}</td></tr>`;
  }).join('');
  return giftPage(true)+`<section class="admin-card" aria-labelledby="redemption-title">
    <h3 id="redemption-title">兑换记录</h3>
    ${rows?`<div class="table-scroll"><table><thead><tr><th>奖品</th><th>集市</th><th>兑换时间</th><th>实扣金额</th><th>状态</th><th>发货</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p>本组暂无兑换记录。</p>'}
  </section>`;
}

function gamesPage() {
  const enabled=Boolean(data.games_enabled);
  const activeGames=data.maze_active?[{...data.maze_active,game:'maze'},...(data.market_games_active??[])]:data.market_games_active??[];
  return `<div class="admin-heading"><h2>小游戏管理</h2><button type="button" class="secondary" data-page="activity">查看主角活动</button></div>
    <form class="gift-form admin-card admin-games" data-task="games">
      <div class="admin-game-settings">
      <label>小游戏入口<select name="games_enabled">${option(0,'关闭',!enabled)+option(1,'开启',enabled)}</select></label>
      ${gameTools()}
      </div>
      <p>每日次数填 0 表示不限。可直接选择排位或用箭头微调。保存后从主角下一局开始生效。</p>
      <div class="admin-game-rules">${data.game_rules.map((rule,index)=>gameRuleCard(rule,index,data.game_rules.length)).join('')}</div>
      <div class="form-actions"><button type="submit" class="confirm">保存小游戏设置</button></div>
    </form>
    <section class="admin-card">
      <h3>主角进行中的游戏</h3>
      ${activeGames.length?activeGames.map(game=>`<form class="gift-form admin-fields" data-task="${game.game==='maze'?'maze-end':'game-end'}" data-started-day="${t(game.started_day)}">
        <p><strong>${t(gameLibrary[game.game].name)}</strong> · ${game.started_day?'开局于 '+t(game.started_day):'旧局缺少开局日期'}</p>
        <input type="hidden" name="game" value="${t(game.game)}"><input type="hidden" name="id" value="${t(game.id)}">
        <div class="form-actions"><button type="submit" class="secondary">结束本局</button></div>
      </form>`).join(''):'<p>主角当前没有进行中的游戏。</p>'}
    </section>`;
}

function pityPage() {
  return `<h2>集市规则</h2>
    <p>每个集市可单独设置。更换保底等级会重置该集市当前保底计数。</p><div class="admin-card-grid admin-market-rules">${Object.entries(data.pity).map(([id,pity])=>pityCard(id,pity)).join('')}</div>
    <h2 class="admin-odds-title">各等级抽取概率</h2>
    <p>四级概率合计必须为 100%。缺货等级会跳过，其余等级按比例抽取。保底触发时会按保底规则发奖。</p>
    <div class="admin-card-grid admin-market-rules">${Object.entries(data.odds).map(([id,rates])=>oddsCard(id,rates)).join('')}</div>`;
}

function gameRuleCard(rule,index,total) {
  const {game,reward,daily_limit:limit}=rule;
  const title=gameLibrary[game].name;
  const difficulty=Object.entries(data.game_difficulty_fields[game]).map(([key,field])=>`
    <label>${t(field.label)}
      <input type="number" data-difficulty-field="${t(key)}" min="${field.min}" max="${field.max}"
        value="${t(rule.difficulty[key])}" required>
    </label>`).join('');
  return `<fieldset class="admin-game-rule" data-game-rule="${t(game)}">
    <legend>${t(title)}</legend>
    <div class="admin-game-rule-fields">
      <label class="admin-game-toggle"><input type="checkbox" data-rule-enabled ${rule.enabled?'checked':''}>允许游玩</label>
      ${game==='skies'?'<span>只奖励破纪录的分数差</span>':input('reward_'+game,'星砂奖励',reward)}
      ${input('limit_'+game,'每日次数',limit,{max:10000})}
      <small>今日开局 ${historyNumber.format(rule.started_today??rule.used??0)} 局 · 计次 ${historyNumber.format(rule.used??0)} 局
        · 通关 ${historyNumber.format(rule.finished_today??rule.done??0)} 局${rule.active?' · 进行中':''}</small>
      <div class="admin-game-order">
        <button class="secondary" type="button" data-game-move="up" aria-label="上移${t(title)}" ${index===0?'disabled':''}>↑</button>
        <button class="secondary" type="button" data-game-move="down" aria-label="下移${t(title)}" ${index===total-1?'disabled':''}>↓</button>
      </div>
    </div>
    ${game==='skies'?`<div class="admin-skies-best">
      <span>历史最高 <strong data-skies-best>${historyNumber.format(rule.round?.best_score??0)}</strong> 分</span>
      <button class="secondary" type="button" data-reset-skies-best ${rule.round?.best_score?'':'disabled'}>重置历史最高分</button>
      <small role="status">仅重置本组主角的纪录，不扣回已获得的星砂。</small>
    </div>`:''}
    <div class="admin-game-difficulty" role="group" aria-label="${t(title)}的难度">
      <strong>难度</strong>
      <div>${difficulty}</div>
      <button type="button" class="secondary" data-game-preview>按当前难度试玩</button>
    </div>
  </fieldset>`;
}

function gameDifficultyDraft(row) {
  return Object.fromEntries(Array.from(row.querySelectorAll('[data-difficulty-field]'),
    field=>[field.dataset.difficultyField,field.valueAsNumber]));
}

function pityCard(id,pity) {
  return `<form class="gift-form admin-fields admin-card" data-task="pity">
    <h3>${t(marketLabel(id))}</h3><input type="hidden" name="market" value="${t(id)}">
    <label>保底等级<select name="grade">${grades(pity.grade)}</select></label>
    ${input('limit','保底次数',pity.limit,{min:1,max:9999})}${input('price','单掷星砂消耗',pity.price,{max:100000})}
    <button type="submit" class="confirm">保存规则</button>
  </form>`;
}

function oddsCard(id,rates) {
  const fields=PRIZE_GRADES.map(grade=>`<label>${grade} 级概率（%）
    <input name="${grade}" type="number" min="0" max="100" step="0.01" value="${rates[grade]/100}" required>
  </label>`).join('');
  return `<form class="gift-form admin-fields admin-card" data-task="odds">
    <h3>${t(marketLabel(id))}</h3><input type="hidden" name="market" value="${t(id)}">
    ${fields}<div class="desk-meter" aria-hidden="true">${PRIZE_GRADES.map(g=>`<i data-grade="${g}"></i>`).join('')}</div>
    <p data-odds-total>合计 100%</p>
    <button type="button" class="secondary" data-balance>补齐 C 级</button><button type="submit" class="confirm">保存概率</button>
  </form>`;
}

function accountPage() {
  const account=data.account;
  return `<h2>账号与余额</h2><div class="admin-card-grid">
    ${account?`<form class="gift-form admin-fields admin-card" data-task="nickname"><h3>主角昵称</h3>
      <label>显示昵称<input name="name" maxlength="48" value="${t(account.name)}" required></label>
      <button type="submit" class="confirm">保存昵称</button>
    </form>`:''}
    <form class="gift-form admin-fields admin-card" data-task="account" method="post">
      <h3>主角账号</h3>
      <label>主角账号<input name="username" autocomplete="username" value="${t(account?.username)}" required></label>
      <label>主角新密码<input type="password" name="password" autocomplete="new-password" required></label>
      <button type="submit" class="confirm">保存主角账号</button><p>修改后，主角需重新登录。</p>
    </form>
    ${account?creditCard(account):''}
    <form class="gift-form admin-fields admin-card" data-task="credentials" method="post">
      <h3>管理员账号</h3>
      <label>管理员账号<input name="username" autocomplete="username" value="${t(data.operator)}" required></label>
      <label>当前密码<input type="password" name="current" autocomplete="current-password" required></label>
      <label>管理员新密码<input type="password" name="password" autocomplete="new-password" required></label>
      <button type="submit" class="confirm">更新管理员账号</button><p>修改后，所有后台会话将结束。</p>
    </form></div>
    ${account?`<section class="admin-card admin-danger" aria-labelledby="reset-title">
      <h2 id="reset-title">重置本组主角</h2>
      <p>两种操作都会将星砂和金币归零，清除奖品、小游戏及主角活动记录，并让主角回到各集市的起点。</p>
      <div class="admin-card-grid">
        ${resetCard('keep','重置主角，保留奖池','当前奖品、库存、图片和抽取权重全部保留。')}
        ${resetCard('defaults','重置主角，恢复默认奖池','各集市恢复默认奖品、库存、图片和奖品权重，自定义奖品从奖池移除。')}
      </div>
    </section>`:''}`;
}

function resetCard(mode,title,description) {
  return `<form class="gift-form admin-card" data-task="reset" method="post">
    <h3>${title}</h3><p>${description}</p>
    <input type="hidden" name="mode" value="${mode}">
    <label>输入「重置」确认<input name="confirm" pattern="重置" maxlength="2" required autocomplete="off"></label>
    <button type="submit" class="confirm">${title}</button>
  </form>`;
}

function creditCard(account) {
  return `<form class="gift-form admin-fields admin-card" data-task="credit">
    <h3>发放星砂或金币</h3><p>当前余额 ${account.stars} 星砂 · ${account.gold} 金币</p>
    ${input('stars','增加星砂',0)}${input('gold','增加金币',0)}
    <button type="submit" class="confirm">发放</button>
  </form>`;
}

function linksPage() {
  const fields=Array.from({length:4},(_,i)=>`<label>链接 ${i+1}<input name="link" maxlength="64" pattern="[a-zA-Z0-9_\\-]+" value="${t(data.links[i])}" autocapitalize="off" spellcheck="false" ${i===0?'required':''}></label>`).join('');
  return `<h2>访问链接</h2><p>每组可设置 1 至 4 个 js 值。所有链接进入同一个集市并共用本组数据。修改后，原值会停止使用。</p>
    <div class="admin-link-list">${data.links.map(alias=>`<div><strong>${t(alias)}</strong>
      <a href="${workspaceUrl(alias)}" target="_blank" rel="noopener">玩家链接</a><button type="button" class="secondary" data-clip="link">复制玩家链接</button>
      <a href="${workspaceUrl(alias,true)}" target="_blank" rel="noopener">后台链接</a><button type="button" class="secondary" data-clip="link">复制后台链接</button></div>`).join('')}</div>
    <form class="gift-form admin-fields admin-card" data-task="links" method="post">${fields}
      <button type="submit" class="confirm">保存链接</button>
    </form>`;
}

function labelWorkspace(workspace) {
  const name=$('admin-tenant');
  name.textContent=workspace.label;
  name.hidden=false;
  $('admin-player-link').href=workspaceUrl(workspaceAlias);
}

function shippingPage() {
  const shipping=data.shipping;
  const title='<div class="admin-heading"><h2>发货管理</h2><button type="button" class="secondary" data-reload-desk>刷新</button></div>';
  if(!shipping.length) return title+'<p>当前没有发货申请。</p>';
  const pending=shipping.some(item=>item.status==='pending');
  return title+queueTools('shipping')+`
    ${pending?`<form class="gift-form admin-batch admin-card" data-task="batch-shipped">
      <label class="admin-batch-check"><input type="checkbox" class="batch-pick" data-admin-all="shipping">全选筛选内待发货</label>
      <span data-admin-count="shipping">已选 0 件</span>
      <label>同包快递公司<input name="carrier" maxlength="60" required></label>
      <label>同包运单号<input name="tracking" maxlength="100" required></label>
      <button type="submit" class="confirm" disabled>批量标记已发货</button>
      <p>同一收件地址的礼物可以合并为一个包裹。</p>
    </form>`:''}
    <div class="admin-card-grid">${shipping.map(item=>{
      const waiting=item.status==='pending';
      return `<article class="admin-card shipment" data-shipment="${t(item.id)}">
        <h3>${waiting?`<input type="checkbox" class="batch-pick" data-admin-pick="shipping" value="${t(item.id)}" aria-label="选择 ${t(item.name)}">`:''}<span class="admin-prize-icon">${mediaMarkup(item)}</span> ${t(item.name)} · ${waiting?'待发货':'已发货'}</h3>
        <p>${t(item.player_name)} · ${t(marketLabel(item.market))}${item.source==='exchange'?' · 兑换奖品':''}</p>${waiting?shipmentForm(item):`<p>${t(item.carrier)} · ${t(item.tracking)}</p><button type="button" class="secondary" data-clip="tracking">复制运单号</button>`}</article>`;
    }).join('')}</div>`;
}

function shipmentForm(item) {
  return `<p>${t(item.recipient)} · ${t(item.phone)}</p><p>${t(item.address)}</p>
    <div class="desk-ranges"><button type="button" class="secondary" data-clip="address">复制收件信息</button>
    <button type="button" class="secondary" data-pack>选中同收件信息</button></div>
    <form class="gift-form admin-fields" data-task="shipped">
      <input type="hidden" name="item" value="${t(item.id)}">
      <label>快递公司<input name="carrier" maxlength="60" required></label>
      <label>运单号<input name="tracking" maxlength="100" required></label>
      <button type="submit" class="confirm">标记已发货</button>
    </form>`;
}

const ownCopy=key=>data.copy[scope]?.[key];
const inheritedCopy=(key,value)=>scope==='global'?value:data.copy.global?.[key]??value;
function draft() {
  if(!drafts.has(scope)) drafts.set(scope,new Map());
  return drafts.get(scope);
}
function fieldValue(key,value) {
  return (draft().has(key)?draft().get(key):ownCopy(key))??inheritedCopy(key,value);
}
function previewConfig() {
  const theme=scope==='global'?previewMarket:scope;
  const readMarket=(id,suffix)=>{
    const key=id+suffix;
    const value=copyIndex.get(key).value;
    return scope==='global'?fieldValue(key,value):data.copy.global?.[key]??value;
  };
  const pity=data.pity[theme]??markets[theme].pity;
  const samples={market:readMarket(theme,'Name'),mark:readMarket(theme,'Mark'),grade:pity.grade,
    cost:String(pity.price??160),count:'12',limit:String(pity.limit),next:'近景',current:'全景',
    stars:'260',gold:'85',stock:'8',index:'2',total:'10',die:'6',name:'星辉礼盒',
    carrier:'顺丰',tracking:'123456',date:'12月1日 19:30'};
  return {theme,pity,readMarket,samples};
}

function renderCopyDemo() {
  const stage=$('copy-demo');
  if(!stage) return;
  const {theme,pity,readMarket,samples}=previewConfig();
  const text=(key,fields={})=>{
    const entry=copyIndex.get(key);
    const value=entry?fieldValue(key,entry.value):key;
    return t(fillCopy(value,{...samples,...fields}));
  };
  stage.dataset.scene=theme;
  stage.dataset.device=previewDevice;
  stage.dataset.preview=previewScene;
  const gifts=data.gifts.filter(gift=>gift.market===theme&&gift.active&&gift.stock>0&&gift.weight>0);
  stage.innerHTML=copyPreview(previewScene,{copy:text,market:theme,marketName:id=>readMarket(id,'Name'),
    marketMark:id=>readMarket(id,'Mark'),marketIds:Object.keys(markets),gifts,pity,art:mediaMarkup,
    gradeName:grade=>fillCopy(fieldValue('grade'+grade,copyIndex.get('grade'+grade).value)),
    record:previewRecord,selected:copyActive,canEdit:key=>scope==='global'||copyIndex.get(key)?.group!=='markets'});
  content.querySelectorAll('[data-copy-scene]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.copyScene===previewScene)));
  content.querySelectorAll('[data-preview-device]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.previewDevice===previewDevice)));
  $('copy-record-demo').hidden=previewScene!=='records';
}

function copyPage() {
  const available=Object.entries(groups).filter(([id])=>scope==='global'||id!=='markets');
  if(!available.some(([id])=>id===group)) group='home';
  const stages=Object.entries(copyScenes).map(([id,[label]])=>
    `<button type="button" data-copy-scene="${id}" aria-pressed="${id===previewScene}">${t(label)}</button>`).join('');
  const theme=scope==='global'?previewMarket:scope;
  return `<div class="admin-heading copy-heading"><div><h2>页面文案</h2><p>点预览中的文字即可编辑，保存后对所选范围生效。</p></div>
    <label>生效范围 <select id="copy-scope">${option('global','所有集市',scope==='global')+marketOptions(scope)}</select></label></div>
    <div class="copy-studio">
      <section class="copy-visual" aria-label="玩家页面预览">
        <nav class="record-tabs copy-scene-tabs" aria-label="切换预览页面">${stages}</nav>
        <div class="copy-preview-tools">
          <label>预览集市 <select id="copy-preview-market" ${scope==='global'?'':'disabled'}>${marketOptions(theme)}</select></label>
          <label id="copy-record-demo" ${previewScene==='records'?'':'hidden'}>预览记录 <select id="copy-preview-record">${Object.entries({held:'背包',exchange:'兑换',recycled:'已回收',shipped:'已发货'}).map(([id,label])=>option(id,label,id===previewRecord)).join('')}</select></label>
          <div class="record-tabs copy-device" aria-label="预览尺寸"><button type="button" data-preview-device="wide">宽屏</button><button type="button" data-preview-device="phone">手机</button></div>
        </div>
        <div class="copy-demo-frame"><div class="copy-demo-stage" id="copy-demo"></div></div>
      </section>
      <form class="gift-form copy-edit-pane" data-task="copy">
        <div class="copy-filters"><label>查找文案 <input id="copy-search" type="search" placeholder="例：开奖、登录、发货" value="${t(filter)}"></label>
          <label>分类 <select id="copy-group">${available.map(([id,[label]])=>option(id,label,id===group)).join('')}</select></label>
          <label class="copy-checkbox"><input id="copy-overrides" type="checkbox" ${showOverrides?'checked':''}>仅看覆盖项</label>
        </div>
        <div class="copy-field-picker" id="copy-field-picker" aria-label="可编辑文案"></div>
        <div id="copy-fields"></div>
        <div class="copy-submit"><span id="copy-count" role="status"></span><button type="submit" class="confirm">保存文案</button></div>
      </form>
    </div>`;
}

function isCopyOverride(key) {
  return draft().has(key)?draft().get(key)!=null:ownCopy(key)!=null;
}

function copyFields() {
  const q=filter.trim().toLowerCase();
  const visible=[...copyIndex].filter(([key,entry])=>(scope==='global'||entry.group!=='markets')&&
    (q||showOverrides||entry.group===group)&&(!showOverrides||isCopyOverride(key))&&
    (!q||[key,entry.title,entry.value,fieldValue(key,entry.value)].some(value=>value.toLowerCase().includes(q))));
  if(!visible.some(([key])=>key===copyActive)) copyActive=visible[0]?.[0]??'';
  $('copy-field-picker').innerHTML=visible.map(([key,entry])=>`<button type="button" data-copy-select="${key}" aria-pressed="${key===copyActive}">${t(entry.title)}${draft().has(key)?'<span aria-label="待保存"> •</span>':''}</button>`).join('');
  const picker=$('copy-field-picker');
  const selected=picker.querySelector('[aria-pressed=true]');
  if(selected) {
    const view=picker.getBoundingClientRect();
    const row=selected.getBoundingClientRect();
    if(row.bottom>view.bottom) picker.scrollTop+=row.bottom-view.bottom;
    if(row.top<view.top) picker.scrollTop-=view.top-row.top;
  }
  const entry=copyIndex.get(copyActive);
  if(entry) {
    const {title,value,label}=entry;
    const current=fieldValue(copyActive,value);
    const variables=[...new Set(value.match(/\{[a-z]+\}/g)||[])];
    const inherited=scope==='global'?'使用默认文案':'继承全局文案';
    $('copy-fields').innerHTML=`<section class="admin-card copy-field" data-copy-field="${copyActive}">
      <div class="copy-editor-title"><div><small>${t(label)}</small><strong>${t(title)}</strong></div><span data-copy-origin>${isCopyOverride(copyActive)?'自定义文案':inherited}</span></div>
      <label><textarea aria-label="${t(title)}" data-copy-key="${copyActive}" rows="${current.length>50?4:2}" maxlength="${entry.group==='markets'?120:800}" required>${t(current)}</textarea></label>
      ${variables.length?'<div class="copy-variables">可插入变量 '+variables.map(variable=>'<button type="button" class="secondary" data-copy-insert="'+t(variable)+'">'+t(variable)+'</button>').join('')+'</div>':''}
      <div class="copy-field-footer"><small data-copy-preview>预览 · ${t(fillCopy(current,previewConfig().samples))}</small><button type="button" class="secondary" data-copy-reset="${copyActive}" ${isCopyOverride(copyActive)?'':'disabled'}>恢复${scope==='global'?'默认':'继承'}</button></div>
    </section>`;
  } else $('copy-fields').innerHTML='<p class="copy-no-fields">没有匹配的文案。</p>';
  draftCount();
  renderCopyDemo();
}

function selectCopyField(key,fromPreview=false) {
  const entry=copyIndex.get(key);
  if(!entry||(scope!=='global'&&entry.group==='markets')) return;
  copyActive=key;
  if(fromPreview) {
    group=entry.group;
    filter='';
    showOverrides=false;
    $('copy-group').value=group;
    $('copy-search').value='';
    $('copy-overrides').checked=false;
  }
  copyFields();
  if(fromPreview) content.querySelector('[data-copy-key]')?.focus();
}

function draftCount() {
  $('copy-count').textContent=draft().size?draft().size+' 项待保存':'当前范围已保存';
  content.querySelector('.copy-submit button').disabled=!draft().size;
}

function selectedChecks(group) {
  return desk.visibleChecks(group).filter(check=>check.checked);
}

function updateAdminBatch(group) {
  const checks=desk.visibleChecks(group);
  const total=checks.filter(check=>check.checked).length;
  const all=content.querySelector('[data-admin-all="'+group+'"]');
  const count=content.querySelector('[data-admin-count="'+group+'"]');
  if(!all||!count) return;
  all.disabled=!checks.length;
  all.checked=total>0&&total===Math.min(batchLimit,checks.length);
  all.indeterminate=total>0&&!all.checked;
  count.textContent='已选 '+total+' 件'+(total===batchLimit?'（上限）':'');
  const form=count.closest('form');
  if(group==='gifts') {
    const action=form.elements.action.value;
    const editor=form.querySelector('[data-batch-edit]');
    editor.hidden=editor.disabled=action!=='edit';
    const hasChanges=batchGiftFields.some(key=>form.elements[key].value!=='');
    form.querySelector('.confirm').disabled=!total||!action||(action==='edit'&&!hasChanges);
  } else {
    const mixed=desk.mixedDelivery(checks.filter(check=>check.checked));
    form.querySelector('.confirm').disabled=!total||mixed;
    form.querySelector('p').textContent=mixed?'收件信息不同，请按同一收件人、电话和地址分别发货。':'同一收件地址的礼物可以合并为一个包裹。';
  }
  for(const check of checks) check.disabled=total>=batchLimit&&!check.checked;
}

function paintFallbackIcon(form) {
  const markup=fallbackIcon(form.elements.icon.value);
  form.querySelector('[data-icon-preview]').innerHTML=markup;
  if(!form.elements.image.value&&!cropped.has(form)) {
    form.querySelector('.admin-media-preview').innerHTML=markup;
  }
}

function clearCrop(form) {
  const previous=cropped.get(form);
  if(previous) URL.revokeObjectURL(previous.url);
  cropped.delete(form);
}

// Keep edits in this signed-in tab only. Each draft keeps its original version for conflict checks.
function readGift(form) {
  const values=Object.fromEntries(new FormData(form));
  delete values.file;
  for(const key of numeric) if(key in values&&values[key]!=='') values[key]=Number(values[key]);
  return values;
}

function rememberGift(form) {
  const context=giftContext.get(form);
  if(!context||!form.isConnected) return;
  const values=readGift(form), image=cropped.get(form);
  if(!image&&giftFields.every(k=>context.initial[k]===values[k])) giftDrafts.delete(context.key);
  else giftDrafts.set(context.key,{...context,values,blob:image?.blob});
  desk.markDrafts(giftDrafts,context.key);
}

function bindGift() {
  const form=$('desk-editor');
  if(!form)return;
  const key=selected||newKey(), draft=giftDrafts.get(key);
  const original=data.gifts.find(g=>g.id===selected);
  giftContext.set(form,{key,original:draft?.original??original,initial:draft?.initial??readGift(form)});
  if(draft?.blob){
    const url=URL.createObjectURL(draft.blob);
    cropped.set(form,{url,blob:draft.blob});
    const image=new Image();image.src=url;image.alt='';image.className='gift-image';
    form.querySelector('.admin-media-preview').replaceChildren(image);
    form.querySelector('[data-crop-info]').textContent='已裁切，保存时上传';
  }
  desk.markDrafts(giftDrafts,key);
  desk.updateSteps(selected);
}

function selectGift(id,force=false,field='name') {
  const editor=content.querySelector('.admin-gift-editor');
  if(id!==selected||force) {
    clearCrop(editor.querySelector('[data-task=gift]'));
    selected=id;
    content.querySelectorAll('.admin-gift-list [data-edit]').forEach(button=>{
      const active=button.dataset.edit===selected;
      button.setAttribute('aria-pressed',String(active));
      button.closest('tr').classList.toggle('active-gift',active);
    });
    editor.innerHTML=giftEditor(section==='exchange');
    bindGift();
  }
  desk.focusEditor(id,field);
}

function render(preserveGiftScroll=false) {
  const list=preserveGiftScroll?content.querySelector('.admin-gift-list .table-scroll'):null;
  const scroll=list?{left:list.scrollLeft,top:list.scrollTop,x:window.scrollX,y:window.scrollY}:null;
  const giftForm=content.querySelector('[data-task=gift]');
  if(giftForm) clearCrop(giftForm);
  work.hidden=!data;
  login.hidden=!!data;
  if(!data) {content.replaceChildren();return;}
  if(selected&&!data.gifts.some(g=>g.id===selected&&g.market===market))selected='';
  if(['exchange','gifts'].includes(section)&&!selected&&!giftDrafts.has(newKey())&&matchMedia('(min-width:1000px)').matches){
    selected=data.gifts.find(g=>g.market===market)?.id||'';
  }
  work.querySelectorAll('[data-page]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.page===section)));
  const pages={gifts:giftPage,itemHistory:itemHistoryPage,activity:()=>playerActivityPage(activityFilters,activityMarkets()),
    prizeRequests:prizeRequestsPage,exchange:exchangePage,copy:copyPage,pity:pityPage,games:gamesPage,account:accountPage,shipping:shippingPage,links:linksPage};
  content.innerHTML=pages[section]();
  desk.mount(data,section,market);
  bindGift();
  if(scroll) {
    content.querySelector('.admin-gift-list .table-scroll')?.scrollTo(scroll.left,scroll.top);
    window.scrollTo(scroll.x,scroll.y);
  }
  if(section==='copy') copyFields();
  if(section==='itemHistory') void loadItemHistory();
  if(section==='activity') void loadPlayerActivity();
}

function activityMarkets() {
  return Object.fromEntries(Object.keys(markets).map(market=>[market,marketLabel(market)]));
}

async function loadPlayerActivity() {
  const status=content.querySelector('[data-activity-status]');
  if(!status) return;
  const sequence=++activityLoad;
  status.textContent='正在读取主角活动…';
  try {
    const result=await request('admin/player-activity','',{...activityFilters,page:activityPage});
    if(sequence!==activityLoad||section!=='activity'||!status.isConnected) return;
    activityToday=result.today;
    activityPage=result.page;
    const form=content.querySelector('[data-activity-filters]');
    for(const key of ['from_date','to_date']) {
      activityFilters[key]=result[key];
      if(!form.elements[key].value) form.elements[key].value=result[key];
    }
    renderPlayerActivity(content,result,activityMarkets());
  } catch(error) {
    if(sequence!==activityLoad||section!=='activity'||!status.isConnected) return;
    if(error.status===401) signedOut(error.message);
    else status.textContent=error.message;
  }
}

function filterActivityDates(from,to) {
  const form=content.querySelector('[data-activity-filters]');
  form.elements.from_date.value=from;
  form.elements.to_date.value=to;
  form.requestSubmit();
}

async function refresh() {
  data=await request('admin');
  labelWorkspace(data.workspace);
  render(true);
}

function signedOut(message='') {
  data=null;
  historyFilters={...defaultHistoryFilters};
  historyPage=1;
  historyDailyEnd='';
  activityFilters={...defaultActivityFilters};
  activityPage=1;
  activityToday='';
  drafts.clear();
  giftDrafts.clear();
  desk.clear();
  selected='';
  market='astral';
  note.textContent=message;
  render();
}

login.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  busy=true;
  const button=login.querySelector('button');
  button.disabled=true;
  note.textContent='';
  try {
    await request('admin/login','',Object.fromEntries(new FormData(login)));
    await refresh();
    login.reset();
  } catch(error) {
    signedOut(error.message);
  } finally {busy=false;button.disabled=false;}
});

work.addEventListener('input',event=>{
  const field=event.target;
  if(field.form?.dataset.task==='batch-gifts') updateAdminBatch('gifts');
  if(field.matches('[data-manual-icon]')) {
    field.form.elements.icon.value=field.value;
    field.placeholder='输入符号或 Emoji';
    field.required=true;
    paintFallbackIcon(field.form);
  }
  if(field.form?.dataset.task==='gift'&&field.name!=='file')rememberGift(field.form);
  if(field.id==='copy-search') {filter=field.value;copyFields();return;}
  if(!field.dataset.copyKey) return;
  const key=field.dataset.copyKey;
  const original=ownCopy(key);
  const defaultText=copyIndex.get(key).value;
  if(field.value===(original??inheritedCopy(key,defaultText))) draft().delete(key);
  else draft().set(key,field.value);
  const editor=field.closest('[data-copy-field]');
  editor.querySelector('[data-copy-preview]').textContent='预览 · '+fillCopy(field.value,previewConfig().samples);
  editor.querySelector('[data-copy-origin]').textContent=isCopyOverride(key)?'自定义文案':scope==='global'?'使用默认文案':'继承全局文案';
  renderCopyDemo();
  field.closest('[data-copy-field]').querySelector('[data-copy-reset]').disabled=!draft().has(key)&&original==null;
  draftCount();
});
work.addEventListener('change',async event=>{
  const field=event.target;
  if(field.matches('[data-history-daily-end]')&&field.validity.valid) {
    historyDailyEnd=field.value;
    return void loadItemHistory();
  }
  if(field.id==='admin-market') {
    if(busy){field.value=market;return;}
    market=field.value;selected='';render();
  }
  if(field.id==='copy-scope') {scope=field.value;render();}
  if(field.id==='copy-preview-market') {previewMarket=field.value;copyFields();}
  if(field.id==='copy-preview-record') {previewRecord=field.value;renderCopyDemo();}
  if(field.id==='copy-group') {
    group=field.value;filter='';showOverrides=false;
    $('copy-search').value='';$('copy-overrides').checked=false;
    copyFields();
  }
  if(field.id==='copy-overrides') {showOverrides=field.checked;copyFields();}
  if(field.form?.dataset.task==='batch-gifts') updateAdminBatch('gifts');
  if(field.dataset.adminPick) updateAdminBatch(field.dataset.adminPick);
  if(field.dataset.adminAll) {
    const group=field.dataset.adminAll;
    const checks=desk.visibleChecks(group);
    checks.forEach((check,i)=>{check.checked=field.checked&&i<batchLimit;});
    updateAdminBatch(group);
  }
  if(field.name==='file'&&field.files[0]&&!busy) {
    const form=field.form, file=field.files[0];
    field.value='';
    await editImage(form,file);
  }
});

async function editImage(form,file){
    if(busy)return;
    busy=true;
    const save=content.querySelector('.desk-editor-actions .confirm');
    save.disabled=true;
    try {
      const result=await cropPrize(file);
      if(!result||!form.isConnected) return;
      clearCrop(form);
      result.url=URL.createObjectURL(result.blob);
      cropped.set(form,result);
      rememberGift(form);
      const image=new Image();
      image.className='gift-image';image.alt='';image.src=result.url;
      form.querySelector('.admin-media-preview').replaceChildren(image);
      form.querySelector('[data-crop-info]').textContent=result.width+' × '+result.height+' · '+Math.ceil(result.blob.size/1024)+' KB';
      note.textContent='';
    } catch(error) {note.textContent=error.message;}
    finally {busy=false;save.disabled=false;}
}

work.addEventListener('dragover',event=>{
  const form=event.target.closest('#desk-editor');
  if(form&&event.dataTransfer.types.includes('Files')){
    event.preventDefault();
    form.classList.add('desk-drag');
  }
});
work.addEventListener('dragleave',event=>{
  const form=event.target.closest('#desk-editor');
  if(form&&!form.contains(event.relatedTarget))form.classList.remove('desk-drag');
});
work.addEventListener('drop',event=>{
  const form=event.target.closest('#desk-editor');
  if(!form||!event.dataTransfer.files.length)return;
  event.preventDefault();
  form.classList.remove('desk-drag');
  const file=event.dataTransfer.files[0];
  if(file.type.startsWith('image/'))void editImage(form,file);
  else note.textContent='请拖入图片文件。';
});
document.addEventListener('paste',event=>{
  const form=$('desk-editor');
  if(!form?.getClientRects().length||busy||document.querySelector('dialog[open]'))return;
  const image=Array.from(event.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'));
  if(!image||(!form.contains(event.target)&&event.target.matches('input,textarea,select')))return;
  event.preventDefault();
  void editImage(form,image);
});

work.addEventListener('click',async event=>{
  if(busy) return;
  const resetBest=event.target.closest('[data-reset-skies-best]');
  if(resetBest) {
    const round=data.game_rules.find(rule=>rule.game==='skies').round;
    const box=resetBest.closest('.admin-skies-best');
    const status=box.querySelector('[role=status]');
    if(!round?.best_score||!confirm(`将本组主角的 Keyboard Skies 历史最高分从 ${historyNumber.format(round.best_score)} 分重置为 0？\n下一次结算将从 0 分计算奖励。已有星砂、游戏进度、每日次数和其他游戏均保留。`)) return;
    busy=resetBest.disabled=true;
    try {
      const result=await request('admin/reset-skies-best','',{id:round.id,best_score:round.best_score});
      round.best_score=result.best_score;
      box.querySelector('[data-skies-best]').textContent=String(round.best_score);
      status.textContent='已重置历史最高分，已有星砂未变。';
    } catch(error) {
      status.textContent=error.message;
      resetBest.disabled=false;
    } finally {busy=false;}
    return;
  }
  const trial=event.target.closest('[data-game-preview]');
  if(trial) {
    const row=trial.closest('[data-game-rule]');
    if([...row.querySelectorAll('[data-difficulty-field]')].every(field=>field.reportValidity())) {
      window.open(gamePreviewUrl(workspaceAlias,row.dataset.gameRule,gameDifficultyDraft(row)),'_blank','noopener');
    }
    return;
  }
  const move=event.target.closest('[data-game-move]');
  if(move) {
    const row=move.closest('[data-game-rule]'), parent=row.parentElement;
    if(move.dataset.gameMove==='up'&&row.previousElementSibling) parent.insertBefore(row,row.previousElementSibling);
    if(move.dataset.gameMove==='down'&&row.nextElementSibling) row.nextElementSibling.after(row);
    const rows=Array.from(parent.children);
    rows.forEach((item,index)=>{
      item.querySelector('[data-game-move=up]').disabled=index===0;
      item.querySelector('[data-game-move=down]').disabled=index===rows.length-1;
    });
    (move.disabled?row.querySelector('[data-game-move]:not(:disabled)'):move)?.focus({preventScroll:true});
    return;
  }
  const sceneTab=event.target.closest('[data-copy-scene]');
  if(sceneTab) {
    previewScene=sceneTab.dataset.copyScene;
    group=copyScenes[previewScene][1];
    $('copy-group').value=group;
    $('copy-search').value=filter='';
    $('copy-overrides').checked=showOverrides=false;
    copyFields();
    return;
  }
  const device=event.target.closest('[data-preview-device]');
  if(device) {previewDevice=device.dataset.previewDevice;renderCopyDemo();return;}
  const previewField=event.target.closest('[data-preview-key]');
  if(previewField) {
    if(previewField.dataset.record) {
      previewRecord=previewField.dataset.record;
      $('copy-preview-record').value=previewRecord;
    }
    selectCopyField(previewField.dataset.previewKey,true);
    return;
  }
  const fieldButton=event.target.closest('[data-copy-select]');
  if(fieldButton) {selectCopyField(fieldButton.dataset.copySelect);return;}
  const tokenButton=event.target.closest('[data-copy-insert]');
  if(tokenButton) {
    const field=content.querySelector('[data-copy-key]');
    field.setRangeText(tokenButton.dataset.copyInsert,field.selectionStart,field.selectionEnd,'end');
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.focus();
    return;
  }
  const iconButton=event.target.closest('[data-pick-emoji]');
  if(iconButton) {
    const form=iconButton.form;
    const field=form.querySelector('[data-manual-icon]');
    openEmojiPicker({
      value:form.elements.icon.value,
      choose(value,label) {
        if(!form.isConnected) return;
        form.elements.icon.value=value;
        const libraryChoice=isLibraryIcon(value);
        field.value=libraryChoice?'':value;
        field.placeholder=libraryChoice?label:'输入符号或 Emoji';
        field.required=!libraryChoice;
        paintFallbackIcon(form);
        rememberGift(form);
      }
    });
    return;
  }
  if(event.target.closest('[data-history-refresh]')) return void loadItemHistory();
  if(event.target.closest('[data-activity-refresh]')) return void loadPlayerActivity();
  const activityDay=event.target.closest('[data-activity-day]');
  if(activityDay) {
    filterActivityDates(activityDay.dataset.activityDay,activityDay.dataset.activityDay);
    return;
  }
  const range=event.target.closest('[data-activity-range]');
  if(range&&activityToday) {
    const first=new Date(activityToday+'T12:00:00Z');
    first.setUTCDate(first.getUTCDate()-Number(range.dataset.activityRange)+1);
    filterActivityDates(first.toISOString().slice(0,10),activityToday);
    return;
  }
  const activityPager=event.target.closest('[data-activity-page]');
  if(activityPager) {
    activityPage=Number(activityPager.dataset.activityPage);
    return void loadPlayerActivity();
  }
  const historyDay=event.target.closest('[data-history-day]');
  if(historyDay) {
    const day=historyDay.dataset.historyDay;
    const form=content.querySelector('[data-history-filters]');
    for(const [key,value] of Object.entries({...defaultHistoryFilters,source:'draw',from_date:day,to_date:day})) {
      form.elements[key].value=value;
    }
    form.requestSubmit();
    form.scrollIntoView({block:'start'});
    return;
  }
  const historyButton=event.target.closest('[data-history-page]');
  if(historyButton) {
    historyPage=Number(historyButton.dataset.historyPage);
    content.querySelector('[data-history-filters]').scrollIntoView({block:'start'});
    return void loadItemHistory();
  }
  const page=event.target.closest('[data-page]');
  if(page||event.target.closest('[data-request-reload],[data-reload-desk]')) {
    if(page) {
      if(section===page.dataset.page) return;
      if(section==='games'&&!desk.protectGames())return;
      section=page.dataset.page;
      selected='';
      const url=new URL(location.href);
      url.searchParams.set('section',section);
      history.replaceState(null,'',url);
    }
    note.textContent='';
    if(!page||['prizeRequests','pity','games','shipping'].includes(section)) {
      busy=true;
      try {await refresh();}
      catch(error) {
        if(error.status===401) signedOut(error.message);
        else {render();note.textContent=error.message;}
      } finally {busy=false;}
    } else render();
    return;
  }
  const shipment=event.target.closest('[data-ship-item]');
  if(shipment) {
    desk.clearQueue('shipping');
    section='shipping';
    const url=new URL(location.href);url.searchParams.set('section',section);history.replaceState(null,'',url);
    selected='';
    render();
    content.querySelector('[data-shipment="'+CSS.escape(shipment.dataset.shipItem)+'"] [name=carrier]')?.focus();
    return;
  }
  const row=event.target.closest('.admin-gift-list tbody tr');
  if(row&&!event.target.closest('td:first-child'))return selectGift(row.querySelector('[data-edit]').dataset.edit,false,event.target.closest('[data-jump]')?.dataset.jump);
  if(event.target.closest('[data-new]'))return selectGift('');
  const step=event.target.closest('[data-step]');
  if(step) {
    const id=desk.neighbor(selected,Number(step.dataset.step));
    if(id)selectGift(id);
    return;
  }
  if(event.target.closest('[data-revert]')){
    giftDrafts.delete(selected||newKey());
    return selectGift(selected,true);
  }
  if(event.target.closest('[data-duplicate]')){
    if(giftDrafts.has(newKey())&&!confirm('替换当前集市未保存的新增草稿？'))return;
    const form=$('desk-editor'),values=readGift(form);
    values.id='';values.name=(values.name.slice(0,75)+' · 副本').trim();
    giftDrafts.set(newKey(),{values,blob:cropped.get(form)?.blob,initial:{}});
    selectGift('');
    $('desk-editor').elements.namedItem('name').select();
    return;
  }
  const reset=event.target.closest('[data-copy-reset]');
  if(reset) {
    const key=reset.dataset.copyReset;
    if(ownCopy(key)!=null) draft().set(key,null);
    else draft().delete(key);
    copyFields();
  }
  const clear=event.target.closest('[data-clear-image]');
  if(clear) {
    clearCrop(clear.form);
    clear.form.elements.image.value='';
    clear.form.elements.file.value='';
    clear.form.querySelector('[data-crop-info]').textContent='最长边 640 像素，自动压缩到 256 KB 以内';
    paintFallbackIcon(clear.form);
    rememberGift(clear.form);
  }
  if(event.target.closest('[data-logout]')) {
    if(hasDrafts()&&!confirm('退出将清除本页未保存的修改，确定退出？'))return;
    busy=true;
    try {await request('admin/logout','',{});signedOut();}
    catch(error) {if(error.status===401) signedOut();else note.textContent=error.message;}
    finally {busy=false;}
  }
});

async function upload(file) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  let binary='';
  for(let offset=0;offset<bytes.length;offset+=8192) binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return (await request('admin/media','',{mime:file.type,base64:btoa(binary)})).image;
}

work.addEventListener('keydown',event=>{
  if(!['Enter',' '].includes(event.key)||event.target.matches('button')) return;
  const marker=event.target.closest('[data-preview-key]');
  if(marker&&!busy) {
    event.preventDefault();
    selectCopyField(marker.dataset.previewKey,true);
  }
});
work.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  if(event.target.matches('[data-history-filters]')) {
    historyFilters=Object.fromEntries(new FormData(event.target));
    historyPage=1;
    return void loadItemHistory();
  }
  if(event.target.matches('[data-activity-filters]')) {
    activityFilters=Object.fromEntries(new FormData(event.target));
    activityPage=1;
    return void loadPlayerActivity();
  }
  const form=event.target, task=form.dataset.task, button=event.submitter||form.querySelector('.confirm')||content.querySelector('.desk-editor-actions .confirm');
  const next=button?.hasAttribute('data-save-next')?desk.neighbor(selected,1):null;
  let body=Object.fromEntries(new FormData(form));
  const ending=task==='maze-end'||task==='game-end';
  if(task==='prize-review') body.status=event.submitter?.value;
  if(task==='games') {
    body={
      games_enabled:Number(body.games_enabled),
      game_rules:Array.from(form.querySelectorAll('[data-game-rule]'),row=>{
        const game=row.dataset.gameRule;
        return {game,enabled:Number(row.querySelector('[data-rule-enabled]').checked),
          reward:game==='skies'?0:Number(body['reward_'+game]),daily_limit:Number(body['limit_'+game]),difficulty:gameDifficultyDraft(row)};
      }),
    };
  }
  if(ending) {
    if(!desk.protectGames())return;
    const usage=form.dataset.startedDay?'这局占用的开局次数会退回开局当天。':'这局的开局日期缺失，已有计次会保留。';
    if(!confirm('结束主角正在玩的'+gameLibrary[body.game].name+'？这局不会发放通关奖励。'+usage)) return;
  }
  for(const key of numeric) if(key in body&&body[key]!=='') body[key]=Number(body[key]);
  if(task==='copy') {
    const blank=[...draft()].find(([,value])=>value!=null&&!value.trim());
    if(blank) {
      selectCopyField(blank[0],true);
      note.textContent='请填写「'+copyIndex.get(blank[0]).title+'」，或选择恢复原文。';
      return;
    }
  }
  if(task==='batch-gifts'||task==='batch-shipped') {
    body.ids=selectedChecks(task==='batch-gifts'?'gifts':'shipping').map(check=>check.value);
    if(!body.ids.length) return;
    if(task==='batch-gifts'&&body.action==='edit') {
      const changes=Object.fromEntries(batchGiftFields.filter(key=>key in body&&body[key]!=='').map(key=>[key,body[key]]));
      if(!Object.keys(changes).length) return;
      body={market:body.market,action:body.action,ids:body.ids,changes};
      if('stock' in changes) {
        const ids=new Set(body.ids);
        body.old_stock=Object.fromEntries(data.gifts.filter(gift=>ids.has(gift.id)).map(gift=>[gift.id,gift.stock]));
      }
    }
    if(body.action==='remove') {
      if(!confirm('从奖池删除选中的 '+body.ids.length+' 件奖品？')) return;
      body.confirmed=true;
    }
  }
  busy=true;button.disabled=true;note.textContent='';
  if(task==='gift')form.inert=true;
  try {
    if(task==='odds') {
      for(const grade of PRIZE_GRADES) body[grade]=Math.round(Number(body[grade])*100);
    }
    if(task==='gift') {
      if(body.id) {
        const original=giftContext.get(form).original;
        body.old_stock=original.stock;
        body.original=Object.fromEntries(giftFields.map(key=>[key,original[key]]));
      }
      const image=cropped.get(form);
      if(image) body.image=await upload(image.blob);
      delete body.file;
    }
    if(task==='copy') body={scope,values:Object.fromEntries(draft())};
    if(task==='links') body={links:formLinks(form)};
    const result=await request('admin/'+task,'',body);
    if(task==='shipped'||task==='prize-review')desk.reviewed(body.item||body.id);
    if(task==='batch-shipped')body.ids.forEach(desk.reviewed);
    if(task==='pity'||task==='odds')desk.savedRule(form);
    if(task==='batch-gifts'&&body.action==='remove')body.ids.forEach(id=>giftDrafts.delete(id));
    if(task==='credentials') return signedOut('已更新管理员账号，请重新登录。');
    if(task==='copy') drafts.delete(scope);
    if(task==='gift') { giftDrafts.delete(giftContext.get(form).key);selected=next||result.id; }
    if(task==='reset') {selected='';giftDrafts.clear();desk.clear();}
    if(task==='links'&&workspaceAlias&&!result.links.includes(workspaceAlias)) useWorkspaceAlias(result.links[0]);
    await refresh();
    if(next)desk.focusEditor(selected);
    note.textContent=task==='reset'
      ?body.mode==='defaults'?'主角已回到起点，各集市奖池已恢复默认。':'主角已回到起点，当前奖池已保留。'
      :task==='gift'?'已保存「'+body.name+'」'+(next?'，已切到下一件。':'。')
      :task==='batch-gifts'?'已更新 '+body.ids.length+' 件奖品。'
      :ending?(result.refunded_day?'本局已结束，已退回 '+result.refunded_day+' 的一次开局次数。':'本局已结束。')
      :task==='prize-review'?'审批结果已更新，主角可在奖池查看。':'已保存。';
  } catch(error) {
    if(error.status===401&&task!=='credentials') signedOut(error.message);
    else note.textContent=error.message;
    if(error.status===409&&(ending||['gift','batch-gifts','shipped','batch-shipped','prize-review'].includes(task))) {
      try {await refresh();}
      catch(refreshError) {note.textContent=refreshError.message;}
    }
  } finally {busy=false;button.disabled=false;form.inert=false;}
});

try {
  const [config,identity]=await Promise.all([settings,request('workspace')]);
  [markets,groups]=config;
  for(const [group,[label,fields]] of Object.entries(groups)){
    for(const [key,[title,value]] of Object.entries(fields)) copyIndex.set(key,{group,label,title,value});
  }
  labelWorkspace(identity.workspace);
  await refresh();
} catch(error) {
  signedOut(error.status===401?'':error.message);
  if(error.code==='errWorkspace') login.hidden=true;
}


import {escapeHtml as text} from './api.js';
import {gameLibrary} from './game-library.js';

const kinds={
  game_start:'小游戏开局',game_finish:'小游戏通关',game_end:'后台结束游戏',
  draw:'抽奖',exchange:'兑换礼物',recycle:'回收礼物',ship:'申请发货',cancel:'取消发货',
  prize_request:'申请奖品',login:'主角登录',logout:'主角退出',
};
const number=new Intl.NumberFormat('zh-CN');
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'});
const gameName=kind=>kind==='legacy'?'早期未分类':gameLibrary[kind]?.name??kind;

function timestamp(value) {
  if(!value) return '暂无';
  const date=new Date(value.replace(' ','T')+'Z');
  return Number.isNaN(date.valueOf())?value:clock.format(date);
}

function options(values,selected) {
  return Object.entries(values).map(([key,label])=>`<option value="${text(key)}"${key===selected?' selected':''}>${text(label)}</option>`).join('');
}

export function playerActivityPage(filters,marketNames) {
  return `<div class="admin-heading"><h2>主角活动</h2>
    <button type="button" class="secondary" data-activity-refresh>刷新</button></div>
    <div data-activity-overview></div>
    <section class="admin-card activity-filters">
      <form class="gift-form" data-activity-filters>
        <div class="activity-dates">
          <label>开始日期<input type="date" name="from_date" value="${text(filters.from_date)}"></label>
          <label>结束日期<input type="date" name="to_date" value="${text(filters.to_date)}"></label>
          <div class="activity-range" aria-label="常用日期">
            <button type="button" class="secondary" data-activity-range="1">今天</button>
            <button type="button" class="secondary" data-activity-range="7">近 7 天</button>
            <button type="button" class="secondary" data-activity-range="30">近 30 天</button>
          </div>
        </div>
        <div class="activity-criteria">
          <label>操作类型<select name="kind">${options({'':'全部操作',...kinds},filters.kind)}</select></label>
          <label>小游戏<select name="game">${options({'':'全部游戏',...Object.fromEntries(Object.entries(gameLibrary).map(([id,entry])=>[id,entry.name]))},filters.game)}</select></label>
          <label>集市<select name="market">${options({'':'全部集市',...marketNames},filters.market)}</select></label>
          <label>奖品名称<input name="query" maxlength="80" value="${text(filters.query)}"></label>
          <button type="submit" class="confirm">筛选</button>
        </div>
      </form>
    </section>
    <div data-activity-games></div>
    <p class="activity-status" role="status" data-activity-status></p>
    <div data-activity-events></div>`;
}

function statCells(row) {
  return ['started','finished','ended','counted','stars'].map(field=>`<td>${number.format(row[field])}</td>`).join('');
}

function gameTable(rows,byDay=false) {
  const label=byDay?'开局日期':'游戏';
  const body=rows.map(row=>`<tr><th scope="row">${byDay
    ?`<button type="button" class="secondary" data-activity-day="${text(row.day)}">${text(row.day)}</button>`
    :text(gameName(row.game))}</th>${statCells(row)}</tr>`).join('');
  return `<div class="table-scroll activity-table"><table><thead><tr><th scope="col">${label}</th>
    <th scope="col">开局</th><th scope="col">通关</th><th scope="col">后台结束</th><th scope="col">计次</th><th scope="col">获得星砂</th>
    </tr></thead><tbody>${body}</tbody></table></div>`;
}

function overview(payload,marketNames) {
  if(!payload.account) return '<section class="admin-card"><p>本组尚未设置主角账号。</p></section>';
  const {name,stars,gold}=payload.account;
  const {started=0,finished=0}=payload.today_games;
  const {held=0,pending=0,shipped=0,recycled=0}=payload.inventory;
  const positions=Object.entries(payload.positions).map(([market,position])=>
    `<span>${text(marketNames[market]??market)} <strong>${position.position===0?'起点':`第 ${number.format(position.position+1)} 格`}</strong></span>`).join('');
  return `<section class="admin-card activity-account">
    <div><h3>${text(name)}</h3><p>${number.format(stars)} 星砂 · ${number.format(gold)} 金币</p></div>
    <dl><div><dt>最近登录</dt><dd>${text(timestamp(payload.presence.last_login))}</dd></div>
      <div><dt>最近操作</dt><dd>${text(timestamp(payload.presence.last_activity))}</dd></div></dl>
    <div class="activity-account-counts">
      <span>今日开局 <strong>${number.format(started)}</strong></span><span>今日通关 <strong>${number.format(finished)}</strong></span>
      <span>背包 <strong>${number.format(held)}</strong></span><span>待发货 <strong>${number.format(pending)}</strong></span>
      <span>已发货 <strong>${number.format(shipped)}</strong></span><span>已回收 <strong>${number.format(recycled)}</strong></span>
    </div>
    <details><summary>各集市棋盘位置</summary><div class="activity-positions">${positions}</div></details>
  </section>`;
}

function eventsMetrics(payload) {
  const totals=new Map(payload.totals.map(entry=>[entry.kind,entry.quantity]));
  const groups=[['抽取','draw','次'],['兑换','exchange','件'],['回收','recycle','件'],['申请发货','ship','件'],
    ['取消发货','cancel','件'],['申请奖品','prize_request','件']];
  return `<div class="activity-metrics" aria-label="日期区间内的奖品操作">${groups.map(([label,kind,unit])=>
    `<div><span>${label}</span><strong>${number.format(totals.get(kind)??0)} <small>${unit}</small></strong></div>`).join('')}</div>`;
}

function giftList(gifts) {
  const grouped=new Map();
  for(const gift of gifts) {
    const label=gift.grade?`${gift.grade}级 · ${gift.name}`:gift.name;
    grouped.set(label,(grouped.get(label)??0)+1);
  }
  const labels=[...grouped.entries()].map(([name,count])=>`${text(name)}${count>1?` ×${number.format(count)}`:''}`);
  if(!labels.length) return '';
  if(labels.length<=3) return `<p class="activity-gifts">${labels.join('、')}</p>`;
  return `<details class="activity-gifts"><summary>${labels.slice(0,2).join('、')}等 ${number.format(gifts.length)} 件</summary>
    <ul>${labels.map(label=>`<li>${label}</li>`).join('')}</ul></details>`;
}

function eventCard(entry,marketNames) {
  const subject=entry.game?gameName(entry.game):marketNames[entry.market]??entry.market;
  const changes=[[entry.stars,'星砂'],[entry.gold,'金币']].filter(([value])=>value)
    .map(([value,unit])=>`${value>0?'+':'−'}${number.format(Math.abs(value))} ${unit}`).join(' · ');
  const quantity=entry.quantity>1?` · ${number.format(entry.quantity)} ${entry.kind==='draw'?'抽':'件'}`:'';
  return `<li class="activity-event" data-activity-kind="${text(entry.kind)}">
    <time>${text(timestamp(entry.created))}</time>
    <div><strong>${text(kinds[entry.kind]??entry.kind)}${quantity}</strong>
      ${subject?`<span class="activity-subject">${text(subject)}</span>`:''}
      ${giftList(entry.gifts)}
      ${entry.started_day?`<small>开局日 ${text(entry.started_day)}${entry.refunded?' · 已退回计次':''}</small>`:''}</div>
    ${changes?`<span class="activity-delta">${text(changes)}</span>`:''}
  </li>`;
}

export function renderPlayerActivity(root,payload,marketNames) {
  root.querySelector('[data-activity-overview]').innerHTML=overview(payload,marketNames);
  root.querySelector('[data-activity-games]').innerHTML=`<section class="admin-card activity-games">
    <div class="admin-heading"><h3>小游戏统计</h3><span>${text(payload.from_date)} 至 ${text(payload.to_date)}</span></div>
    ${gameTable(payload.games)}
    <p>按北京时间的开局日统计。开局数包含后来被结束的局，计次显示实际占用的次数。</p>
    ${payload.days.length?`<details><summary>按日查看</summary>${gameTable(payload.days,true)}</details>`:''}
  </section>`;
  root.querySelector('[data-activity-events]').innerHTML=`<section class="admin-card activity-timeline">
    <div class="admin-heading"><h3>操作时间线</h3><span>北京时间</span></div>
    ${eventsMetrics(payload)}
    ${payload.events.length?`<ol class="activity-events">${payload.events.map(entry=>eventCard(entry,marketNames)).join('')}</ol>`
      :'<p class="activity-empty">这个筛选范围内暂无操作记录。</p>'}
    ${payload.pages>1?`<div class="activity-pagination"><button type="button" class="secondary" data-activity-page="${payload.page-1}" ${payload.page===1?'disabled':''}>上一页</button>
      <span>第 ${payload.page} / ${payload.pages} 页</span>
      <button type="button" class="secondary" data-activity-page="${payload.page+1}" ${payload.page===payload.pages?'disabled':''}>下一页</button></div>`:''}
    <p class="activity-history">完整操作明细自 ${text(timestamp(payload.activity_since))} 起记录。更早的统计使用已有计次和保留的奖品记录。</p>
  </section>`;
  root.querySelector('[data-activity-status]').textContent=`共 ${number.format(payload.count)} 条操作记录`;
}

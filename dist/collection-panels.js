import {escapeHtml as safe} from './api.js';

export const recordTabs=['held','exchange','recycled','shipped'];
const icons={
  held:'<path d="M6 8h12l1.5 12h-15L6 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3m-6 6h6"/>',
  exchange:'<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>',
  recycled:'<path d="M8 6 10 3h4l3 5m-4-1 4 1 1-4M19 10l3 5-2 4h-6m3-3-3 3 3 3M11 20H6l-3-4 3-5m0 0-4 1m4-1 1 4"/>',
  shipped:'<path d="M3 6h12v11H3zM15 10h4l3 4v3h-7M17 15h5"/><circle cx="7" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/>',
  pool:'<path d="M4 10h16v4H4zm2 4v6h12v-6M12 10v10m0-10H8a2.5 2.5 0 1 1 2.4-3l1.6 3Zm0 0h4a2.5 2.5 0 1 0-2.4-3l-1.6 3Z"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.75"/><path d="m15 15 5 5"/>',
  wallet:'<path d="M4 7h14a2 2 0 0 1 2 2v10H6a2 2 0 0 1-2-2V7Zm0 0 10-4 2 4m0 5h4v4h-4a2 2 0 0 1 0-4Z"/>',
  shield:'<path d="M12 3 20 6v6c0 4-3 7-8 9-5-2-8-5-8-9V6l8-3Z"/><path d="m8.5 12 2 2 5-5"/>',
  check:'<path d="m5 12 4 4L19 6"/>'
};

export const collectionIcon=id=>'<svg class="collection-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(icons[id]||icons.pool)+'</svg>';

const plain=()=>''; // The editor can add a field target to the same player markup.

export function poolOverview({name,grade,limit,count,copy,gradeName,target=plain}) {
  return '<section class="pool-pity" data-grade="'+safe(grade)+'"><div class="pool-pity-top"><span class="collection-emblem">'+collectionIcon('shield')+'</span><div>'+
    '<span class="collection-kicker">'+safe(name)+'</span><strong'+target('poolPityTitle')+'>'+copy('poolPityTitle',{grade:gradeName(grade)})+'</strong></div></div>'+
    '<progress aria-label="'+copy('pityProgress')+'" max="'+safe(limit)+'" value="'+safe(count)+'"></progress>'+
    '<p'+target('poolGuarantee')+'>'+copy('poolGuarantee',{grade:gradeName(grade),limit,count})+'</p></section>';
}

export function poolTile(gift,copy,gradeName,art,target=plain) {
  return '<article class="reward collection-prize" data-grade="'+safe(gift.grade)+'">'+
    '<span class="collection-grade"'+target('gradeLabel')+'>'+copy('gradeLabel',{grade:gradeName(gift.grade)})+'</span>'+
    '<span class="reward-symbol" aria-hidden="true">'+art(gift)+'</span><strong class="reward-name">'+safe(gift.name)+'</strong>'+
    (gift.description?'<small class="gift-description">'+safe(gift.description)+'</small>':'')+'</article>';
}

export function recordsNavigation(view,copy,target=plain) {
  return '<nav class="record-navigation" aria-label="'+copy('recordsNav')+'">'+recordTabs.map(id=>
    '<button type="button" data-record="'+id+'" aria-pressed="'+String(view===id)+'"'+target(id)+'>'+
      '<span class="record-tab-icon">'+collectionIcon(id)+'</span><span class="record-tab-name">'+copy(id)+'</span></button>'
  ).join('')+'</nav>';
}

export function collectionEmpty(icon,message) {
  return '<div class="collection-empty"><span>'+collectionIcon(icon)+'</span><p>'+message+'</p></div>';
}

export function recordWallet(label,value,target=plain) {
  return '<div class="record-wallet"><span class="collection-emblem">'+collectionIcon('wallet')+'</span><div>'+
    '<small'+target('recordWalletTitle')+'>'+label+'</small><strong'+target('recordBalance')+'>'+value+'</strong></div></div>';
}

const requestDate=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short'});

export function prizeRequestCard(item,{market,status,replyLabel,actions=''}) {
  const timestamp=item.reviewed||item.created;
  const date=new Date(timestamp.replace(' ','T')+'Z');
  const when=Number.isNaN(date.getTime())?'':` · <time datetime="${date.toISOString()}">${safe(requestDate.format(date))}</time>`;
  return `<article class="prize-request-card" data-request-id="${safe(item.id)}">
    <header><div><h3>${safe(item.name)}</h3><small>${safe(market)}${when}</small></div>
      <span class="prize-request-status" data-status="${safe(item.status)}">${safe(status)}</span></header>
    ${item.description?`<p>${safe(item.description)}</p>`:''}
    ${item.reply?`<div class="prize-request-reply"><small>${safe(replyLabel)}</small><p>${safe(item.reply)}</p></div>`:''}
    ${actions}</article>`;
}


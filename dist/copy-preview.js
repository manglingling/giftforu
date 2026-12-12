import {escapeHtml as safe} from './api.js';
import {collectionIcon,poolOverview,poolTile,recordsNavigation,recordWallet} from './collection-panels.js';

export const copyScenes={
  home:['集市首页','home'],
  pool:['奖池','rules'],
  records:['记录','records'],
  identity:['登录','identity'],
  reward:['开奖','reward'],
  rules:['设置','rules'],
  scrap:['回收场标牌','scrapScene']
};

export function copyPreview(scene,{copy,market,marketName,marketMark,marketIds,gifts,pity,gradeName,art,record,selected,canEdit}) {
  const target=key=>!canEdit(key)?'':' data-preview-key="'+safe(key)+'" tabindex="0" title="点击编辑"'+(selected===key?' data-preview-selected':'');
  const label=(key,tag='span',fields)=>'<'+tag+target(key)+'>'+copy(key,fields)+'</'+tag+'>';
  const gift=gifts[0]||{name:'星辉礼盒',grade:'S',icon:'✦'};
  const samples=gifts.length?gifts.slice(0,4):[gift];
  const count=Math.min(12,pity.limit), previewGrade=gradeName(pity.grade);
  const tools=(key,icon,fields)=>'<div class="copy-demo-action"'+target(key)+'>'+collectionIcon(icon)+copy(key,fields)+'</div>';
  const head=key=>'<header class="copy-demo-header"><span>'+collectionIcon(scene==='pool'?'pool':scene==='records'?record:'shield')+'</span>'+
    label(key,'h3')+'</header>';
  const navMarker=key=>' data-preview-key="'+safe(key)+'" title="点击编辑"'+(selected===key?' data-preview-selected':'');
  const field=(key,type='input')=>'<label>'+label(key)+(type==='textarea'?'<textarea disabled></textarea>':'<input disabled>')+'</label>';

  if(scene==='home') {
    const map=Array.from({length:24},(_,i)=>'<i data-grade="'+['C','B','A','S'][i%4]+'">'+(i%4===3?'✦':'◆')+'</i>').join('');
    return '<div class="copy-demo-home"><div class="copy-demo-brand"><div class="collection-emblem">'+collectionIcon('pool')+'</div><div>'+
      '<small'+target(market+'Mark')+'>'+safe(marketMark(market))+'</small><h3'+target(market+'Name')+'>'+safe(marketName(market))+'</h3></div></div>'+
      '<div class="copy-demo-markets">'+marketIds.map(id=>'<span'+target(id+'Name')+'>'+safe(marketName(id))+'</span>').join('')+'</div>'+
      '<div class="copy-demo-journey"><div>'+label('journey','strong')+label('total','small',{count:'12'})+'</div>'+
      '<div>'+label('pityBadge','span',{grade:previewGrade})+label('pityCount','small',{count,limit:pity.limit})+'</div><progress value="'+count+'" max="'+pity.limit+'"></progress></div>'+
      '<div class="copy-demo-board" aria-hidden="true">'+map+'</div>'+
      '<div class="copy-demo-camera">'+label('overview','span')+'</div>'+
      '<div class="copy-demo-home-actions">'+tools('poolButton','pool')+tools('historyButton','held')+label('gamesButton','span')+
      tools('rollOne','pool',{count:1})+tools('rollTen','pool',{count:10})+'</div></div>';
  }
  if(scene==='pool') {
    const summary=poolOverview({name:marketName(market),grade:pity.grade,limit:pity.limit,count,copy,gradeName,target});
    return head('poolTitle')+summary+'<div class="pool-request-action">'+tools('prizeRequestsOpen','pool')+'</div><div class="collection-filterbar"><div class="pool-filters">'+label('allGrades')+
      label('gradeLabel','span',{grade:previewGrade})+'</div><div class="collection-search">'+collectionIcon('search')+
      label('collectionSearch')+'</div></div><div class="collection-count">'+label('collectionCount','span',{count:samples.length})+'</div>'+
      '<div class="collection-grid">'+samples.map(item=>poolTile(item,copy,gradeName,art,target)).join('')+'</div>';
  }
  if(scene==='records') {
    const nav=recordsNavigation(record,copy,navMarker);
    const wallet=recordWallet(copy('recordWalletTitle'),copy('recordBalance'),target);
    const price=record==='exchange'?label('exchangeCost','span'):record==='recycled'?label('recycleValue','span'):
      record==='shipped'?label('tracking','span'):label('recordDate','span');
    const actions=record==='held'?tools('recycle','recycled')+tools('ship','shipped'):
      record==='exchange'?tools('exchange','exchange'):'';
    const footer=record==='held'?tools('batchMode','check'):record==='exchange'?tools('batchExchange','check'):'';
    return head('recordsTitle')+nav+'<div class="record-controls">'+wallet+'<div class="record-filters"><div class="collection-search">'+
      collectionIcon('search')+label('collectionSearch')+'</div><div class="copy-demo-option">'+label('recordAllMarkets')+'</div></div></div>'+
      '<div class="collection-count">'+label('collectionCount')+'</div>'+
      '<article class="record-card" data-grade="'+safe(gift.grade)+'"><div class="record-card-body"><div class="item-icon">'+art(gift)+
      '</div><div class="item-info"><strong>'+safe(gift.name)+'</strong>'+label('itemSubtitle','small')+'</div></div>'+
      '<div class="record-card-footer"><div class="record-card-meta">'+price+'</div><div class="copy-demo-inline">'+actions+'</div></div></article>'+
      '<div class="copy-demo-inline">'+footer+'</div>';
  }
  if(scene==='identity') {
    return head('chooseIdentity')+'<div class="copy-demo-options"><div>'+collectionIcon('search')+
      label('guest','strong')+label('guestHint','small')+'</div><div>'+collectionIcon('shield')+
      label('hero','strong')+label('heroHint','small')+'</div></div>'+label('loginTitle','h3')+
      '<div class="copy-demo-form">'+field('username')+field('password')+'<div class="copy-demo-inline">'+
      tools('login','check')+tools('back','held')+'</div></div>';
  }
  if(scene==='reward') {
    return head('individualReward')+'<div class="copy-demo-reel" data-grade="'+safe(gift.grade)+'">'+art(gift)+
      '<div><strong>'+safe(gift.name)+'</strong>'+label('gradeLabel','small',{grade:gradeName(gift.grade)})+'</div></div>'+
      label('reelWinner','p',{name:gift.name})+'<div class="copy-demo-inline">'+tools('accept','check')+label('tenRewards','span')+'</div>';
  }
  if(scene==='rules') {
    return head('settingsTitle')+'<div class="copy-demo-rule">'+label('rulesTitle','strong')+label('rulesDraw','p')+
      label('rulesBatch','p')+label('rulesCamera','p')+tools('logout','held')+'</div>';
  }
  return '<div class="copy-demo-scrap"><div class="copy-demo-sign"><span aria-hidden="true">♥</span>'+
    label('donationSign','strong')+'</div><div class="copy-demo-inline">'+label('scrapSortSign')+label('scrapRecycleSign')+
    '</div>'+label('donationAction','small')+'</div>';
}


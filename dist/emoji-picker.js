import {fallbackIcon} from './prize-icon.js';

const PAGE_SIZE=96;
const number=new Intl.NumberFormat('zh-CN');
const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[\uFE0E\uFE0F]/g,'').trim();
const generalSource='./gift-icon-catalog.json';
const foodSource='./food-icon-catalog.json';
const emojiSource='./emoji-catalog.json';
const catalogs=new Map();
let picker;

function loadSource(path) {
  if(!catalogs.has(path)) {
    catalogs.set(path,fetch(path).then(async response=>{
      if(!response.ok) throw new Error('图标库暂时无法加载');
      const {groups,entries}=await response.json();
      return {groups,entries:entries.map(([group,glyph,name,keywords])=>({
        group,glyph,name,
        nameKey:normalize(name),
        glyphKey:normalize(glyph),
        search:normalize([glyph,name,keywords,path===foodSource?'':groups[group]].join(' '))
      }))};
    }).catch(error=>{
      catalogs.delete(path);
      throw error;
    }));
  }
  return catalogs.get(path);
}

async function loadCatalog(type) {
  if(type==='emoji') return loadSource(emojiSource);
  if(type==='food') return loadSource(foodSource);
  const [general,food]=await Promise.all([loadSource(generalSource),loadSource(foodSource)]);
  return {
    groups:[...general.groups,...food.groups],
    entries:[...general.entries,...food.entries.map(entry=>({...entry,group:entry.group+general.groups.length}))]
  };
}

function makePicker() {
  const dialog=document.createElement('dialog');
  dialog.className='emoji-picker';
  dialog.setAttribute('aria-labelledby','emoji-picker-title');
  dialog.innerHTML=[
    '<div class="emoji-picker-inner">',
    '  <header class="emoji-picker-header"><h2 id="emoji-picker-title">选择备用图标或 Emoji</h2><button class="secondary" type="button" data-emoji-close>关闭</button></header>',
    '  <div class="record-tabs icon-picker-tabs" aria-label="图标类型">',
    '    <button type="button" data-icon-catalog="icons" aria-pressed="true">备用图标</button>',
    '    <button type="button" data-icon-catalog="food" aria-pressed="false">食物图标</button>',
    '    <button type="button" data-icon-catalog="emoji" aria-pressed="false">Emoji</button>',
    '  </div>',
    '  <div class="emoji-picker-filters">',
    '    <label>搜索<input type="search" placeholder="例如：火锅、寿喜烧、礼盒" autocomplete="off" spellcheck="false" maxlength="80"></label>',
    '    <label>分类<select><option value="">全部分类</option></select></label>',
    '  </div>',
    '  <p class="emoji-picker-status" role="status"></p>',
    '  <div class="emoji-picker-results">',
    '    <div class="emoji-picker-grid" role="group" aria-label="搜索结果"></div>',
    '    <button class="secondary emoji-picker-more" type="button" hidden>显示更多</button>',
    '  </div>',
    '</div>'
  ].join('\n');
  document.body.append(dialog);
  const search=dialog.querySelector('input');
  const category=dialog.querySelector('select');
  const status=dialog.querySelector('[role=status]');
  const results=dialog.querySelector('.emoji-picker-results');
  const grid=dialog.querySelector('.emoji-picker-grid');
  const more=dialog.querySelector('.emoji-picker-more');
  const tabs=Array.from(dialog.querySelectorAll('[data-icon-catalog]'));
  let selection, activeCatalog, type='icons', matches=[], count=0;
  const displayed=new WeakMap();

  function addPage() {
    const fragment=document.createDocumentFragment();
    for(const entry of matches.slice(count,count+PAGE_SIZE)) {
      const {glyph,name}=entry;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.emoji=glyph;
      button.title=name;
      button.setAttribute('aria-label',type==='emoji'?name+' '+glyph:name);
      button.setAttribute('aria-pressed',String(selection.value===glyph));
      button.tabIndex=(!count&&!fragment.childElementCount)?0:-1;
      if(type!=='emoji') {
        button.innerHTML=fallbackIcon(glyph);
        const caption=document.createElement('span');
        caption.textContent=name;
        caption.setAttribute('aria-hidden','true');
        button.append(caption);
      } else button.textContent=glyph;
      displayed.set(button,entry);
      fragment.append(button);
    }
    count+=fragment.childElementCount;
    grid.append(fragment);
    more.textContent='显示更多';
    more.hidden=count>=matches.length;
  }

  function filter() {
    if(!activeCatalog) return;
    const group=category.value===''?null:Number(category.value);
    const query=normalize(search.value);
    const tokens=query.split(/\s+/).filter(Boolean);
    const exact=[], partial=[], keywords=[];
    for(const entry of activeCatalog.entries) {
      if(group!==null&&entry.group!==group) continue;
      if(!tokens.every(token=>entry.search.includes(token))) continue;
      if(query&&(entry.nameKey===query||entry.glyphKey===query)) exact.push(entry);
      else if(query&&entry.nameKey.includes(query)) partial.push(entry);
      else keywords.push(entry);
    }
    matches=[...exact,...partial,...keywords];
    count=0;
    grid.replaceChildren();
    results.scrollTop=0;
    status.textContent=matches.length?'共 '+number.format(matches.length)+' 项':'没有找到匹配的图标。';
    addPage();
  }

  async function showCatalog(next=type) {
    type=next;
    activeCatalog=null;
    dialog.dataset.catalog=type;
    for(const tab of tabs) tab.setAttribute('aria-pressed',String(tab.dataset.iconCatalog===type));
    category.disabled=true;
    category.replaceChildren(new Option('全部分类',''));
    grid.replaceChildren();
    status.textContent='正在加载图标库…';
    more.hidden=true;
    try {
      const data=await loadCatalog(next);
      if(!dialog.open||type!==next) return;
      activeCatalog=data;
      category.replaceChildren(new Option('全部分类',''),...data.groups.map((name,index)=>new Option(name,index)));
      category.disabled=false;
      filter();
    } catch {
      if(dialog.open&&type===next) {
        status.textContent='图标库加载失败，请重试。';
        more.textContent='重新加载';
        more.hidden=false;
      }
    }
  }

  function focusButton(button) {
    grid.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');
    button.tabIndex=0;
    button.focus();
  }
  for(const tab of tabs) tab.addEventListener('click',()=>{
    if(tab.dataset.iconCatalog!==type) void showCatalog(tab.dataset.iconCatalog);
  });
  dialog.querySelector('[data-emoji-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.isComposing) {
      event.preventDefault();
      dialog.close();
    }
  });
  search.addEventListener('input',event=>{if(!event.isComposing) filter();});
  search.addEventListener('compositionend',filter);
  category.addEventListener('change',filter);
  more.addEventListener('click',()=>{
    if(!activeCatalog) {void showCatalog();return;}
    const firstNew=count;
    addPage();
    if(grid.children[firstNew]) focusButton(grid.children[firstNew]);
  });
  grid.addEventListener('keydown',event=>{
    const buttons=Array.from(grid.children);
    const active=buttons.indexOf(event.target);
    if(active<0) return;
    const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const targets={ArrowRight:active+1,ArrowLeft:active-1,ArrowDown:active+cols,ArrowUp:active-cols,Home:0,End:buttons.length-1};
    if(!(event.key in targets)) return;
    event.preventDefault();
    if(buttons[targets[event.key]]) focusButton(buttons[targets[event.key]]);
  });
  grid.addEventListener('click',event=>{
    const entry=displayed.get(event.target.closest('[data-emoji]'));
    if(!entry) return;
    selection.choose(entry.glyph,entry.name);
    dialog.close();
  });

  return target=>{
    selection=target;
    search.value='';
    dialog.showModal();
    if(matchMedia('(pointer: fine)').matches) search.focus({preventScroll:true});
    void showCatalog();
  };
}

export function openEmojiPicker(target) {
  picker??=makePicker();
  picker(target);
}


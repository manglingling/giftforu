const paths={
  gifts:'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C1 8 5 0 9 4L12 9C23 8 19 0 15 4Z',
  exchange:'M4 7h16l-4-4M20 17H4l4 4',
  prizeRequests:'M3 4h18v13H9l-5 4V4M8 9h8M8 12h5',
  shipping:'M2 5h12v12H8M4 17H2V5M14 9h5l3 5v3h-2m-4 0h-2M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  itemHistory:'M4 4v6h6M4 10a9 9 0 1 1 1 7M12 7v5l4 2',
  activity:'M2 12h5l3-8 4 16 3-8h5',
  games:'M6 6h12q3 0 4 12-1 4-6-2H8q-5 6-6 2Q3 6 6 6M6 11h4M8 9v4M16 12h.2M18 10h.2',
  copy:'M4 5V3h16v2M12 3v18M8 21h8',
  pity:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h4m4 0h10M8 4v4h4V4zM13 10v4h4v-4zM7 16v4h4v-4z',
  links:'M9 8l3-3a5 5 0 0 1 7 7l-3 3M15 16l-3 3a5 5 0 0 1-7-7l3-3M8 16l8-8',
  account:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  logout:'M10 3H4v18h6M10 12h11m-4-4 4 4-4 4',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'
};
const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>';
const choices=(key,label,values)=>'<select data-filter="'+key+'" aria-label="'+label+'">'+
  Object.entries(values).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>';
const search=hint=>'<label class="desk-search">'+icon('search')+'<input type="search" data-filter="query" placeholder="'+hint+'" aria-label="'+hint+'" autocomplete="off"><kbd>/</kbd></label>';
const clear='<button type="button" class="desk-clear" data-clear-filters>重置筛选</button>';
export function catalogTools(exchange){
  const options={'':'全部状态',on:exchange?'开放兑换':'抽奖上架',off:exchange?'关闭兑换':'抽奖下架',low:'低库存 ≤ 5',out:'无库存',draft:'未保存'};
  return '<div class="desk-tools" data-tools="gifts">'+search('搜索名称或说明')+
    choices('grade','按等级筛选',{'':'全部等级',S:'S 级',A:'A 级',B:'B 级',C:'C 级'})+
    choices('status','按状态筛选',options)+
    choices('sort','奖品排序',{'':'默认排序',name:'按名称',stock:'库存从低到高',more:'库存从高到低',stars:'兑换星砂升序',cost:'兑换星砂降序',weight:'权重从高到低'})+
    '<output data-match></output>'+clear+'</div>';
}
export function queueTools(section){
  const ship=section==='shipping';
  return '<div class="desk-tools desk-queue" data-tools="'+section+'">'+search(ship?'搜索奖品、收件人、电话或运单':'搜索申请、集市或回复')+
    choices('status','按处理状态筛选',ship?{'':'全部状态',pending:'待发货',shipped:'已发货'}:{'':'全部状态',pending:'待审批',approved:'已批准',rejected:'已驳回'})+
    '<output data-match></output>'+clear+'</div><div data-no-results hidden>没有符合条件的记录</div>';
}
export function gameTools(){
  return '<div class="desk-games"><button type="button" class="secondary" data-games="1">全部允许</button>'+
    '<button type="button" class="secondary" data-games="0">全部关闭</button>'+
    '<button type="button" class="secondary" data-games="reset">还原设置</button>'+
    '<button type="submit" class="confirm">保存小游戏设置</button></div>';
}
const norm=value=>String(value??'').trim().normalize('NFKC').toLowerCase();
const address=item=>JSON.stringify([item.recipient,item.phone,item.address]);
const visibleChecks=group=>[...document.querySelectorAll('#admin-content [data-admin-pick="'+group+'"]')].filter(check=>!check.closest('[hidden]'));
const byOrder={
  name:(a,b)=>a.name.localeCompare(b.name,'zh-CN'), stock:(a,b)=>a.stock-b.stock,
  more:(a,b)=>b.stock-a.stock, stars:(a,b)=>a.stars-b.stars,
  cost:(a,b)=>b.stars-a.stars, weight:(a,b)=>b.weight-a.weight
};

export function createDesk({content,work,note,limit,updateAdminBatch,busy}){
  const nav=document.getElementById('admin-nav');
  const pages=[...nav.querySelectorAll('button')];
  for(const button of pages){
    button.insertAdjacentHTML('afterbegin',icon(button.dataset.page||'logout'));
    button.insertAdjacentHTML('beforeend','<b class="desk-badge" hidden></b>');
  }
  const filters=new Map(),queueDrafts=new Map(),ruleDrafts=new Map();
  let entries=[],visible=[],group='',key='',current='',exchange=false,controls,anchor=null,dirty=new Set();
  let gamesOriginal=[],gameDirty=false;
  const one=s=>content.querySelector(s);
  const many=s=>[...content.querySelectorAll(s)];
  const editor=()=>one('#desk-editor');
  const mixedDelivery=checks=>new Set(checks.map(check=>address(entries.find(e=>e.check===check).item))).size>1;
  function clear(){
    filters.clear();queueDrafts.clear();dirty.clear();ruleDrafts.clear();
    entries=[];visible=[];group='';current='';controls=null;anchor=null;
    gamesOriginal=[];gameDirty=false;
    work.classList.remove('desk-editing');
  }
  function mount(data,section,market){
    if(section==='pity'){
      for(const form of many('[data-task=odds],[data-task=pity]')){
        const edits=ruleDrafts.get(ruleKey(form))||{};
        for(const [name,value] of Object.entries(edits))form.elements[name].value=value;
        readRule(form);
      }
    }
    for(const button of pages){
      const badge=button.querySelector('b');
      const key=button.dataset.page;
      const items=key==='shipping'?data.shipping:key==='prizeRequests'?data.prize_requests:[];
      const count=items.filter(item=>item.status==='pending').length;
      badge.hidden=!count;badge.textContent=count||'';
    }
    const oldKey=key;
    controls=one('[data-tools]');
    group=controls?.dataset.tools||'';
    exchange=section==='exchange';
    key=group==='gifts'?section+':'+market:group;
    if(key!==oldKey)work.classList.remove('desk-editing');
    anchor=null;entries=[];visible=[];current='';
    if(section==='games')bindGames();
    else {gameDirty=false;gamesOriginal=[];}
    if(!controls)return;
    const items=group==='gifts'?data.gifts:group==='shipping'?data.shipping:data.prize_requests;
    const map=new Map(items.map(item=>[item.id,item]));
    const selector=group==='gifts'?'.admin-gift-list tbody tr':group==='shipping'?'[data-shipment]':'[data-request-id]';
    entries=many(selector).map(node=>{
      const id=node.dataset.shipment||node.dataset.requestId||node.querySelector('[data-edit]').dataset.edit;
      const item=map.get(id);
      const text=group==='gifts'?[item.name,item.description]:[item.name,item.description,item.reply,item.recipient,item.phone,item.address,item.carrier,item.tracking,node.innerText];
      return {item,node,check:node.querySelector('[data-admin-pick]'),search:norm(text.join(' '))};
    });
    if(group!=='gifts'){
      for(const {node,item} of entries){
        const draft=queueDrafts.get(item.id);
        if(item.status!=='pending'){queueDrafts.delete(item.id);continue;}
        if(draft)for(const [k,v] of Object.entries(draft)){
          const field=node.querySelector('[name="'+k+'"]');
          if(field)field.value=v;
        }
      }
    }
    for(const control of many('[data-filter]'))control.value=filters.get(key)?.[control.dataset.filter]||'';
    apply(false);
  }
  function apply(reset=true){
    const f=Object.fromEntries(many('[data-filter]').map(el=>[el.dataset.filter,el.value]));
    filters.set(key,f);
    const q=norm(f.query);
    const list=one('.admin-gift-list .table-scroll');
    const sorted=byOrder[f.sort]?[...entries].sort((a,b)=>byOrder[f.sort](a.item,b.item)):entries;
    if(list&&list.dataset.order!==f.sort){
      if(list.dataset.order||f.sort)list.querySelector('tbody').append(...sorted.map(e=>e.node));
      list.dataset.order=f.sort;
    }
    let removed=0;
    visible=sorted.filter(({item,node,search,check})=>{
      const status=group==='gifts'?{
        on:Boolean(exchange?item.exchange_enabled:item.active),off:!(exchange?item.exchange_enabled:item.active),
        out:item.stock===0,low:item.stock>0&&item.stock<=5,draft:dirty.has(item.id)
      }[f.status]:item.status===f.status;
      node.hidden=!!((q&&!search.includes(q))||(f.grade&&item.grade!==f.grade)||(f.status&&!status));
      if(node.hidden&&check?.checked){check.checked=false;removed++;}
      return !node.hidden;
    });
    one('[data-match]').textContent=visible.length+' / '+entries.length+' 件';
    one('[data-no-results]').hidden=visible.length>0;
    if(removed)note.textContent='已取消筛选范围外的 '+removed+' 项选择。';
    if(list&&reset)list.scrollTop=0;
    anchor=null;
    if(group!=='requests')updateAdminBatch(group);
    if(group==='gifts')updateSteps(current);
  }
  function neighbor(id,delta){
    const i=visible.findIndex(e=>e.item.id===id);
    if(i<0)return delta>0?visible[0]?.item.id:undefined;
    return visible[i+delta]?.item.id;
  }
  function updateSteps(id){
    current=id;
    const index=visible.findIndex(e=>e.item.id===id);
    one('[data-position]').textContent=index<0?(id?'筛选外':'新增'):(index+1)+' / '+visible.length;
    for(const btn of many('[data-step]'))btn.disabled=!neighbor(id,Number(btn.dataset.step));
    const next=one('[data-save-next]');
    if(next)next.disabled=!neighbor(id,1);
  }
  function markDrafts(drafts,id){
    const changed=dirty.size!==drafts.size||dirty.has(id)!==drafts.has(id);
    dirty=new Set(drafts.keys());
    if(group!=='gifts')return;
    one('.admin-gift-editor').classList.toggle('desk-dirty',dirty.has(id));
    one('[data-revert]').disabled=!dirty.has(id);
    if(changed||!controls.dataset.marked){
      controls.dataset.marked='1';
      for(const {item,node} of entries)node.classList.toggle('desk-draft',dirty.has(item.id));
      one('[data-new]').textContent=dirty.has(key)?'继续新增草稿':'＋ 新增奖品';
      if(filters.get(key)?.status==='draft')apply(false);
    }
  }
  function focusEditor(id,field='name'){
    work.classList.add('desk-editing');
    const entry=visible.find(e=>e.item.id===id);
    const list=one('.admin-gift-list .table-scroll');
    if(entry){
      const bounds=list.getBoundingClientRect(),row=entry.node.getBoundingClientRect(),head=list.querySelector('thead').offsetHeight;
      if(row.top<bounds.top+head)list.scrollTop+=row.top-bounds.top-head;
      else if(row.bottom>bounds.bottom)list.scrollTop+=row.bottom-bounds.bottom;
    }
    const input=editor().elements.namedItem(field);
    const pane=one('.admin-gift-editor');
    const narrow=matchMedia('(max-width:999px)').matches;
    if(narrow)window.scrollTo(0,0);
    else pane.scrollTop=0;
    if(!narrow||field!=='name'){
      input.focus({preventScroll:true});
      if(input.type==='number')input.select();
      const bounds=input.getBoundingClientRect();
      if(bounds.top<0||bounds.bottom>Math.min(innerHeight,pane.getBoundingClientRect().bottom)-65)input.scrollIntoView({block:'center'});
    }
  }
  const ruleKey=form=>form.dataset.task+':'+form.elements.market.value;
  function savedRule(form){ruleDrafts.delete(ruleKey(form));}
  function readRule(form){
    const edits={};
    for(const input of form.querySelectorAll('select,input[type=number]')){
      const original=input.tagName==='SELECT'?input.querySelector('[selected]').value:input.defaultValue;
      if(input.value!==original)edits[input.name]=input.value;
    }
    const changed=Object.keys(edits).length>0;
    form.classList.toggle('desk-unsaved',changed);
    if(changed)ruleDrafts.set(ruleKey(form),edits);
    else savedRule(form);
    if(form.dataset.task!=='odds')return;
    let total=0;
    for(const bar of form.querySelectorAll('.desk-meter i')){
      const units=Math.round(Number(form.elements[bar.dataset.grade].value)*100);
      bar.style.width=Math.max(0,units/100)+'%';
      total+=units;
    }
    const remaining=10000-total;
    const message=form.querySelector('[data-odds-total]');
    message.textContent='合计 '+total/100+'%'+(remaining?(remaining>0?' · 还差 ':' · 超出 ')+Math.abs(remaining)/100+'%':'');
    message.classList.toggle('desk-empty-stock',!!remaining);
    form.querySelector('.confirm').disabled=!!remaining;
    form.querySelector('[data-balance]').disabled=remaining+Math.round(form.elements.C.value*100)<0;
  }
  function bindGames(){
    gamesOriginal=many('[data-game-rule]');
    gameDirty=false;
    for(const row of gamesOriginal){
      const order=document.createElement('select');
      order.className='desk-order';
      order.setAttribute('aria-label','调整 '+row.querySelector('legend').textContent+' 的顺序');
      gamesOriginal.forEach((_,i)=>order.add(new Option('第 '+(i+1)+' 位',String(i))));
      row.querySelector('.admin-game-order').prepend(order);
    }
    renumber();
  }
  function renumber(){
    many('[data-game-rule]').forEach((row,i,all)=>{
      row.querySelector('.desk-order').value=String(i);
      row.querySelector('[data-game-move=up]').disabled=!i;
      row.querySelector('[data-game-move=down]').disabled=i===all.length-1;
    });
  }
  function setDays(days){
    const form=one('[data-history-filters]');
    if(days){
      const end=new Date(Date.now()+8*3600000);
      form.elements.to_date.value=end.toISOString().slice(0,10);
      end.setUTCDate(end.getUTCDate()-days+1);
      form.elements.from_date.value=end.toISOString().slice(0,10);
    }else{
      for(const field of form.querySelectorAll('input,select'))field.value='';
    }
    form.requestSubmit();
  }
  const queueSelector='[data-task=shipped],[data-task=prize-review]';
  function keepInputs(event){
    const field=event.target;
    if(field.matches('[data-filter]'))apply();
    if(['odds','pity'].includes(field.form?.dataset.task))readRule(field.form);
    if(field.form?.matches(queueSelector)){
      const id=field.form.elements.namedItem('item')?.value||field.form.elements.namedItem('id')?.value;
      if(id&&field.name)queueDrafts.set(id,{...queueDrafts.get(id),[field.name]:field.value});
    }
    if(field.form?.dataset.task==='games')gameDirty=true;
  }
  work.addEventListener('input',keepInputs);
  work.addEventListener('change',event=>{
    const field=event.target;
    if(field.matches('.desk-order')){
      const list=one('.admin-game-rules'),row=field.closest('[data-game-rule]');
      const remaining=many('[data-game-rule]').filter(el=>el!==row);
      list.insertBefore(row,remaining[Number(field.value)]||null);
      renumber();gameDirty=true;row.scrollIntoView({block:'nearest'});
    }
  });
  work.addEventListener('click',async event=>{
    if(busy())return;
    const hit=s=>event.target.closest(s);
    if(hit('[data-back-list]')){
      work.classList.remove('desk-editing');
      window.scrollTo(0,0);
    }
    const balance=hit('[data-balance]');
    if(balance){
      const form=balance.form;
      const other=['B','A','S'].map(g=>form.elements[g]);
      if(!other.every(input=>input.reportValidity()))return;
      const sum=other.reduce((n,input)=>n+Math.round(Number(input.value)*100),0);
      if(sum<=10000)form.elements.C.value=String((10000-sum)/100);
      readRule(form);
    }
    if(hit('[data-clear-filters]')){
      for(const field of many('[data-filter]'))field.value='';
      apply();
    }
    const check=hit('[data-admin-pick]');
    if(check){
      const checks=visibleChecks(group);
      if(event.shiftKey&&checks.includes(anchor)){
        const a=checks.indexOf(anchor),b=checks.indexOf(check);
        let total=checks.filter(c=>c.checked).length;
        for(const field of checks.slice(Math.min(a,b),Math.max(a,b)+1)){
          if(check.checked&&!field.checked&&total<limit){field.checked=true;total++;}
          if(!check.checked)field.checked=false;
        }
        updateAdminBatch(group);
      }
      anchor=check;
    }
    const uncheck=hit('[data-uncheck]');
    if(uncheck){
      for(const check of visibleChecks(group))check.checked=false;
      anchor=null;updateAdminBatch(group);
    }
    const shipment=hit('[data-shipment]'),ship=shipment&&entries.find(e=>e.node===shipment)?.item;
    if(ship&&hit('[data-pack]')){
      let total=0;
      for(const entry of visible){
        if(!entry.check)continue;
        entry.check.checked=address(entry.item)===address(ship)&&total<limit;
        if(entry.check.checked)total++;
      }
      updateAdminBatch('shipping');
      const form=one('[data-task=batch-shipped]');
      form.scrollIntoView({block:'center'});
      form.elements.carrier.focus({preventScroll:true});
      note.textContent='已在筛选结果内选中同一收件信息的 '+total+' 件礼物。';
    }
    const clip=hit('[data-clip]');
    if(clip){
      const value=clip.dataset.clip==='link'?clip.previousElementSibling.href:
        clip.dataset.clip==='tracking'?ship.tracking:[ship.recipient,ship.phone,ship.address].join(' ');
      try{await navigator.clipboard.writeText(value);note.textContent='已复制。';}
      catch{window.prompt('可手动复制以下内容',value);}
    }
    const range=hit('[data-days]');
    if(range)setDays(Number(range.dataset.days));
    const game=hit('[data-games]');
    if(game){
      if(game.dataset.games==='reset'){
        game.form.reset();one('.admin-game-rules').append(...gamesOriginal);
        renumber();gameDirty=false;
      }else{
        for(const toggle of many('[data-rule-enabled]'))toggle.checked=game.dataset.games==='1';
        gameDirty=true;
      }
    }
    if(hit('[data-game-move]')){queueMicrotask(renumber);gameDirty=true;}
  });
  document.addEventListener('keydown',event=>{
    if(work.hidden||busy()||event.isComposing||document.querySelector('dialog[open]'))return;
    if(event.key==='/'&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.target.matches('input,select,textarea,[contenteditable]')){
      const field=one('[data-filter=query],#copy-search,[name=query]');
      if(field){event.preventDefault();field.focus();field.select();}
    }
    if(event.key.toLowerCase()==='s'&&(event.ctrlKey||event.metaKey)){
      const form=one('[data-task=gift],[data-task=games],[data-task=copy]');
      if(!form)return;
      event.preventDefault();
      if(!form.getClientRects().length||event.target.closest('[data-task=batch-gifts],.desk-tools'))return;
      const save=form.querySelector('button[type=submit]')||one('.desk-editor-actions .confirm');
      if(save&&!save.disabled)form.requestSubmit(save);
    }
  });
  function protectGames(){return !gameDirty||confirm('小游戏设置尚未保存，确定放弃本次修改？');}
  function clearQueue(section){filters.delete(section);}
  function reviewed(id){queueDrafts.delete(id);}
  function hasDrafts(){return dirty.size>0||gameDirty||ruleDrafts.size>0||[...queueDrafts.values()].some(d=>Object.values(d).some(Boolean));}
  let timer;
  new MutationObserver(()=>{
    clearTimeout(timer);
    if(note.textContent&&!work.hidden)timer=setTimeout(()=>{note.textContent='';},6000);
  }).observe(note,{childList:true});
  return {mount,clear,clearQueue,visibleChecks,mixedDelivery,neighbor,updateSteps,markDrafts,focusEditor,protectGames,reviewed,savedRule,hasDrafts};
}

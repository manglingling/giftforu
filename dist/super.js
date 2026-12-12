import {escapeHtml as t, formLinks, request, workspaceUrl} from './api.js';

const login=document.getElementById('admin-login');
const content=document.getElementById('super-content');
const note=document.getElementById('admin-note');
const logout=document.getElementById('super-logout');
const operator=document.getElementById('super-operator');
let state, busy=false, focusWorkspace='';

const linkFields=(values=[],required=false)=>Array.from({length:4},(_,i)=>`<label>JS ${i+1}
  <input name="link" value="${t(values[i])}" maxlength="64" pattern="[a-zA-Z0-9_\\-]+" autocapitalize="off" spellcheck="false" ${required&&i===0?'required':''}>
</label>`).join('');

function linkRows(links) {
  return '<div class="admin-link-list">'+links.map(alias=>`<div><strong>${t(alias)}</strong>
    <a href="${workspaceUrl(alias)}" target="_blank" rel="noopener">玩家链接</a>
    <a href="${workspaceUrl(alias,true)}" target="_blank" rel="noopener">普通后台</a>
  </div>`).join('')+'</div>';
}

function initialFields(role,label) {
  return `<label>${label}账号<input name="${role}_username" autocomplete="off" required></label>
    <label>${label}密码<input name="${role}_password" type="password" autocomplete="new-password" required></label>`;
}

function resetForm(workspace, role, label) {
  return `<form class="gift-form admin-fields" data-action="reset-${role}" method="post">
    <h3>${label}账号</h3>
    <input type="hidden" name="id" value="${t(workspace.id)}">
    <label>账号<input name="username" value="${t(workspace[role])}" autocomplete="off" required></label>
    <label>新密码<input name="password" type="password" autocomplete="new-password" required></label>
    <button class="confirm">更新${label}账号密码</button>
  </form>`;
}

function workspaceCard(workspace) {
  const active=workspace.enabled;
  return `<details class="admin-card super-workspace" data-id="${t(workspace.id)}" ${workspace.id===focusWorkspace?'open':''}>
    <summary><span><strong>${t(workspace.label)}</strong><small>管理员 ${t(workspace.admin||'待设置')} · 主角 ${t(workspace.hero||'待设置')}</small></span>
      <span class="super-status" data-active="${Boolean(active)}">${active?'启用':'暂停'}</span></summary>
    ${workspace.legacy?'<p>这组也可以使用网站原来的玩家和后台链接。</p>':''}
    ${linkRows(workspace.links)}
    <form class="gift-form admin-fields" data-action="workspace" method="post">
      <h3>集市名称与访问链接</h3>
      <input type="hidden" name="id" value="${t(workspace.id)}">
      <label>集市名称<input name="label" maxlength="80" value="${t(workspace.label)}" required></label>
      <label>状态<select name="enabled"><option value="1" ${active?'selected':''}>启用</option><option value="0" ${active?'':'selected'}>暂停</option></select></label>
      ${linkFields(workspace.links,true)}
      <button class="confirm">保存集市</button>
    </form>
    <div class="super-reset">${resetForm(workspace,'admin','普通管理员')+resetForm(workspace,'hero','主角')}</div>
  </details>`;
}

function render() {
  login.hidden=Boolean(state);
  content.hidden=logout.hidden=operator.hidden=!state;
  if(!state) {content.replaceChildren();operator.textContent='';return;}
  operator.textContent=state.operator;
  const active=state.workspaces.filter(w=>w.enabled).length;
  content.innerHTML=`<div class="super-layout">
    <div class="super-overview">
      <h2>主角与管理员配对</h2>
      <p>已启用 ${active} 组，共 ${state.workspaces.length} 组。每组有一位主角和一位普通管理员。</p>
      ${state.workspaces.map(workspaceCard).join('')}
    </div>
    <div>
      <form class="gift-form admin-card" data-action="create" method="post">
        <h2>新增配对</h2>
        <label>集市名称<input name="label" maxlength="80" required></label>
        ${initialFields('admin','管理员')+initialFields('hero','主角')}
        <details><summary>可选的访问链接</summary><p>可填 1 至 4 个 js 值，留空时自动生成第一个。</p><div class="gift-form admin-fields">${linkFields()}</div></details>
        <button class="confirm">创建配对</button>
      </form>
      <form class="gift-form admin-card" data-action="limit" method="post">
        <h2>主角数量上限</h2>
        <label>同时启用的主角数量<input name="cap" type="number" min="0" max="1000000" value="${state.cap}" required></label>
        <p>填 0 时可以按需新增或启用集市。</p>
        <button class="confirm">保存上限</button>
      </form>
      <details class="admin-card">
        <summary>超级管理员账号</summary>
        <form class="gift-form" data-action="credentials" method="post">
          <label>账号<input name="username" value="${t(state.operator)}" maxlength="48" autocomplete="username" required></label>
          <label>当前密码<input name="current" type="password" autocomplete="current-password" required></label>
          <label>新密码<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>
          <button class="confirm">更新超级管理员账号</button>
        </form></details>
    </div></div>`;
}

function signedOut(message='') {
  state=null;
  render();
  note.textContent=message;
}

async function refresh() {
  state=await request('super');
  render();
}

login.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  busy=true;
  const button=event.submitter;
  if(button) button.disabled=true;
  note.textContent='';
  try {
    await request('super/login','',Object.fromEntries(new FormData(login)));
    login.reset();
    await refresh();
  } catch(error) {signedOut(error.message);}
  finally {busy=false;if(button) button.disabled=false;}
});

content.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  const form=event.target, action=form.dataset.action, button=event.submitter;
  const data=Object.fromEntries(new FormData(form));
  if(action==='create'||action==='workspace') {
    data.links=formLinks(form);
    delete data.link;
  }
  if(action==='workspace') data.enabled=Number(data.enabled);
  if(action==='limit') data.cap=Number(data.cap);
  busy=true;
  if(button) button.disabled=true;
  note.textContent='';
  try {
    const result=await request('super/'+action,'',data);
    if(action==='credentials') {signedOut('已更新，请重新登录。');return;}
    focusWorkspace=result.id||data.id||focusWorkspace;
    await refresh();
    note.textContent=action==='create'?'已创建配对。':'已保存。';
  } catch(error) {
    if(error.status===401) signedOut(error.message);
    else note.textContent=error.message;
  } finally {busy=false;if(button) button.disabled=false;}
});

logout.addEventListener('click',async()=>{
  if(busy) return;
  busy=true;
  try {await request('super/logout','',{});signedOut();}
  catch(error) {if(error.status===401) signedOut();else note.textContent=error.message;}
  finally {busy=false;}
});

try {await refresh();} catch(error) {signedOut(error.status===401?'':error.message);}


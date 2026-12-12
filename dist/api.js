export const PRIZE_GRADES = ['C','B','A','S'];

export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let aliases=new URLSearchParams(location.search).getAll('js');
export let workspaceAlias=aliases[0]?.trim().toLowerCase()??'';
let workspaceId='';

function scopeQuery() {
  const query=new URLSearchParams(aliases.map(value=>['js',value]));
  return query.size?'?'+query:'';
}

export function workspaceUrl(alias, admin=false) {
  return (admin?'/admin':'/')+(alias?'?'+new URLSearchParams({js:alias}):'');
}

export function useWorkspaceAlias(alias) {
  aliases=[alias];
  workspaceAlias=alias;
  const url=new URL(location.href);
  url.searchParams.delete('js');
  url.searchParams.set('js',alias);
  history.replaceState(null,'',url);
}

export const formLinks=form=>new FormData(form).getAll('link').map(link=>link.trim()).filter(Boolean);

function failure(message, code) {
  return Object.assign(new Error(message), {code});
}

export async function request(path,token='',body,playerMutation=false) {
  const superRoute=path==='super'||path.startsWith('super/');
  const headers=token?{Authorization:`Bearer ${token}`} : {};
  if(workspaceId&&!superRoute) headers['X-Bazaar-Workspace']=workspaceId;
  const options={cache:'no-store',headers};
  if(body!==undefined) {
    headers['Content-Type']='application/json';
    options.method='POST';
    options.body=JSON.stringify(playerMutation?{...body,request:crypto.randomUUID()}:body);
  }
  for(let attempt=0;attempt<(playerMutation?2:1);attempt++) {
    let result;
    try { result=await fetch(`/api/${path}${superRoute?'':scopeQuery()}`,{...options,signal:AbortSignal.timeout(12000)}); }
    catch { if(playerMutation&&attempt===0) continue; throw failure('无法连接集市服务器，请稍后重试。','errNetwork'); }
    let parsed;
    try { parsed=await result.json(); }
    catch { throw failure('集市服务暂不可用，请稍后重试。','errServer'); }
    if(!result.ok) {
      const error=new Error(parsed.error??'请求未完成，请重试。');
      error.status=result.status;
      error.code=parsed.code||'errRequest';
      error.values=parsed.values;
      throw error;
    }
    if(!superRoute&&parsed.workspace?.id) workspaceId=parsed.workspace.id;
    return parsed;
  }
}

export const giftImage = hash => /^[0-9a-f]{64}$/.test(hash||'') ? '/api/media/'+hash+scopeQuery() : '';
export const loadCopy = () => fetch('./copy.json').then(response=>response.json());
export const fillCopy = (value, fields={}) => value.replace(/\{([a-z]+)\}/g,(match,key)=>fields[key]??match);

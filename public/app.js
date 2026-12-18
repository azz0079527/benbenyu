// In-memory editing ownership. These tokens are not project revision numbers.
function createDraftLifecycle(){
 const records=new WeakMap();
 function state(project){
  if(!project)return null;
  let value=records.get(project);
  if(!value){value={phase:'active',token:{},writes:new Set(),queued:0,unconfirmed:false,conflict:false};records.set(project,value);}
  return value;
 }
 const capture=project=>({project,token:state(project)?.token});
 const active=project=>!!project&&state(project).phase==='active';
 const accepts=(ticket,current)=>!!ticket&&ticket.project===current&&active(current)&&state(current).token===ticket.token;
 function queue(project){const value=state(project);value.queued++;return ()=>{value.queued--;};}
 function writing(project){
  const value=state(project);let finish;
  const pending=new Promise(resolve=>{finish=resolve;});value.writes.add(pending);
  return ()=>{value.writes.delete(pending);finish();};
 }
 function prepare(project,dirty){
  const value=state(project);
  if(value.phase!=='active')return false;
  value.unconfirmed=!!dirty||value.queued>0||value.writes.size>0;
  value.phase='preparing';value.token={};return true;
 }
 function edited(project){const value=state(project);if(value.phase==='preparing')value.unconfirmed=true;}
 function unsaved(project,dirty){const value=state(project);return !!dirty||!!value&&(value.queued>0||value.phase==='preparing'&&value.unconfirmed);}
 async function waitWrites(project){const value=state(project);while(value.writes.size)await Promise.allSettled([...value.writes]);}
 function cancel(project){const value=state(project);const dirty=value.unconfirmed;value.phase='active';value.token={};value.unconfirmed=false;return dirty;}
 function invalidate(project){const value=state(project);value.phase='invalid';value.token={};}
 return {state,capture,active,accepts,queue,writing,prepare,edited,unsaved,waitWrites,cancel,invalidate};
}

import {directionFields,directionForDisplay,directionId,manualStyle,normalizeDirection,selectedDirection,updateManualStyle} from './visual-directions.js';
/* Shared navigation icons only; product content icons are unchanged. */
globalThis.ShelfieNavigation={icon(name){const paths={"home":"<path d=\"m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9\"/>","store":"<path d=\"M4 10v11h16V10M3 5h18l-1 5a3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-4 0L3 5ZM5 5l1-3h12l1 3M9 21v-7h6v7\"/>","image":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"8\" cy=\"8\" r=\"1.5\"/><path d=\"m3 17 5-5 4 4 4-6 5 6\"/>","video":"<rect x=\"3\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"m15 10 6-4v12l-6-4\"/>","layout":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 8h18M10 8v13\"/>","spark":"<path d=\"m10 3 2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5ZM20 2v5M17.5 4.5h5\"/>","user":"<circle cx=\"12\" cy=\"7\" r=\"3.5\"/><path d=\"M4 21c0-4 3.6-7 8-7s8 3 8 7\"/>","users":"<circle cx=\"8\" cy=\"7\" r=\"3\"/><circle cx=\"18\" cy=\"8\" r=\"2.5\"/><path d=\"M2 21v-1a6 6 0 0 1 12 0v1M15 15a5 5 0 0 1 7 5v1\"/>","works":"<g fill=\"currentColor\" stroke=\"none\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/></g>","upload":"<path d=\"M12 17V3m-6 6 6-6 6 6M3 16v5h18v-5\"/>","heart":"<path d=\"M20.7 5.3a5 5 0 0 0-7.1 0L12 6.9l-1.6-1.6a5 5 0 0 0-7.1 7.1L12 21l8.7-8.6a5 5 0 0 0 0-7.1Z\"/>","layers":"<rect x=\"3\" y=\"9\" width=\"16\" height=\"12\" rx=\"1.5\"/><path d=\"M5 9V5h16v12M7 5V2h15v11\"/>","file":"<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"2\"/><path d=\"M8 7h8M8 11h8M8 15h8M8 19h5\"/>","sliders":"<path d=\"M3 7h4m4 0h10M3 17h10m4 0h4\"/><circle cx=\"9\" cy=\"7\" r=\"2\"/><circle cx=\"15\" cy=\"17\" r=\"2\"/>","order":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9h18M7 14h5M7 17h3\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 6v6l4 2\"/>"};return '<svg class="navigation-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.user)+'</svg>';}};
/* SUBACCOUNTS MODULE START */
/* Subaccounts page uses existing server-enforced account and billing permissions. */
(()=>{
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=v=>Number(v||0).toLocaleString('zh-CN');
const D=v=>v?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}):'—';
const I=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${{wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 8V5a2 2 0 0 1 2-2h12M21 11h-5v5h5M17 13.5h.01"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m3 10v-3a6 6 0 0 0-3-5"/>',chart:'<path d="M4 3v17h17M8 15V9m5 6V5m5 10v-4"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6"/>'}[name]}</svg>`;
let context={account:{}},data=null,error='',loading=false,sequence=0,search='',status='all',page=1,dialog=null;
const active=()=>location.hash.split('/')[0]==='#my'&&location.hash.split('/')[1]==='accounts';
const permission=p=>context.account.permissions?.includes(p);
const manage=()=>context.account.role==='admin'&&permission('users');
async function request(url,body){const r=await fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const value=await r.json();if(!r.ok)throw Error(value.error||'请求失败，请稍后重试');return value;}
function title(){return `<header class="sa-heading"><div><div class="my-breadcrumb">我的空间 <span>/</span> 子账号管理</div><div class="sa-title"><h2>子账号管理</h2><span>账号与权限</span></div><p>管理成员账号信息、登录状态与积分使用。</p></div><button class="sa-refresh" data-sa-action="refresh" ${loading?'disabled':''}>${I('refresh')}刷新数据</button></header>`;}
function render(ctx){context=ctx;return `<div class="sa-page" data-sa-page>${content()}</div>`;}
function content(){if(!manage())return title()+`<section class="sa-no-access">${I('users')}<h3>当前账号没有子账号管理权限</h3><p>请联系管理员创建账号或调整访问权限。你的作品和素材仍按账号独立保存。</p><a class="my-secondary" href="#my/profile">查看我的账号</a></section>`;if(error&&!data)return title()+`<div class="sa-error" role="alert">${E(error)}<button data-sa-action="refresh">重新加载</button></div>`;if(!data)return title()+'<div class="sa-loading" role="status">正在读取账号与积分信息…</div>';const users=data.users.filter(u=>u.role!=='admin'),enabled=users.filter(u=>!u.disabled).length,total=users.reduce((n,u)=>n+Number(u.wallet?.totalSpent||0),0),wallet=data.summary.wallet||{};return title()+`<section class="sa-overview" aria-label="账号概览"><article><span class="sa-stat-icon">${I('wallet')}</span><div><p>当前账号可用积分</p><strong>${N(wallet.balance)}<small>积分</small></strong><span>当前账号：${E(context.account.name||context.account.username)}</span></div><a href="#membership">去充值 ↗</a></article><article><span class="sa-stat-icon">${I('users')}</span><div><p>成员账号数量</p><strong>${N(users.length)}<small>个账号</small></strong><span><i></i>${enabled} 个启用 · ${users.length-enabled} 个停用</span></div><button class="my-primary" data-sa-action="create">${I('plus')}创建子账号</button></article><article><span class="sa-stat-icon">${I('chart')}</span><div><p>成员累计消耗</p><strong>${N(total)}<small>积分</small></strong><span>按各账号实际结算统计</span></div><button class="sa-stat-link" data-sa-action="ledger" ${!permission('ledger')?'disabled title="当前角色没有积分流水查看权限"':''}>查看消耗记录 ↗</button></article></section><div class="sa-info">${I('info')}<p>成员使用各自的积分余额，素材与作品独立保存。当前版本暂不支持主账号积分共享、每日/月度配额和团队资产库权限。</p></div>${error?`<div class="sa-error" role="alert">${E(error)}<button data-sa-action="refresh">重试</button></div>`:''}<section class="sa-list"><div class="sa-list-toolbar"><div><h3>账号列表 <span>${users.length+1}</span></h3><p>当前账号及本机普通用户账号</p></div><div class="sa-filters"><label class="sa-search">${I('search')}<input type="search" data-sa-search aria-label="搜索成员账号" placeholder="搜索名称或账号" value="${E(search)}"></label><select data-sa-status aria-label="筛选账号状态"><option value="all" ${status==='all'?'selected':''}>全部状态</option><option value="active" ${status==='active'?'selected':''}>已启用</option><option value="disabled" ${status==='disabled'?'selected':''}>已停用</option></select></div></div><div data-sa-results>${results()}</div></section><p class="sa-footer-note">账号操作立即生效。停用账号和重置密码会结束该账号的现有登录会话。</p>`;}
function list(){return [data.users.find(u=>u.id===context.account.id)||{...context.account,wallet:data.summary.wallet},...data.users.filter(u=>u.role!=='admin')].filter(u=>(status==='all'||(status==='disabled')===!!u.disabled)&&(!search||[u.name,u.username,u.note].join(' ').toLowerCase().includes(search.toLowerCase())));}
function results(){const users=list();page=Math.max(1,Math.min(page,Math.ceil(users.length/10)||1));return `<div class="sa-table-wrap"><table class="sa-table"><thead><tr><th>账户角色 / 基本信息</th><th>账号状态</th><th>积分余额 / 使用方式</th><th>资产访问</th><th>累计消耗</th><th>创建日期</th><th>账号操作</th></tr></thead><tbody>${users.slice((page-1)*10,page*10).map(row).join('')||`<tr><td colspan="7"><div class="sa-empty">没有匹配的账号<button data-sa-action="clear">清除筛选</button></div></td></tr>`}</tbody></table></div><div class="sa-pagination"><span>共 ${users.length} 个账号</span><div><button data-sa-page="${page-1}" ${page===1?'disabled':''}>上一页</button><span>${page} / ${Math.ceil(users.length/10)||1}</span><button data-sa-page="${page+1}" ${page*10>=users.length?'disabled':''}>下一页</button></div></div>`;}
function row(u){const own=u.id===context.account.id;return `<tr><td><div class="sa-person"><span class="sa-avatar ${own?'sa-avatar-own':''}">${E((u.name||u.username||'我').slice(0,1))}</span><div><div class="sa-person-name"><strong>${E(u.name||u.username)}</strong><span>${own?'当前账号':'成员账号'}</span></div><small>${E(u.username)}</small>${u.note?`<small class="sa-note" title="${E(u.note)}">${E(u.note)}</small>`:''}</div></div></td><td><span class="sa-status ${u.disabled?'is-disabled':''}"><i></i>${u.disabled?'已停用':'已启用'}</span></td><td><b class="sa-points">${N(u.wallet?.balance)}<small>积分</small></b><span class="sa-cell-note">独立积分 · 未开启共享</span>${!own&&permission('points')?`<button class="sa-text" data-sa-action="points" data-sa-id="${E(u.id)}">调整积分</button>`:''}</td><td><span class="sa-asset-label">个人素材与作品</span><span class="sa-cell-note">团队共享暂未开放</span></td><td><b class="sa-spent">${N(u.wallet?.totalSpent)}</b><span class="sa-cell-note">积分</span></td><td class="sa-date">${D(u.createdAt)}</td><td>${own?'<span class="sa-cell-note">当前登录账号</span><a class="sa-text" href="#my/profile">账号设置 ↗</a>':`<div class="sa-actions"><button data-sa-action="edit" data-sa-id="${E(u.id)}">编辑资料</button><button data-sa-action="password" data-sa-id="${E(u.id)}">重置密码</button><button data-sa-action="status" data-sa-id="${E(u.id)}" class="${u.disabled?'':'sa-danger'}">${u.disabled?'启用账号':'停用账号'}</button></div>`}</td></tr>`;}
function paint(){const host=document.querySelector('[data-sa-page]');if(host&&active())host.innerHTML=content();}
function paintResults(){const host=document.querySelector('[data-sa-results]');if(host)host.innerHTML=results();}
async function mount(ctx){context=ctx;if(!manage())return;const id=++sequence;loading=true;try{const [overview,summary]=await Promise.all([request('/api/admin/overview'),request('/api/account/summary')]);if(id!==sequence||!active())return;data={users:overview.users,summary};error='';}catch(e){if(id===sequence)error=e.message;}finally{if(id===sequence){loading=false;paint();}}}
function closeDialog(){dialog?.close();}
function openDialog(heading,description,html){closeDialog();const d=document.createElement('dialog');d.className='sa-dialog';const titleId='sa-dialog-title';d.setAttribute('aria-labelledby',titleId);d.innerHTML=`<header><div><h2 id="${titleId}">${heading}</h2><p>${description}</p></div><button type="button" class="sa-close" aria-label="关闭子账号面板">×</button></header>${html}`;document.body.append(d);dialog=d;d.querySelector('.sa-close').onclick=()=>d.close();d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;});d.addEventListener('cancel',e=>{if(d.querySelector('form')?.dataset.pending)e.preventDefault();});d.showModal();return d;}
function field(label,name,value='',options=''){return `<label class="sa-field"><span>${label}</span><input name="${name}" value="${E(value)}" ${options}></label>`;}
function passwordFields(){return field('新密码','password','','type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="设置 8–128 位密码"')+field('确认密码','confirm','','type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="再次输入密码"')+'<label class="sa-show-password"><input type="checkbox" data-sa-show-password>显示密码</label>';}
function footer(label){return `<p class="sa-form-error" role="alert" aria-live="polite"></p><footer><button type="button" class="my-secondary" data-sa-cancel>取消</button><button type="submit" class="my-primary">${label}</button></footer>`;}
function formDialog(action,u){let heading,desc,fields,submit;
if(action==='create'){heading='创建子账号';desc='创建可独立登录的成员账号，初始积分为 0。';submit='创建账号';fields=field('显示名称','name','','maxlength="40" autocomplete="off" placeholder="填写成员姓名或名称"')+field('登录账号','username','','required minlength="3" maxlength="32" pattern="[a-zA-Z0-9][a-zA-Z0-9_.\\-]{2,31}" autocomplete="off" placeholder="3–32 位字母、数字、下划线、点或短横线"')+passwordFields();}
if(action==='edit'){heading='编辑账号资料';desc=`登录账号：${E(u.username)}。登录账号保持不变。`;submit='保存资料';fields=field('显示名称','name',u.name,'required maxlength="40"')+`<label class="sa-field"><span>备注</span><textarea name="note" maxlength="500" rows="3" placeholder="填写账号用途或成员说明">${E(u.note)}</textarea></label>`;}
if(action==='password'){heading='重置密码';desc=`为 ${E(u.name||u.username)} 设置新密码。保存后，该账号需重新登录。`;submit='确认重置';fields=passwordFields();}
if(action==='status'){heading=u.disabled?'启用账号':'停用账号';desc=`${E(u.name||u.username)}（${E(u.username)}）`;submit=u.disabled?'确认启用':'确认停用';fields=`<p class="sa-confirm-note">${u.disabled?'启用后，该成员可以使用原账号和密码登录。':'停用后，该成员将无法登录，现有登录会话会结束。已保存的作品、素材和积分会保留。'}</p>`;}
if(action==='points'){heading='调整成员积分';desc=`${E(u.name||u.username)} · 当前余额 ${N(u.wallet?.balance)} 积分`;submit='确认调整';fields=field('调整积分','amount','','type="number" required step="1" min="-1000000000" max="1000000000" placeholder="正数增加，负数扣减"')+field('调整原因','reason','','required maxlength="150" placeholder="填写调整用途，保留记录"')+'<p class="sa-confirm-note">此操作为管理员积分调整，不会从当前账号余额转出，也不代表开启积分共享。</p>';}
const d=openDialog(heading,desc,`<form class="sa-form">${fields}${footer(submit)}</form>`),form=d.querySelector('form'),idempotency=crypto.randomUUID();d.querySelector('[data-sa-cancel]').onclick=()=>d.close();d.querySelector('[data-sa-show-password]')?.addEventListener('change',e=>{for(const input of d.querySelectorAll('input[name=password],input[name=confirm]'))input.type=e.target.checked?'text':'password';});
form.addEventListener('submit',async e=>{e.preventDefault();if(form.dataset.pending)return;const values=Object.fromEntries(new FormData(form)),err=form.querySelector('[role=alert]');err.textContent='';if(['create','password'].includes(action)&&values.password!==values.confirm){err.textContent='两次输入的密码不一致。';form.elements.confirm.focus();return;}if(action==='points'&&(!Number.isSafeInteger(Number(values.amount))||!Number(values.amount)||!values.reason.trim())){err.textContent='请填写非零整数积分及调整原因。';return;}if(action==='edit'&&!values.name.trim()){err.textContent='请填写显示名称。';return;}
form.dataset.pending='true';const buttons=[...d.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);const button=form.querySelector('[type=submit]');button.textContent='正在保存…';try{let result;if(action==='create')result=await request('/api/auth/users',{username:values.username.trim(),name:values.name.trim(),password:values.password});else if(action==='edit')await request(`/api/auth/users/${encodeURIComponent(u.id)}/profile`,{name:values.name.trim(),note:values.note.trim()});else if(action==='password')await request(`/api/auth/users/${encodeURIComponent(u.id)}/password`,{password:values.password});else if(action==='status')await request(`/api/auth/users/${encodeURIComponent(u.id)}/status`,{disabled:!u.disabled});else await request(`/api/admin/users/${encodeURIComponent(u.id)}/points`,{amount:Number(values.amount),reason:values.reason.trim(),requestId:idempotency});form.reset();d.close();context.toast(action==='create'?'成员账号已创建':action==='password'?'密码已重置':action==='status'?(u.disabled?'账号已启用':'账号已停用'):action==='points'?'积分已调整':'资料已保存');await mount(context);}catch(ex){err.textContent=ex.message;}finally{delete form.dataset.pending;buttons.forEach(b=>b.disabled=false);button.textContent=submit;}});
form.querySelector('input:not([type=checkbox]),textarea')?.focus();}
function thisMonth(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'}).format(new Date()).replace('/','-');}
async function ledgerDialog(){if(!permission('ledger'))return;const monthNow=thisMonth();let ledgerPage=1,ledgerSeq=0;const d=openDialog('积分消耗记录','查看各账号的独立积分流水；当前版本不提供主账号共享扣费。',`<div class="sa-ledger-filters"><label>统计月份<input type="month" data-sa-month value="${monthNow}" max="${monthNow}" required></label><label>账号<select data-sa-user><option value="">全部成员</option>${data.users.filter(u=>u.role!=='admin').map(u=>`<option value="${E(u.id)}">${E(u.name||u.username)}</option>`).join('')}<option value="${E(context.account.id)}">当前账号</option></select></label></div><div data-sa-ledger-body></div>`);d.classList.add('sa-ledger-dialog');
async function draw(){const seq=++ledgerSeq,host=d.querySelector('[data-sa-ledger-body]'),month=d.querySelector('[data-sa-month]').value,user=d.querySelector('[data-sa-user]').value;if(!month){host.textContent='请选择统计月份。';return;}const [year,m]=month.split('-').map(Number),last=new Date(Date.UTC(year,m,0)).getUTCDate(),params=new URLSearchParams({from:month+'-01',to:month+'-'+last,page:String(ledgerPage)});if(user)params.set('userId',user);host.innerHTML='<p class="sa-loading" role="status">正在读取积分记录…</p>';try{const result=await request('/api/admin/ledger?'+params);if(seq!==ledgerSeq||!d.isConnected)return;const names=new Map(data.users.map(u=>[u.id,u.name||u.username]));host.innerHTML=`<div class="sa-ledger-caption">共 ${result.total} 条记录 · 金额为各账号实际记账</div><div class="sa-table-wrap"><table class="sa-table"><thead><tr><th>账号</th><th>操作 / 原因</th><th>变动积分</th><th>结算消耗</th><th>日期</th></tr></thead><tbody>${result.items.map(r=>`<tr><td>${E(names.get(r.userId)||'已归档账号')}</td><td><strong>${E(({adjust:'积分调整',reserve:'任务预扣',consume:'任务结算',refund:'失败退回',expire:'积分到期'})[r.type]||r.type)}</strong><span class="sa-cell-note">${E(r.reason)}</span></td><td>${r.amount>0?'+':''}${N(r.amount)}</td><td>${r.type==='consume'?N(r.cost):'—'}</td><td>${D(r.createdAt)}</td></tr>`).join('')||'<tr><td colspan="5"><div class="sa-empty">该月份暂无积分记录</div></td></tr>'}</tbody></table></div><div class="sa-pagination"><span>第 ${ledgerPage} 页</span><div><button data-sa-ledger-prev ${ledgerPage<=1?'disabled':''}>上一页</button><button data-sa-ledger-next ${ledgerPage*25>=result.total?'disabled':''}>下一页</button></div></div>`;host.querySelector('[data-sa-ledger-prev]').onclick=()=>{ledgerPage--;void draw();};host.querySelector('[data-sa-ledger-next]').onclick=()=>{ledgerPage++;void draw();};}catch(ex){if(d.isConnected)host.innerHTML=`<div class="sa-error" role="alert">${E(ex.message)}<button data-sa-ledger-retry>重试</button></div>`,host.querySelector('[data-sa-ledger-retry]').onclick=()=>void draw();}}
d.querySelectorAll('input,select').forEach(el=>el.onchange=()=>{ledgerPage=1;void draw();});await draw();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-sa-action],[data-sa-page]');if(!b||!active()||!manage())return;const action=b.dataset.saAction;if(b.dataset.saPage){page=Number(b.dataset.saPage);paintResults();return;}if(action==='refresh'){void mount(context);return;}if(action==='clear'){search='';status='all';page=1;paint();return;}if(action==='ledger'){void ledgerDialog();return;}const user=data?.users.find(u=>u.id===b.dataset.saId&&u.role!=='admin'&&u.id!==context.account.id);if(action==='create'||user){if(action==='points'&&!permission('points'))return;formDialog(action,user);}});
document.addEventListener('input',e=>{if(e.target.matches('[data-sa-search]')){search=e.target.value;page=1;paintResults();}});
document.addEventListener('change',e=>{if(e.target.matches('[data-sa-status]')){status=e.target.value;page=1;paintResults();}});
window.addEventListener('hashchange',()=>{if(!active()){++sequence;closeDialog();}});
globalThis.ShelfieSubaccounts={render,mount};
})();

/* SUBACCOUNTS MODULE END */
/* MY MODULE START */
(()=>{
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const groups=[['个人资产',[['works','我的创作','▦'],['uploads','我的上传','↥'],['favorites','我的收藏','♡']]],['团队资产库',[['materials','商品素材库','▧'],['team','团队创作记录','▤']]],['账号与管理',[...(document.documentElement.hasAttribute('data-shelfie-user-site')?[]:[['accounts','子账号管理','♙']]),['profile','账号设置','☷'],['orders','我的订单','▣'],['points','积分记录','◷']]]];
const titles=Object.fromEntries(groups.flatMap(g=>g[1].map(i=>[i[0],i[1]])));
const kinds=[['highlights','一键卖点图'],['closeup','一键细节特写图'],['whitebg','一键白底图'],['retouch','产品精修'],['all','全部'],['sets','电商套图'],['aplus','A+详情页'],['clothing','服装套图'],['replica','图像复刻'],['smart','智能创作'],['anyedit','万能改图'],['video','视频创作']];
let ctx,kind='all',media='all',query='',from='',to='',page=1,lastSection='',saved=[],account={},remote={},requestId=0;
const section=()=>location.hash.split('/')[1] in titles?location.hash.split('/')[1]:'works';
const key=()=>`shelfie-my-favorites:${account.id||'local'}`;
const stamp=s=>s?new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
const number=v=>v===undefined?'—':Number(v).toLocaleString('zh-CN');
async function get(url){const r=await fetch(url);const data=await r.json();if(!r.ok)throw Error(data.error||'加载失败');return data;}
function reset(){kind='all';media='all';query='';from='';to='';page=1;}
function render(context){ctx=context;const s=section();if(s!==lastSection){reset();lastSection=s;remote={};}return `<section class="my-module"><div class="my-directory-switcher"><button class="my-directory-toggle" data-my-directory-toggle aria-expanded="false" aria-controls="my-directory-panel">${globalThis.ShelfieNavigation.icon(({works:"works",uploads:"upload",favorites:"heart",materials:"layers",team:"file",accounts:"users",profile:"sliders",orders:"order",points:"clock"})[s])}<span class="my-directory-name">${titles[s]}</span><span class="my-directory-hint">切换</span><svg class="my-directory-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="my-directory-backdrop" data-my-directory-backdrop aria-hidden="true"></div><nav id="my-directory-panel" class="my-subnav" aria-label="我的二级目录"><h1>我的</h1>${groups.map(([title,items])=>`<div class="my-nav-group"><h2>${title}${title==='团队资产库'?'<small>企业</small>':''}</h2>${items.map(([id,label,icon])=>`<a href="#my/${id}" ${s===id?'aria-current="page"':''}><span aria-hidden="true">${globalThis.ShelfieNavigation.icon(({works:"works",uploads:"upload",favorites:"heart",materials:"layers",team:"file",accounts:"users",profile:"sliders",orders:"order",points:"clock"})[id])}</span>${label}</a>`).join('')}</div>`).join('')}<div class="my-space-note"><i></i> 本机创作空间</div></nav></div><div class="my-content" data-my-content>${body()}</div></section>`;}
function rows(){const byJob=new Map(ctx.state.jobs.filter(j=>j.resultId).map(j=>[j.resultId,j])),projects=new Map(ctx.state.projects.map(p=>[p.id,p]));return ctx.state.assets.filter(a=>!a.deleted&&(section()==='uploads'?a.source==='upload':section()==='favorites'?saved.includes(a.id):['ai','demo'].includes(a.source)||byJob.has(a.id))).map(a=>{const job=byJob.get(a.id),project=projects.get(job?.projectId);return {a,job,project,kind:project?.kind||job?.kind||''};}).sort((a,b)=>new Date(b.a.createdAt)-new Date(a.a.createdAt));}
function head(note,actions=''){return `<header class="my-heading"><div><div class="my-breadcrumb">我的空间 <span>/</span> ${titles[section()]}</div><h2>${titles[section()]}</h2><p>${note}</p></div>${actions}</header>`;}
function blank(title,note,action=''){return `<div class="my-empty"><span aria-hidden="true">${section()==='favorites'?'♡':'▧'}</span><h3>${title}</h3><p>${note}</p>${action}</div>`;}
function body(){const s=section();if(!['works','uploads','favorites'].includes(s))return management();const all=rows(),list=all.filter(({a,kind:k,project,job})=>(kind==='all'||k===kind)&&(media==='all'||a.mime?.startsWith(media+'/'))&&(!from||a.createdAt>=from)&&(!to||a.createdAt.slice(0,10)<=to)&&(!query||[a.name,project?.name,job?.title].join(' ').toLowerCase().includes(query.toLowerCase())));page=Math.min(page,Math.max(1,Math.ceil(list.length/24)));
return head(s==='uploads'?'管理上传的商品素材，让每一次创作都有据可循。':s==='favorites'?'收藏喜欢的作品，随时找回创作灵感。':'每一份创意，都在这里。查看作品，继续你的创作。',s==='uploads'?'<button class="my-primary" data-action="upload-library">＋ 上传素材</button>':'<a class="my-primary" href="#home">＋ 开始创作</a>')+`<input id="library-upload" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>${s!=='uploads'?`<div class="my-kind-tabs" role="tablist" aria-label="创作类型">${kinds.map(([id,label])=>`<button role="tab" aria-selected="${kind===id}" data-my-kind="${id}">${label}</button>`).join('')}</div>`:''}<div class="my-toolbar"><div class="my-media" aria-label="作品媒体类型">${[['all','全部'],['image','图片'+(s==='uploads'?'':'作品')],['video','视频'+(s==='uploads'?'':'作品')],['audio','音频'+(s==='uploads'?'':'作品')]].map(([id,label])=>`<button data-my-media="${id}" aria-pressed="${media===id}">${label}</button>`).join('')}</div><div class="my-date"><label>开始日期<input type="date" data-my-date="from" aria-label="开始日期" value="${from}" ${to?`max="${to}"`:''}></label><span>至</span><label>结束日期<input type="date" data-my-date="to" aria-label="结束日期" value="${to}" ${from?`min="${from}"`:''}></label></div><button class="my-clear" data-my-reset>清除筛选</button></div><div class="my-list-heading"><span>共 <b>${list.length}</b> ${s==='uploads'?'份素材':'份作品'}</span><label class="my-search"><span aria-hidden="true">⌕</span><input data-my-search type="search" placeholder="搜索作品、商品或企划" aria-label="搜索作品、商品或企划" value="${E(query)}"></label></div><div data-my-results>${list.length?`<div class="my-grid">${list.slice((page-1)*24,page*24).map(card).join('')}</div><div class="my-pagination"><span>共 ${list.length} 条</span><button data-my-page="${page-1}" ${page<=1?'disabled':''}>上一页</button><span>${page} / ${Math.ceil(list.length/24)}</span><button data-my-page="${page+1}" ${page*24>=list.length?'disabled':''}>下一页</button></div>`:blank(all.length?'没有符合条件的作品':s==='favorites'?'还没有收藏作品':s==='uploads'?'上传你的第一份素材':'你的第一份作品，从这里开始',all.length?'试试其他分类、关键词或时间范围。':s==='favorites'?'在“我的创作”中点击收藏，即可在这里找到。':s==='uploads'?'支持 JPG、PNG、WebP，单张不超过 10MB。':'上传商品，在工作台完成生成后，作品会自动归档。',s==='favorites'?'<a class="my-secondary" href="#my/works">浏览我的创作</a>':'<a class="my-secondary" href="#home">前往创作工作台 →</a>')}</div>`;}
function card({a,job,project,kind:k}){return `<article class="my-card"><div class="my-cover"><button class="my-image" data-action="preview" data-id="${E(a.id)}" aria-label="预览 ${E(a.name)}"><img src="${E(a.url)}" alt="${E(a.name)}" loading="lazy" decoding="async"></button><span class="my-tag">${E(section()==='uploads'?'上传素材':a.source==='demo'?'演示作品':kinds.find(x=>x[0]===k)?.[1]||'图片作品')}</span><button class="my-favorite ${saved.includes(a.id)?'is-saved':''}" data-my-favorite="${E(a.id)}" aria-pressed="${saved.includes(a.id)}" aria-label="${saved.includes(a.id)?'取消收藏':'收藏'} ${E(a.name)}">${saved.includes(a.id)?'♥':'♡'}</button><div class="my-card-actions"><button data-action="preview" data-id="${E(a.id)}">放大预览</button><a href="${E(a.url)}?download" download>下载 ↓</a></div></div><div class="my-card-info"><strong title="${E(a.name)}">${E(a.name)}</strong><p title="${E(project?.name||'')}">${E(project?.name||'本机素材库')}</p><div><time>${stamp(a.createdAt)}</time>${job?.projectId?`<button data-action="open-project" data-id="${E(job.projectId)}">继续创作 ↗</button>`:`<button data-action="rename-asset" data-id="${E(a.id)}">重命名</button>`}</div></div></article>`;}
function management(){const s=section();if(['materials','team'].includes(s))return head('集中管理团队的商品资料与创作记录。')+blank('团队空间暂未开通','当前作品与素材按账号独立保存。团队共享资产需要接入团队权限服务。','<a class="my-secondary" href="#my/uploads">管理我的素材 →</a>');if(s==='accounts')return globalThis.ShelfieSubaccounts.render({account,toast:ctx.toast});if(s==='profile')return globalThis.ShelfieProfile.render();if(remote.error)return head('查看账号的真实交易与积分信息。')+blank('暂时无法加载',remote.error,'<button class="my-secondary" data-my-retry>重新加载</button>');if(!remote.loaded)return head('查看账号的真实交易与积分信息。')+'<div class="my-loading" role="status">正在加载…</div>';if(s==='orders'){const orders=remote.data;return head('查看充值订单及到账状态。','<a class="my-primary" href="#membership">会员充值 ↗</a>')+(orders.items?.length?`<div class="my-table-wrap"><table class="my-table"><thead><tr><th>订单 / 套餐</th><th>金额</th><th>积分</th><th>状态</th><th>创建时间</th></tr></thead><tbody>${orders.items.map(o=>`<tr><td><strong>${E(o.planName||o.packageName)}</strong><small>${E(o.id)}</small></td><td>¥${(o.amountCents/100).toFixed(2)}</td><td>${number(o.points)}</td><td><span class="my-order-state">${E(({pending:'待付款 / 待核实',paid:'已到账',cancelled:'已取消',refunded:'已退款'})[o.status]||o.status)}</span></td><td>${stamp(o.createdAt)}</td></tr>`).join('')}</tbody></table></div><div class="my-pagination"><span>共 ${orders.total} 个订单</span><button data-my-order-page="${page-1}" ${page<=1?'disabled':''}>上一页</button><span>第 ${page} 页</span><button data-my-order-page="${page+1}" ${page*25>=orders.total?'disabled':''}>下一页</button></div>`:blank('还没有充值订单','充值后，你的订单与到账状态会显示在这里。'));}const w=remote.data.wallet||{};return head('查看积分余额与消耗，所有数值来自当前账号。','<a class="my-primary" href="#membership">充值积分 ↗</a>')+`<div class="my-wallet"><section class="my-balance"><span>可用积分</span><strong>${number(w.balance)}</strong><p>用于商品图片与创意生成</p></section>${[['membershipBalance','会员积分'],['permanentBalance','永久积分'],['reserved','任务预扣'],['totalSpent','累计消耗'],['totalGranted','累计发放']].map(([key,label])=>`<section><span>${label}</span><strong>${number(w[key])}</strong></section>`).join('')}</div><div class="my-notice">任务成功后结算预扣积分，失败后退还。当前服务提供积分概览，逐笔流水请在运营后台核对。</div>`;}
function repaint(){const host=document.querySelector('[data-my-content]');if(host)host.innerHTML=body();}
async function load(){const s=section(),id=++requestId;try{const [auth]=await Promise.all([import('/auth.js')]);account=auth.currentAccount()||{};if(s==='accounts'){repaint();await globalThis.ShelfieSubaccounts.mount({account,toast:ctx.toast});return;}try{const value=JSON.parse(localStorage.getItem(key())||'[]');saved=Array.isArray(value)?value.filter(x=>typeof x==='string'):[];}catch{saved=[];}if(['orders','points'].includes(s)){const data=await get(s==='orders'?'/api/account/orders?page='+page:'/api/account/summary');if(id!==requestId||section()!==s)return;remote={loaded:true,data};}if(section()===s)repaint();}catch(e){if(id===requestId){remote={error:e.message};repaint();}}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-my-kind],[data-my-media],[data-my-reset],[data-my-favorite],[data-my-page],[data-my-order-page],[data-my-retry]');if(!b||!document.querySelector('.page-my'))return;if(b.dataset.myKind){kind=b.dataset.myKind;page=1;}if(b.dataset.myMedia){media=b.dataset.myMedia;page=1;}if(b.hasAttribute('data-my-reset'))reset();if(b.dataset.myFavorite){const id=b.dataset.myFavorite,old=saved;saved=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];try{localStorage.setItem(key(),JSON.stringify(saved));ctx.toast(saved.includes(id)?'已收藏':'已取消收藏');}catch{saved=old;ctx.toast('收藏保存失败，请检查浏览器存储空间');}}if(b.dataset.myPage)page=Number(b.dataset.myPage);if(b.dataset.myOrderPage){page=Number(b.dataset.myOrderPage);remote={};repaint();void load();return;}if(b.hasAttribute('data-my-retry')){remote={};repaint();void load();return;}repaint();});
document.addEventListener('change',e=>{if(!e.target.dataset.myDate)return;if(e.target.dataset.myDate==='from')from=e.target.value;else to=e.target.value;if(from&&to&&from>to){to=from;}page=1;repaint();});
document.addEventListener('input',e=>{if(!e.target.hasAttribute('data-my-search'))return;query=e.target.value;page=1;const start=e.target.selectionStart;repaint();const input=document.querySelector('[data-my-search]');input?.focus();try{input?.setSelectionRange(start,start);}catch{}});
document.addEventListener('keydown',e=>{const b=e.target.closest('[data-my-kind]');if(!b||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const items=[...b.parentElement.querySelectorAll('button')],i=e.key==='Home'?0:e.key==='End'?items.length-1:(items.indexOf(b)+(e.key==='ArrowRight'?1:-1)+items.length)%items.length;e.preventDefault();const id=items[i].dataset.myKind;items[i].click();document.querySelector(`[data-my-kind="${id}"]`)?.focus();});
globalThis.ShelfieMy={render,mount:load};

// Keep the existing routes; opening the directory never navigates.
function setDirectoryOpen(open,restoreFocus=false){
 const host=document.querySelector('.my-directory-switcher');if(!host)return;
 const toggle=host.querySelector('[data-my-directory-toggle]');
 open=Boolean(open&&matchMedia('(max-width:680px)').matches);
 host.classList.toggle('is-open',open);toggle.setAttribute('aria-expanded',String(open));
 host.style.setProperty('--my-directory-bottom',`${toggle.getBoundingClientRect().bottom}px`);
 const content=document.querySelector('[data-my-content]');if(content)content.inert=open;
 if(restoreFocus)toggle.focus();
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-my-directory-toggle]')){const host=e.target.closest('.my-directory-switcher');setDirectoryOpen(!host.classList.contains('is-open'));}
 else if(e.target.closest('[data-my-directory-backdrop]'))setDirectoryOpen(false,true);
 else if(e.target.closest('.my-directory-switcher .my-subnav a'))setDirectoryOpen(false);
});
document.addEventListener('keydown',e=>{
 const host=document.querySelector('.my-directory-switcher.is-open');if(!host)return;
 if(e.key==='Escape'){e.preventDefault();setDirectoryOpen(false,true);}
 if(e.key==='Tab'){const items=[host.querySelector('[data-my-directory-toggle]'),...host.querySelectorAll('.my-subnav a')],first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
window.addEventListener('hashchange',()=>setDirectoryOpen(false));
matchMedia('(max-width:680px)').addEventListener('change',()=>setDirectoryOpen(false));

})();
/* MY MODULE END */
/* HOME MODULE START */
const {renderHome}=(()=>{
// Homepage catalogs come from the same configuration as the workbenches.

const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${{image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M8 7h.01',spark:'m12 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2z',file:'M6 2h8l4 4v16H6zM14 2v5h4M9 11h6m-6 4h6',arrow:'M4 12h16m-6-6 6 6-6 6',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'}[name]||'M4 4h16v16H4z'}"/></svg>`;
const data={tab:'sets',brief:'',selections:{},files:[],urls:[],platform:'',market:'',language:'',model:'',resolution:'1K',ratio:'1:1',quantity:1,mode:'confirm',caseFilter:'all',panel:'directions'};
let context,pending=false;
const catalog=()=>data.tab==='aplus'?context.config.aplusModules||[]:context.config.outputTypes||[];
const selected=()=>data.selections[data.tab]||[];
const mainTabs=()=>context.modules.filter(t=>['sets','smart','aplus'].includes(t.id));
const info=()=>context.modules.find(t=>t.id===data.tab);
const options=(values,current,placeholder)=>values.map(v=>`<option value="${escape(v)}" ${v===current?'selected':''}>${escape(v||placeholder)}</option>`).join('');
function picker(key,label,values,placeholder){return `<label><select data-home-setting="${key}" aria-label="${label}">${options(values,data[key],placeholder)}</select></label>`;}
function normalize(){
 if(!context.config.markets[data.market])data.market=Object.keys(context.config.markets)[0];
 const platforms=context.config.markets[data.market]||[];if(!platforms.includes(data.platform))data.platform=platforms[0]||'';
 if(!context.config.languages.includes(data.language))data.language=context.config.languages[0];
 if(!context.config.ratios.includes(data.ratio))data.ratio=context.config.ratios[0];
 const available=catalog();if(!data.selections[data.tab])data.selections[data.tab]=available.slice(0,data.tab==='aplus'?5:4).map(t=>t.id);
 data.selections[data.tab]=selected().filter(id=>available.some(t=>t.id===id));
}
function typeButton(t){return `<button data-home-type="${escape(t.id)}" title="${escape(t.goal||t.description||t.name)}" aria-pressed="${selected().includes(t.id)}">${escape(t.name)}</button>`;}
function renderHome(ctx){
 context=ctx;normalize();const smart=data.tab==='smart',module=info();
 return '<section class="home-stage" aria-labelledby="home-title"><div class="home-workbench-intro"><h1 id="home-title">创作工作台</h1><p class="home-subtitle">上传商品或选择方向，在工作台完善方案并生成图片。</p></div><div class="home-composer"><div class="home-composer-top"><div class="home-tabs" role="tablist" aria-label="创作方式">'+mainTabs().map(t=>'<button role="tab" aria-selected="'+(data.tab===t.id)+'" data-home-tab="'+t.id+'" tabindex="'+(data.tab===t.id?'0':'-1')+'">'+escape(t.name)+'</button>').join('')+'</div></div><div class="home-editor"><div class="home-input-row"><label class="home-upload" title="上传商品图片（选填）">'+(data.urls.length?'<img src="'+data.urls[0]+'" alt="已上传商品预览"><span class="home-file-count">'+data.files.length+' 张</span>':icon('image')+'<strong>上传商品 · 选填</strong><span>JPG / PNG / WebP</span>')+'<input type="file" id="home-upload" accept="image/png,image/jpeg,image/webp" multiple aria-label="上传产品图"></label><div class="home-description"><div class="home-description-title"><label for="home-brief">'+(smart?'创意描述':'商品卖点与描述')+'</label></div><textarea id="home-brief" maxlength="'+(smart?4000:6000)+'" placeholder="'+(smart?'描述场景、光线、构图和画面效果，参考图可选。':'填写商品名称、材质和卖点，也可以进入工作台后补充。')+'">'+escape(data.brief)+'</textarea><div class="home-file-list">'+data.files.map((f,i)=>'<button data-home-remove="'+i+'" title="移除 '+escape(f.name)+'">'+escape(f.name)+' ×</button>').join('')+'</div></div></div></div><div class="home-controls"><p>也可先不上传，直接进入</p><button class="home-start" data-home-start '+(pending?'disabled':'')+'>'+(pending?'正在进入…':'进入'+escape(module.name))+icon('arrow')+'</button></div><p class="home-inline-error" role="alert"></p></div><nav class="home-compact-tools" aria-label="更多创作入口"><span>更多工具</span>'+ctx.modules.filter(t=>!['sets','smart','aplus'].includes(t.id)).map(t=>'<a href="#'+escape(t.id)+'">'+escape(t.name)+' ↗</a>').join('')+'</nav></section>'+discovery(ctx);
}
function homeShell(){return '';}
function repaint(){const el=document.querySelector('.page-home #content');if(el)el.innerHTML=renderHome(context);}
function error(message){const el=document.querySelector('.home-inline-error');if(el)el.textContent=message;}
function addFiles(files){for(const f of files){if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10*1024*1024){context.toast('请选择 10MB 以内的 JPG、PNG 或 WebP 图片');continue;}if(data.files.length>=6){context.toast('首页最多上传 6 张图片，可在工作台继续管理');break;}if(data.files.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified))continue;data.files.push(f);data.urls.push(URL.createObjectURL(f));}repaint();}
document.addEventListener('input',e=>{if(e.target.id==='home-brief')data.brief=e.target.value;if(e.target.dataset.homeSetting==='quantity')data.quantity=Number(e.target.value);});
document.addEventListener('change',e=>{const key=e.target.dataset.homeSetting;if(key){data[key]=key==='quantity'?Number(e.target.value):e.target.value;if(key==='market')repaint();}if(e.target.id==='home-upload'){addFiles([...e.target.files]);e.target.value='';}});
document.addEventListener('dragover',e=>{if(e.target.closest('.home-editor'))e.preventDefault();});
document.addEventListener('drop',e=>{if(e.target.closest('.home-editor')){e.preventDefault();addFiles([...e.dataTransfer.files]);}});
async function start(analyze=false){
 if(pending)return;
 if(analyze&&!data.files.length){error('请先上传商品图片。');return;}
 if(data.tab==='smart'&&(!Number.isInteger(data.quantity)||data.quantity<1||data.quantity>20)){error('出图数量需为 1–20 张。');return;}
 if(analyze&&!context.settings.textReady){error('文本服务暂未就绪，请联系管理员配置后使用 AI 帮写。');return;}
 pending=true;let failure='';repaint();try{await context.start({...data,selected:[...selected()],analyze});}catch(e){failure=e.message;context.toast(e.message);}finally{pending=false;if(document.querySelector('.page-home')){repaint();if(failure)error(failure);}} 
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-home-tab],[data-home-type],[data-home-remove],[data-home-help],[data-home-start]');if(!b||pending)return;
 if(b.dataset.homeTab){data.tab=b.dataset.homeTab;repaint();return;}
 if(b.dataset.homeType){const id=b.dataset.homeType,values=selected();if(!values.includes(id)&&values.length>=25){context.toast('最多选择 25 张出图任务');return;}data.selections[data.tab]=values.includes(id)?values.filter(t=>t!==id):[...values,id];document.querySelectorAll('[data-home-type]').forEach(el=>el.setAttribute('aria-pressed',String(selected().includes(el.dataset.homeType))));document.querySelector('#home-count').textContent=selected().length;return;}
 if(b.dataset.homeRemove!==undefined){const i=Number(b.dataset.homeRemove);URL.revokeObjectURL(data.urls[i]);data.urls.splice(i,1);data.files.splice(i,1);repaint();return;}
 if(b.hasAttribute('data-home-help'))void start(true);
 if(b.hasAttribute('data-home-start'))void start();
});

function discovery(ctx){
 const assets=new Map((ctx.assets||[]).filter(a=>!a.deleted&&a.mime?.startsWith('image/')).map(a=>[a.id,a]));
 const projects=new Map((ctx.projects||[]).map(p=>[p.id,p]));
 const jobs=(ctx.jobs||[]).filter(j=>j.status==='succeeded'&&j.mode!=='demo'&&assets.has(j.resultId));
 const image=(a,alt,loading='lazy')=>a?'<img class="" src="'+escape(a.url)+'?thumb" alt="'+escape(alt)+'" loading="'+loading+'" decoding="async">':'';
 const heading=(id,title,note,link)=>'<div class="home-section-heading"><p id="'+id+'">'+note+'</p>'+link+'</div>';
 const link=(href,text)=>'<a class="home-section-link" href="#'+href+'">'+text+' '+icon('arrow')+'</a>';
 const types=['poster','scene','benefit','specs'].map(id=>ctx.config.outputTypes.find(t=>t.id===id)).filter(Boolean);
 const cards=types.map(t=>{
  const job=jobs.find(j=>j.task?.typeId===t.id),source=job?.assetIds?.map(id=>assets.get(id)).find(Boolean),result=assets.get(job?.resultId);
  return '<button class="home-feature-card" data-home-preset="'+escape(t.id)+'"><div class="home-comparison">'+(result?'<div class="home-before">'+image(source,'商品原图','eager')+'<span>原图</span></div><span class="home-comparison-arrow">→</span><div class="home-after">'+image(result,t.name+'作品','eager')+'<span>生成效果</span></div>':'<div class="home-feature-empty">'+icon('image')+'<strong>'+escape(t.name)+'</strong><span>上传商品，开启创作</span></div>')+'</div><div class="home-feature-body"><strong>'+escape(t.name)+'</strong><span>使用此方向 '+icon('arrow')+'</span></div></button>';
 }).join('');
 const jobsById=new Map(jobs.map(j=>[j.id,j]));
 const batches=(ctx.batches||[]).map(b=>{const results=(b.jobIds||[]).map(id=>jobsById.get(id)).filter(Boolean);return {b,results,kind:b.snapshot?.kind||projects.get(b.projectId)?.kind||'sets'};}).filter(x=>x.results.length>=2);
 const kinds=[...new Set(batches.map(x=>x.kind))],names={sets:'商品套图',aplus:'A+ 详情页',clothing:'服装商拍',replica:'爆款复刻',highlights:'一键卖点图',closeup:'一键细节特写图',whitebg:'一键白底图',retouch:'产品精修',smart:'智能创作',anyedit:'AI 修图'};
 if(data.caseFilter!=='all'&&!kinds.includes(data.caseFilter))data.caseFilter='all';
 const cases=batches.filter(x=>data.caseFilter==='all'||x.kind===data.caseFilter).slice(0,6).map(({b,results,kind})=>{
  const original=results[0].assetIds?.map(id=>assets.get(id)).find(Boolean);
  return '<article class="home-case-card"><div class="home-case-art"><div class="home-case-original">'+image(original,'商品原图')+'<span>原图</span></div><div class="home-case-results">'+results.slice(0,4).map(j=>'<button data-action="preview" data-id="'+escape(j.resultId)+'" aria-label="查看'+escape(assets.get(j.resultId)?.name||'生成作品')+'">'+image(assets.get(j.resultId),assets.get(j.resultId)?.name)+'</button>').join('')+'</div><span class="home-case-count">'+results.length+' 张成图</span></div><div class="home-case-body"><span>'+escape(names[kind]||kind)+'</span><h3>'+escape(b.projectName||'商品视觉企划')+'</h3><div><button data-action="preview" data-id="'+escape(results[0].resultId)+'">查看作品</button><button data-action="restore-batch" data-id="'+escape(b.id)+'">再次创作 '+icon('arrow')+'</button></div></div></article>';
 }).join('');

 const templates=(ctx.config.templates||[]).map(t=>'<button class="home-workflow-card" data-home-template="'+escape(t.id)+'" style="--template-ground:'+escape(t.color||'#e9eee7')+'"><div class="home-workflow-art"><span>'+escape(t.tag)+'</span><strong>'+escape(t.style)+'</strong><div class="home-workflow-pages">'+Array.from({length:Math.min(t.count,8)},(_,n)=>'<i style="--page:'+n+'"></i>').join('')+'</div><small>风格参数模板 · '+t.count+' 张</small></div><div class="home-workflow-body"><strong>'+escape(t.title)+'</strong><span>使用模板 '+icon('arrow')+'</span></div></button>').join('');
 const panels={
  directions:heading('home-images-title','推荐方向','选择方向后，直接进入工作台补充商品资料。',link('sets','全部方向'))+'<div class="home-feature-grid">'+cards+'</div>',
  templates:heading('home-templates-title','工作流模板','带入视觉风格与张数，再完善商品资料。',link('templates','全部模板'))+'<div class="home-workflow-grid">'+templates+'</div>',
  recent:heading('home-cases-title','最近作品','查看生成结果，或带入原方案继续创作。',link('history','全部历史'))+'<div class="home-case-filters" role="group" aria-label="作品分类">'+['all',...kinds].map(k=>'<button data-home-filter="'+escape(k)+'" aria-pressed="'+(data.caseFilter===k)+'">'+escape(k==='all'?'全部作品':names[k]||k)+'</button>').join('')+'</div>'+(cases?'<div class="home-case-grid">'+cases+'</div>':'<div class="home-cases-empty">完成一组商品图后，作品会自动展示在这里。<a href="#sets">开始商品套图 →</a></div>')
 };
 return '<div class="home-discovery"><div class="home-discovery-tabs" role="tablist" aria-label="创作资源">'+[['directions','推荐方向'],['templates','模板'],['recent','最近作品']].map(([id,title])=>'<button id="home-resource-'+id+'" role="tab" data-home-panel="'+id+'" aria-selected="'+(data.panel===id)+'" aria-controls="home-resource-content" tabindex="'+(data.panel===id?'0':'-1')+'">'+title+'</button>').join('')+'</div><section class="home-discovery-section" id="home-resource-content" role="tabpanel" aria-labelledby="home-resource-'+data.panel+'">'+panels[data.panel]+'</section></div>';

}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-home-preset],[data-home-template],[data-home-filter],[data-home-panel]');if(!b||pending)return;
 if(b.dataset.homePreset){data.tab='sets';data.selections.sets=[b.dataset.homePreset];normalize();await start();return;}
 if(b.dataset.homePanel){data.panel=b.dataset.homePanel;repaint();document.querySelector('[data-home-panel="'+data.panel+'"]')?.focus({preventScroll:true});return;}
 if(b.dataset.homeFilter){const top=window.scrollY;data.caseFilter=b.dataset.homeFilter;repaint();window.scrollTo(0,top);}
 if(b.dataset.homeTemplate){pending=true;try{await context.applyTemplate(b.dataset.homeTemplate);}catch(err){context.toast(err.message);}finally{pending=false;}}
});

document.addEventListener('keydown',e=>{
 const b=e.target.closest('[data-home-panel],[data-home-tab]');if(!b||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 const attr=b.hasAttribute('data-home-panel')?'data-home-panel':'data-home-tab',items=[...b.parentElement.querySelectorAll('['+attr+']')];
 const index=e.key==='Home'?0:e.key==='End'?items.length-1:(items.indexOf(b)+(e.key==='ArrowRight'?1:-1)+items.length)%items.length;
 e.preventDefault();const id=items[index].getAttribute(attr);items[index].click();document.querySelector('['+attr+'="'+id+'"]')?.focus({preventScroll:true});
});

document.addEventListener('click',e=>{const menu=document.querySelector('.online-service-header .home-service-menu[open]');if(menu&&!menu.contains(e.target))menu.open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.online-service-header .home-service-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();}}});

return {renderHome};})();
/* HOME MODULE END */
const clothingWorkbench=ctx=>globalThis.ShelfieClothing.workbench(ctx);
const bindClothing=ctx=>globalThis.ShelfieClothing?.bind(ctx);
/* Public integration seam. Supply authenticated data through update(); never trust
   this display state for billing, entitlement or check-in authorization. */
(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let model = {activity:{label:'活动专区',badge:'活动'},points:null,checkedIn:false,account:{name:'我的账号',avatarUrl:''},inviteBadge:'返现'};
  let adapter = null;
  let pending = new Set();
  const icons = {gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8C3 8 5 0 9 3l3 5Zm0 0c9 0 7-8 3-5l-3 5Z"/>',support:'<path d="M4 13v-2a8 8 0 0 1 16 0v6c0 3-4 4-7 4M4 11H2v7h4v-7Zm16 0h2v7h-4v-7Z"/>'};
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.gift}</svg>`;
  const button = (action, content, cls='') => `<button type="button" class="service-control ${cls}" data-service-action="${action}" ${pending.has(action)?'disabled aria-busy="true"':''}>${content}</button>`;

  const menuPaths={checkin:'<rect x="4.25" y="5.5" width="15.5" height="14.5" rx="2"/><path d="M8 3.5v4M16 3.5v4M4.25 10h15.5M8.5 15.25l2.3 2.3 4.9-5.2"/>',activity:'<rect x="3.75" y="7.25" width="16.5" height="9.5" rx="2"/><path d="M9.25 7.25v9.5" stroke-dasharray="1.7 1.7"/>',invite:'<circle cx="9" cy="8" r="2.5"/><path d="M5.4 18c.35-2.85 2.05-4.35 3.6-4.35s3.25 1.5 3.6 4.35M16.5 10.25v6M13.5 13.25h6"/>',support:'<path d="M5.75 13v-1.1a6.25 6.25 0 0 1 12.5 0V13"/><rect x="3.85" y="12.5" width="3.4" height="5.4" rx="1.5"/><rect x="16.75" y="12.5" width="3.4" height="5.4" rx="1.5"/><path d="M20.15 17.9c0 1.5-1.2 2.6-2.6 2.6H15.5"/>'};
  const menuIcon=name=>'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+menuPaths[name]+'</svg>';
  function activityMenu(open){
   const reward=Number.isFinite(model.checkin?.reward)?model.checkin.reward:null;
   const title=model.checkedIn?'今日已签到':reward===null?'每日签到':'签到领 '+reward+' 积分';
   const subtitle=reward===null?'每日限领一次':'每日可领 '+reward+' 积分';
   return '<details class="home-service-menu"'+(open?' open':'')+'><summary><span>活动与签到</span><svg class="activity-menu-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></summary><div class="activity-light-menu" aria-label="活动与签到"><button type="button" class="activity-checkin-row" data-service-action="checkin" '+(pending.has('checkin')?'disabled aria-busy="true"':'')+'><span class="activity-checkin-icon">'+menuIcon('checkin')+'</span><span class="activity-checkin-copy"><strong>'+title+'</strong><small>'+subtitle+'</small></span><span class="'+(model.checkedIn?'activity-checkin-done':'activity-checkin-sign')+'">'+(model.checkedIn?'已签':'签')+'</span></button><hr>'+[['activity','活动专区'],['invite','邀请送积分'],['support','联系客服']].map(([action,label])=>'<button type="button" class="activity-menu-row" data-service-action="'+action+'" '+(pending.has(action)?'disabled aria-busy="true"':'')+'>'+menuIcon(action)+'<span>'+label+'</span></button>').join('')+'</div></details>';
  }

  function safeAvatar(url){if(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)&&url.length<=180000)return escape(url);try{const parsed=new URL(url,location.origin);return /^https?:$/.test(parsed.protocol)?escape(parsed.href):'';}catch{return '';}}
  function render(menuOpen=false){
    const points = Number.isFinite(model.points)&&model.points>=0 ? new Intl.NumberFormat('zh-CN').format(model.points) : '—';
    const avatar = model.account.avatarUrl && safeAvatar(model.account.avatarUrl);
    return ((!globalThis.location?.hash||globalThis.location.hash.startsWith('#home'))?'<span class="home-topbar-label">Shelfie / 创作工作台</span>':'')+'<nav class="service-right" aria-label="账号与服务">'+activityMenu(menuOpen)+'<div class="service-wallet">'+button('points','积分 <b>'+points+'</b>','service-points')+button('membership','会员充值','service-membership')+'</div>'+button('account','<span class="service-account-portrait pf-frame-'+(Number.isInteger(model.account.avatarFrame)&&model.account.avatarFrame>=0&&model.account.avatarFrame<=9?model.account.avatarFrame:0)+'">'+(avatar?'<img src="'+avatar+'" alt="'+escape(model.account.name||'我的头像')+'">':'<span aria-hidden="true">'+escape((model.account.name||'我').slice(0,1))+'</span>')+'</span>','service-avatar').replace('data-service-action="account"','aria-label="我的账号" title="我的账号" data-service-action="account"')+'</nav>';
  }
  function repaint(){
    for(const header of document.querySelectorAll('[data-services-header]')){
      const menu=header.querySelector('.home-service-menu');
      header.innerHTML=render(menu?.open);
    }
  }
  function update(patch={}){model={...model,...patch,activity:{...model.activity,...patch.activity},account:{...model.account,...patch.account}};repaint();}
  document.addEventListener('click',async event=>{
    const target=event.target.closest('[data-service-action]');if(!target)return;
    const action=target.dataset.serviceAction;if(pending.has(action))return;
    if(!adapter){document.dispatchEvent(new CustomEvent('shelfie:service-request',{detail:{action}}));const toast=document.querySelector('#toast');if(toast){toast.textContent='该服务将在上线后开放';toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),2400);}return;}
    pending.add(action);repaint();
    try{const patch=await adapter(action);if(patch)update(patch);}
    catch{const toast=document.querySelector('#toast');if(toast){toast.textContent='服务暂时不可用，请稍后重试';toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),2400);}}
    finally{pending.delete(action);repaint();}
  });
  globalThis.ShelfieServices={render,update,connect(handler){if(typeof handler!=='function')throw new TypeError('服务适配器必须是函数');adapter=handler;}};
})();


let gallerySpaceId='',gallerySpaceMenu=false;
let gallerySource='results',galleryGrouping='function',galleryView='grid',galleryColumns=4,galleryQuery='';
function selectedGallerySpace(){return (state.projectSpaces||[]).find(s=>s.id===gallerySpaceId)||(state.projectSpaces||[]).find(s=>s.id===draft?.projectSpaceId)||(state.projectSpaces||[])[0];}
function gallerySpacePicker(){if(galleryGrouping!=='project')return '';const current=selectedGallerySpace();return `<div class="gallery-space-picker"><button data-space-toggle aria-expanded="${gallerySpaceMenu}" title="${esc(current?.name||'选择项目')}">▱ 项目：<strong>${esc(current?.name||'选择项目')}</strong><span>⌄</span></button><button data-space-new aria-label="新建项目">＋</button>${gallerySpaceMenu?`<div class="gallery-space-menu"><div class="gallery-space-list">${(state.projectSpaces||[]).map(s=>`<div class="gallery-space-row"><button data-space-select="${esc(s.id)}" aria-pressed="${s.id===current?.id}"><span>▱</span><strong>${esc(s.name)}</strong>${s.id===current?.id?'✓':''}</button><button data-space-rename="${esc(s.id)}" aria-label="重命名 ${esc(s.name)}" title="重命名">✎</button><button data-space-delete="${esc(s.id)}" aria-label="删除 ${esc(s.name)}" title="删除">⌫</button></div>`).join('')||'<p>暂无项目</p>'}</div><button data-space-new>＋ 新建项目</button></div>`:''}</div>`;}
function refreshGalleryToolbar(){const toolbar=document.querySelector('.gallery-toolbar');if(toolbar)toolbar.outerHTML=galleryToolbar();refreshGallery();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-space-toggle],[data-space-new],[data-space-select]');if(b){if(b.hasAttribute('data-space-new')){gallerySpaceMenu=false;refreshGalleryToolbar();openProjectSpaceDialog();}else if(b.hasAttribute('data-space-select')){gallerySpaceId=b.dataset.spaceSelect;gallerySpaceMenu=false;refreshGalleryToolbar();}else{gallerySpaceMenu=!gallerySpaceMenu;refreshGalleryToolbar();}return;}if(gallerySpaceMenu&&!e.target.closest('.gallery-space-picker')&&!e.target.closest('[data-gallery-group="project"]')){gallerySpaceMenu=false;refreshGalleryToolbar();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&gallerySpaceMenu){gallerySpaceMenu=false;refreshGalleryToolbar();}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-space-rename],[data-space-delete]');if(!b)return;const id=b.dataset.spaceRename||b.dataset.spaceDelete,space=(state.projectSpaces||[]).find(s=>s.id===id);if(!space)return;gallerySpaceMenu=false;refreshGalleryToolbar();const rename=!!b.dataset.spaceRename;modal(`<form id="project-space-edit" class="project-space-form" data-id="${esc(id)}" data-operation="${rename?'rename':'delete'}"><div class="project-space-heading"><h2>${rename?'重命名项目':'删除项目'}</h2></div>${rename?`<label class="field"><span>项目名称</span><input name="name" maxlength="50" required aria-label="项目名称" value="${esc(space.name)}"></label>`:`<p>确定删除“${esc(space.name)}”？已生成图片和历史任务会保留，移出此项目分类。</p>`}<p class="project-space-error" role="alert"></p><div class="project-space-actions"><button type="button" class="outline" data-action="close-dialog">取消</button><button type="submit" class="primary">${rename?'保存名称':'确认删除'}</button></div></form>`);document.querySelector('#project-space-edit input')?.focus();});
document.addEventListener('submit',async e=>{if(e.target.id!=='project-space-edit')return;e.preventDefault();const form=e.target,button=form.querySelector('[type="submit"]');button.disabled=true;try{await save();const rename=form.dataset.operation==='rename';await api('/api/project-spaces/'+form.dataset.id,rename?'PATCH':'DELETE',rename?{name:form.querySelector('input').value.trim()}:undefined);await refresh();const latest=state.projects.find(p=>p.id===draft?.id);if(latest&&draft){draft.projectSpaceId=latest.projectSpaceId;draft.updatedAt=latest.updatedAt;}if(!rename&&gallerySpaceId===form.dataset.id)gallerySpaceId='';if(!(state.projectSpaces||[]).length)galleryGrouping='function';$('#dialog').close();render();toast(rename?'项目已重命名':'项目已删除，作品和历史任务已保留');}catch(e){form.querySelector('[role="alert"]').textContent=e.message;}finally{button.disabled=false;}});
function galleryToolbar(){
 const sets=draft?.kind==='sets';
 return '<div class="gallery-toolbar'+(sets?' current-project-toolbar':'')+'" aria-label="作品筛选"><div class="gallery-control-group">'+[['examples','▧ 功能示例'],['results','✦ 创作结果']].map(([value,label])=>'<button data-gallery-source="'+value+'" aria-pressed="'+(gallerySource===value)+'" class="'+(gallerySource===value?'selected':'')+'">'+label+'</button>').join('')+'</div><div class="gallery-control-group">'+[['function','按当前功能'],['project','按项目']].map(([value,label])=>'<button data-gallery-group="'+value+'" aria-pressed="'+(galleryGrouping===value)+'" class="'+(galleryGrouping===value?'selected':'')+'">'+label+'</button>').join('')+'</div>'+gallerySpacePicker()+'<div class="gallery-display-controls"><button data-gallery-view="list" aria-label="列表视图" aria-pressed="'+(galleryView==='list')+'">☷</button><button data-gallery-view="grid" aria-label="网格视图" aria-pressed="'+(galleryView==='grid')+'">▦</button><label>列数 <input type="range" data-gallery-columns min="2" max="5" value="'+galleryColumns+'" aria-label="图片列数"><output>'+galleryColumns+'</output></label>'+(sets?'':'<input type="search" data-gallery-search placeholder="搜索作品" value="'+esc(galleryQuery)+'" aria-label="搜索作品">')+'</div></div>';
}
function defaultProjectSpaceName(product,date=new Date()){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);const part=k=>parts.find(p=>p.type===k).value;const suffix='_'+part('year')+part('month')+part('day')+'_'+part('hour')+part('minute');return (String(product||'Shelfie').trim()||'Shelfie').slice(0,50-suffix.length)+suffix;}
function openProjectSpaceDialog(){if(!draft)return;modal(`<form id="project-space-form" class="project-space-form" data-project-id="${esc(draft.id)}"><div class="project-space-heading"><span aria-hidden="true">＋</span><div><h2>新建项目空间</h2><p>将当前创作归入项目，集中管理生成作品</p></div></div><label class="field"><span>项目空间名称</span><div class="project-space-name"><input id="project-space-name" name="name" maxlength="50" required value="${esc(defaultProjectSpaceName(draft.product))}" autocomplete="off" aria-label="项目空间名称"><output id="project-space-count"></output></div></label><p class="project-space-error" role="alert"></p><div class="project-space-actions"><button type="button" class="outline" data-action="close-dialog">取消</button><button type="submit" class="primary">确认创建</button></div></form>`);updateProjectSpaceCount();document.querySelector('#project-space-name').focus();}
function updateProjectSpaceCount(){const input=document.querySelector('#project-space-name'),count=document.querySelector('#project-space-count');if(input&&count)count.textContent=input.value.length+' / 50';}
function gallerySpaceBlocks(jobs){const groups=new Map();for(const j of jobs){const p=state.projects.find(p=>p.id===j.projectId);const space=(state.projectSpaces||[]).find(s=>s.id===p?.projectSpaceId);const key=space?'space:'+space.id:'project:'+j.projectId;if(!groups.has(key))groups.set(key,{name:space?.name||p?.product||p?.name||j.projectName,jobs:[]});groups.get(key).jobs.push(j);}return [...groups.values()].map(g=>'<section class="gallery-project"><h3>'+esc(g.name)+'</h3>'+galleryJobBlocks(g.jobs)+'</section>').join('');}
document.addEventListener('input',e=>{if(e.target.id==='project-space-name')updateProjectSpaceCount();});
document.addEventListener('submit',async e=>{if(e.target.id!=='project-space-form')return;e.preventDefault();const form=e.target,button=form.querySelector('[type="submit"]'),error=form.querySelector('[role="alert"]');const name=form.querySelector('input').value.trim();if(!name){error.textContent='请填写项目名称';return;}button.disabled=true;try{if(!draft||draft.id!==form.dataset.projectId)throw Error('当前创作已切换，请重新创建项目');await save();const result=await api('/api/project-spaces','POST',{name,projectId:draft.id,updatedAt:draft.updatedAt});gallerySpaceId=result.space.id;gallerySpaceMenu=false;draft.projectSpaceId=result.space.id;draft.updatedAt=result.project.updatedAt;await refresh();galleryGrouping='project';$('#dialog').close();render();toast('项目已创建：'+result.space.name);}catch(e){error.textContent=e.message;}finally{button.disabled=false;}});
function galleryJobs(){
 const sets=draft.kind==='sets';
 const projects=new Map(state.projects.map(project=>[project.id,project]));
 const candidates=sets?currentSetsJobs():state.jobs;
 const byProject=galleryGrouping==='project';
 const spaceId=byProject?selectedGallerySpace()?.id:null;
 const query=sets?'':galleryQuery.toLowerCase();
 return candidates.filter(job=>{
  const project=projects.get(job.projectId);
  if(!sets&&project?.kind!==draft.kind)return false;
  if(byProject&&(!spaceId||project?.projectSpaceId!==spaceId))return false;
  if((job.mode==='demo')!==(gallerySource==='examples'))return false;
  return !query||[job.title,job.projectName,project?.product].some(value=>String(value||'').toLowerCase().includes(query));
 });
}
function galleryContent(){
 if(draft.kind==='sets')return currentSetsResults();
 return galleryResults(galleryJobs());
}
function galleryResults(jobs,{projectId,query=galleryQuery}={}){
 if(!jobs.length){
  const space=galleryGrouping==='project'?selectedGallerySpace():null;
  const heading=gallerySource==='examples'?'暂无功能示例':'暂无匹配作品';
  const hint=query?'试试其他关键词。':gallerySource==='examples'?'使用示例素材生成后，演示作品将在这里展示。':'生成后的作品会显示在这里。';
  return (space?'<h3 class="project-space-current">'+esc(space.name)+'</h3>':'')+'<div class="studio-empty"><h3>'+heading+'</h3><p>'+hint+'</p></div>';
 }
 const blocks=galleryGrouping==='project'?gallerySpaceBlocks(jobs):galleryJobBlocks(jobs);
 const project=projectId?' data-current-project="'+esc(projectId)+'"':'';
 return '<div class="gallery-collection '+(galleryView==='list'?'gallery-list':'')+'"'+project+' style="--gallery-columns:'+galleryColumns+'">'+blocks+'</div>';
}
const setsPageSize=15;
let setsPage=1,setsPageScope='';
let setsRequestSerial=0,setsLoading='';
function setsQuery(){
 const space=galleryGrouping==='project'?selectedGallerySpace()?.id||'':'';
 const examples=gallerySource==='examples';
 const scope=JSON.stringify([draft?.id,space,examples]);
 if(scope!==setsPageScope){setsPage=1;setsPageScope=scope;}
 return new URLSearchParams({setsPage:examples?1:setsPage,setsSpace:space,setsExamples:examples?'1':'0'}).toString();
}
async function loadSetsPage(query){
 if(setsLoading===query)return;
 const serial=++setsRequestSerial,project=draft;
 setsLoading=query;
 try{
  if(await refresh({gallery:true})===false)return;
  if(serial!==setsRequestSerial||project!==draft||route!=='sets')return;
  refreshGallery();
  updateGenerationFeedback();
 }catch(error){
  if(serial!==setsRequestSerial||project!==draft||route!=='sets'||query!==setsQuery())return;
  const el=document.querySelector('[data-gallery-content]');
  if(el)el.innerHTML='<div class="studio-empty"><p>作品加载失败</p><button data-sets-page="'+setsPage+'">重试</button></div>';
  toast(error.message);
 }finally{if(serial===setsRequestSerial)setsLoading='';}
}
function setsPager(count,pages){
 const start=Math.max(1,Math.min(setsPage-2,pages-4));
 const button=(page,label)=>'<button type="button" data-sets-page="'+page+'"'+(page===setsPage?' aria-current="page"':page<1||page>pages?' disabled':'')+'>'+label+'</button>';
 let numbers='';
 for(let n=start;n<=Math.min(pages,start+4);n++)numbers+=button(n,n);
 return '<nav class="sets-pager" aria-label="创作结果分页"><span>共 '+count+' 个任务 · 第 '+setsPage+' / '+pages+' 页</span>'+
   (pages>1?'<div>'+button(setsPage-1,'上一页')+numbers+button(setsPage+1,'下一页')+'</div>':'')+'</nav>';
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-sets-page]');
 if(!button||button.disabled||draft?.kind!=='sets'||!button.closest('#project-results'))return;
 setsPage=Number(button.dataset.setsPage);
 refreshGallery();
 document.querySelector('#project-results').scrollTop=0;
});
function currentSetsJobs(){
 const projects=new Map(state.projects.map(p=>[p.id,p]));
 const batches=new Map((state.batches||[]).map(b=>[b.id,b]));
 return state.jobs.filter(j=>(batches.get(j.batchId)?.snapshot?.kind||projects.get(j.projectId)?.kind||j.kind)==='sets')
  .sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
}
function currentSetsResults(){
 const page=state.setsPage;
 if(page){
  const query=setsQuery();
  if(page.page!==setsPage||page.examples!==(gallerySource==='examples')||page.space!==(galleryGrouping==='project'?selectedGallerySpace()?.id||'':'')){
   // A render can be caused by a filter change, project switch or manual pagination.
   void loadSetsPage(query);
   return '<div class="studio-empty" role="status">正在加载作品…</div>';
  }
 }
 const jobs=galleryJobs();
 if(!jobs.length&&gallerySource==='results'&&galleryGrouping==='function'){
  return '<div class="sets-current-empty" role="status"><p>生成后的套图将显示在这里</p></div>';
 }
 const options={projectId:draft.id,query:''};
 if(gallerySource!=='results'||!jobs.length)return galleryResults(jobs,options);
 if(page){
  const pages=Math.ceil(page.count/page.size),pager=setsPager(page.count,pages);
  return pager+galleryResults(jobs,options)+(pages>1?pager:'');
 }
 // Each generation is one task. Keep all its images together across page boundaries.
 const scope=JSON.stringify([draft.id,galleryGrouping,galleryGrouping==='project'?selectedGallerySpace()?.id:null]);
 if(scope!==setsPageScope){setsPage=1;setsPageScope=scope;}
 const batches=new Set((state.batches||[]).map(b=>b.id));
 const tasks=new Map();
 for(const job of jobs){
   const key=batches.has(job.batchId)?job.batchId:job;
   if(!tasks.has(key))tasks.set(key,[]);
   tasks.get(key).push(job);
 }
 const pages=Math.ceil(tasks.size/setsPageSize);
 setsPage=Math.min(setsPage,pages);
 const visible=Array.from(tasks.values()).slice((setsPage-1)*setsPageSize,setsPage*setsPageSize).flat();
 const pager=setsPager(tasks.size,pages);
 return pager+galleryResults(visible,options)+(pages>1?pager:'');
}
function galleryJobBlocks(jobs){const legacy=jobs.filter(j=>!(state.batches||[]).some(b=>b.id===j.batchId));return batchPanels(null,jobs)+(legacy.length?'<div class="results-grid">'+legacy.map(jobCard).join('')+'</div>':'');}
function refreshGallery(){const el=document.querySelector('[data-gallery-content]');if(el){el.innerHTML=galleryContent();const root=document.querySelector("#project-results");if(root)resultPollMarkup.delete(root);}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-gallery-source],[data-gallery-group],[data-gallery-view]');if(!b||!draft)return;if(b.dataset.gallerySource)gallerySource=b.dataset.gallerySource;if(b.dataset.galleryGroup==='project'){if(!(state.projectSpaces||[]).length){openProjectSpaceDialog();return;}galleryGrouping='project';gallerySpaceMenu=true;refreshGalleryToolbar();return;}if(b.dataset.galleryGroup)galleryGrouping=b.dataset.galleryGroup;if(b.dataset.galleryView)galleryView=b.dataset.galleryView;const toolbar=document.querySelector('.gallery-toolbar');if(toolbar)toolbar.outerHTML=galleryToolbar();refreshGallery();});
document.addEventListener('input',e=>{if(e.target.matches('[data-gallery-search]')){galleryQuery=e.target.value;refreshGallery();}if(e.target.matches('[data-gallery-columns]')){galleryColumns=Number(e.target.value);e.target.nextElementSibling.value=galleryColumns;refreshGallery();}});

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={"home":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><path class=\"icon-wash\" d=\"m4 10 8-6 8 6v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z\"/><path d=\"m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9\"/><path class=\"icon-accent\" d=\"M10 9h4\"/></svg>","grid":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"icon-wash\" x=\"8\" y=\"7\" width=\"13\" height=\"14\" rx=\"2.5\"/><path d=\"M7 17H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1\"/><rect x=\"7\" y=\"7\" width=\"14\" height=\"14\" rx=\"2.5\"/><path class=\"icon-accent\" d=\"M7 12h14M12 12v9\"/></svg>","image":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"icon-wash\" x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"3\"/><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"3\"/><circle class=\"icon-accent\" cx=\"8\" cy=\"9\" r=\"1.5\"/><path d=\"m4 17 5-5 4 4 3-3 5 5\"/></svg>","video":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"icon-wash\" x=\"3\" y=\"6\" width=\"14\" height=\"14\" rx=\"3\"/><rect x=\"3\" y=\"6\" width=\"18\" height=\"14\" rx=\"3\"/><path d=\"M3 10h18M7 3l2 3M13 3l2 3M19 3l2 3\"/><path class=\"icon-accent\" d=\"m10 13 5 2.5-5 2.5Z\"/></svg>","templates":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"icon-wash\" x=\"3\" y=\"3\" width=\"8\" height=\"18\" rx=\"2\"/><rect x=\"3\" y=\"3\" width=\"8\" height=\"18\" rx=\"2\"/><rect class=\"icon-accent\" x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"13\" width=\"7\" height=\"8\" rx=\"2\"/></svg>","spark":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><path class=\"icon-wash\" d=\"m10 3 2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5Z\"/><path d=\"m10 3 2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5Z\"/><path class=\"icon-accent\" d=\"M19 2v5M16.5 4.5h5M21 17v4M19 19h4\"/></svg>","assets":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><path class=\"icon-wash\" d=\"M3 8h18l-2 12H5Z\"/><path d=\"M3 8h18l-2 12H5ZM6 8V4h12v4\"/><path class=\"icon-accent\" d=\"M9 12h6M10 15h4\"/></svg>","history":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"icon-wash\" x=\"5\" y=\"3\" width=\"15\" height=\"18\" rx=\"3\"/><path d=\"M9 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9M9 3v18M5 7H3M5 12H3M5 17H3\"/><path class=\"icon-accent\" d=\"m12 12 2 2 3-4\"/></svg>","settings":"<svg class=\"studio-icon\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\" focusable=\"false\"><path class=\"icon-wash\" d=\"m12 2 8.5 5v10L12 22l-8.5-5V7Z\"/><path d=\"m12 3 8 4.5v9L12 21l-8-4.5v-9Z\"/><circle class=\"icon-accent\" cx=\"12\" cy=\"12\" r=\"3.5\"/></svg>"};
const names={highlights:'一键卖点图',closeup:'一键细节特写图',whitebg:'一键白底图',retouch:'产品精修',aiediting:'AI图片编辑',my:'我的',membership:'会员充值',anyedit:'万能改图',smart:'智能创作',replica:'图像复刻',home:'创作工作台',clothing:'服装套图',sets:'电商套图',aplus:'A+详情页',single:'AI商品图',video:'视频工作台',templates:'灵感模板',assets:'素材资产',history:'作品与任务',agent:'Agent / 画板',settings:'模型设置'};
let state,route='home',draft=null,dirty=false,busy=false,saveTimer,savePromise=Promise.resolve(),filter='all';
const draftLifecycle=createDraftLifecycle();
const serverContentViews=new WeakMap();
// Page-local editing history, independent of server-switch ownership tokens.
const planningEdits=new WeakMap(),planningRequests=new WeakMap(),planningReviews=new WeakMap();
let activePlanningRequest=null;
const planningEditVersion=project=>planningEdits.get(project)||0;
function notePlanningEdit(project){if(project)planningEdits.set(project,planningEditVersion(project)+1);}
function unconfirmedPlanningInput(project){
 return !!project&&((draft===project&&dirty)||!!pendingDraftSaves.get(project)||
  (project.kind==='sets'&&draftLifecycle.unsaved(project,draft===project&&dirty)));
}
function planningInputChanged(request){return planningEditVersion(request.project)!==request.editVersion;}
function planningRequestCurrent(request){return draft===request.project&&acceptsDraftReply(request.ticket);}
function planningMayReplace(project,request){
 return !hasSaveConflict(project)&&!unconfirmedPlanningInput(project)&&!planningReviews.has(project)&&
  (!request||!planningInputChanged(request));
}
let serverSwitch=null;
const ignoredDraftReply=()=>Object.assign(new Error(''),{code:'DRAFT_REPLY_IGNORED'});
const isIgnoredDraftReply=error=>error?.code==='DRAFT_REPLY_IGNORED';
const currentDraftTicket=()=>draft?.kind==='sets'?draftLifecycle.capture(draft):null;
const acceptsDraftReply=ticket=>!ticket||draftLifecycle.accepts(ticket,draft);
const preparingServerContent=()=>serverSwitch?.project===draft;
const hasUnsavedInput=()=>unconfirmedPlanningInput(draft);
const savedVersionConflict=error=>error?.status===409&&error.message==='方案已在其他页面更新，请刷新后重试。';

// Only editable inputs are compared. Generated results and revision/status fields are excluded.
const serverDifferenceFields=[
 ['product','商品名称'],['brief','商品资料'],['material','材质'],['temperatureRange','温度范围'],
 ['assetIds','商品图片'],['assetPurposes','图片用途'],['multiSku','多规格设置'],['skus','SKU资料'],
 ['purchaseAudience','购买人群'],['confirmedSpecs','确认参数'],['style','风格要求'],
 ['market','目标市场'],['platform','销售平台'],['language','文案语言'],['userRequirements','补充要求'],
 ['manualTheme','指定主题'],['planningMode','组图方式'],['freeTypes','出图类型'],
 ['mainRatio','主图比例'],['detailRatio','详情比例'],['resolution','分辨率'],['globalImageModel','图片模型']
];
function differenceValue(key,value){
 if(key==='assetIds')return (value||[]).map(id=>asset(id)?.name||id);
 if(key==='assetPurposes')return Object.fromEntries(Object.entries(value||{}).map(([id,purpose])=>[asset(id)?.name||id,purpose]));
 if(key==='skus')return (value||[]).map(s=>({name:s.name,assetIds:differenceValue('assetIds',s.assetIds),specs:s.specs,material:s.material,temperatureRange:s.temperatureRange}));
 if(key==='freeTypes')return (value||[]).map(t=>({name:t.name,goal:t.goal,count:t.count,outputKind:t.outputKind}));
 return value??'';
}
function serverContentDifferences(local,remote){
 return serverDifferenceFields.flatMap(([key,label])=>{
  const a=differenceValue(key,local[key]),b=differenceValue(key,remote[key]);
  const show=v=>typeof v==='string'?v||'未填写':JSON.stringify(v,null,2);
  return JSON.stringify(a)===JSON.stringify(b)?[]:[{label,local:show(a),remote:show(b)}];
 });
}
const conflictMessage='内容已在其他地方保存，和当前页面不一致。';
const conflictReadError='读取已保存内容失败，当前输入已保留。';
function hasSaveConflict(project=draft){return project?.kind==='sets'&&draftLifecycle.state(project).conflict===true;}
const conflictBlockedActions=new Set(['plan','explore-direction','generate','generate-one','analyze','visual-analyze','generate-sets-strategy','choose-sets-strategy','review-marketing','rewrite-sku-task','recommend-skus','retry-job','retry-batch']);
function requireResolvedConflict(project=draft){if(hasSaveConflict(project))throw Error('请先处理当前页面与已保存内容的不一致，再继续此操作。');}
function savedContentView(project){let view=serverContentViews.get(project);if(!view){view={expanded:false};serverContentViews.set(project,view);}return view;}
function conflictSelectionNames(project){
 const selected=project.setsStrategy?.result?.directions?.find(d=>d.id===project.setsStrategy.selectedId);
 const visual=(project.styleDirections||[]).find(d=>directionId(d)===project.selectedStyleDirectionId);
 return {motivation:selected?.motivation||'尚未选定',visual:project.selectedStyleDirectionId==='custom'?'自定义风格':visual?.title||'尚未选定'};
}
function savedContentComparison(local,remote){
 const column=(label,p)=>{const names=conflictSelectionNames(p);return '<div><h4>'+esc(label)+'</h4><p>购买动机：'+esc(names.motivation)+'</p><p>视觉方向：'+esc(names.visual)+'</p></div>';};
 return '<div class="server-content-difference">'+column('当前页面',local)+column('已保存的内容',remote)+'</div>';
}
function conflictNotice(project){
 if(!hasSaveConflict(project))return '';
 return '<div class="save-conflict-notice" role="status"><strong>'+conflictMessage+'</strong><p>当前输入已保留。请先处理这份不一致，再继续策划或生成。</p><div class="row">'+btn('view-server-content','查看已保存的内容','outline')+btn('prepare-server-content','改用已保存的内容','outline',preparingServerContent()?'disabled':'')+'</div></div>';
}
function updateConflictPresentation(){
 const content=document.querySelector('#content');if(!content)return;
 let notice=content.querySelector('[data-save-conflict-notice]');
 if(hasSaveConflict()){
  if(!notice){notice=document.createElement('div');notice.dataset.saveConflictNotice='';content.prepend(notice);}
  const markup=conflictNotice(draft);if(notice.innerHTML!==markup)notice.innerHTML=markup;
 }else notice?.remove();
 if(!hasSaveConflict())document.querySelectorAll('[data-conflict-help]').forEach(el=>el.remove());
 document.querySelectorAll('[data-action]').forEach(button=>{
  if(!conflictBlockedActions.has(button.dataset.action)||!hasSaveConflict())return;
  button.disabled=true;
  const parent=button.parentElement;if(!parent||parent.querySelector('[data-conflict-help]'))return;
  const help=document.createElement('p');help.dataset.conflictHelp='';help.className='save-conflict-help';
  help.innerHTML='此操作已暂停，请先处理内容不一致。'+btn('view-server-content','查看已保存的内容','text-button');parent.append(help);
 });
}
function serverContentPanel(project){
 if(!hasSaveConflict(project))return '';
 const view=savedContentView(project),preparing=serverSwitch?.project===project;
 const remote=preparing?(serverSwitch.phase==='ready'?serverSwitch.confirmedContent:null):view.project;
 const expanded=view.expanded||preparing;
 return '<section class="server-content-panel" aria-label="已保存内容对照"><div class="row spread"><strong>有未处理的不一致</strong>'+btn('toggle-server-content',expanded?'收起对照':'查看已保存的内容','text-button','aria-expanded="'+expanded+'"'+(preparing?' disabled':''))+'</div>'+
  (expanded?'<div class="server-content-preview"><p>这里只简要对照已选内容，不代表整份资料相同。查看不会改动当前输入。</p>'+
   (view.error?'<p role="alert">'+conflictReadError+'</p>':'')+
   (preparing&&serverSwitch.phase==='loading'?'<p role="status">正在等待已发出的写入结束，再读取确认内容…</p>':view.loading?'<p role="status">正在读取已保存的内容…</p>':'')+
   (remote?(view.stale&&!preparing?'<p>上次读取内容，本次未更新</p>':'')+savedContentComparison(project,remote):'')+
   (preparing?'<div class="server-content-confirm"><p>将改用整份已保存内容，包括商品资料与策划方案；当前未保存修改将被替换。</p>'+btn('cancel-server-content','取消，保留当前输入','outline')+btn('confirm-server-content','确认替换当前内容','primary',serverSwitch.phase==='ready'?'':'disabled')+'</div>':'<div class="row">'+btn('prepare-server-content','改用已保存的内容','outline',view.loading?'disabled':'')+btn('view-server-content','重新获取已保存的内容','text-button',view.loading?'disabled':'')+'</div>')+'</div>':'')+'</section>';
}
function renderServerContentPanel(){
 const host=document.querySelector('[data-server-content-host]');
 if(host&&draft?.kind==='sets')host.innerHTML=serverContentPanel(draft);
 updateBadges();
}
async function readServerContent(project){
 const value=await api('/api/projects/'+project.id,'GET',undefined,{serverPreview:true});
 if(!value||value.id!==project.id)throw Error(conflictReadError);
 return value;
}
async function viewServerContent({open=true}={}){
 const project=draft;if(!hasSaveConflict(project)||serverSwitch)return;
 const view=savedContentView(project);
 if(open){view.expanded=true;setsVisualOpen=true;planDrawerOpen=false;render();}
 if(view.loading)return;
 const request={};view.readRequest=request;view.loading=true;view.error='';renderServerContentPanel();
 try{const remote=await readServerContent(project);if(draft===project&&view.readRequest===request){view.project=remote;view.stale=false;}}
 catch(error){if(draft===project&&view.readRequest===request){view.error=conflictReadError;view.stale=!!view.project;}}
 finally{if(view.readRequest===request){view.loading=false;if(draft===project)renderServerContentPanel();}}
}
function enterSaveConflict(project){
 const first=!hasSaveConflict(project);draftLifecycle.state(project).conflict=true;
 if(draft!==project)return;
 if(first){const view=savedContentView(project);view.expanded=true;setsVisualOpen=true;planDrawerOpen=false;render();void viewServerContent({open:false});}
 else renderServerContentPanel();
}
async function prepareServerContent(){
 const project=draft;if(!hasSaveConflict(project)||serverSwitch)return;
 if(!draftLifecycle.prepare(project,hasUnsavedInput()))return;
 const view=savedContentView(project);view.readRequest={};view.loading=false;view.error='';view.expanded=true;
 const preparing=serverSwitch={project,phase:'loading'};
 clearTimeout(saveTimer);setsVisualOpen=true;planDrawerOpen=false;
 render();updateBadges();
 try{
  await draftLifecycle.waitWrites(project);
  const remote=await readServerContent(project);
  if(serverSwitch!==preparing)return;
  serverSwitch.phase='ready';serverSwitch.confirmedContent=structuredClone(remote);
  view.project=remote;view.stale=false;renderServerContentPanel();
 }catch(error){
  if(serverSwitch===preparing){cancelServerContent();view.error=conflictReadError;view.stale=!!view.project;renderServerContentPanel();}
 }
}
function cancelServerContent(){
 if(!serverSwitch)return;
 const project=serverSwitch.project;
 const unsaved=draftLifecycle.cancel(project);serverSwitch=null;
 if(draft===project){dirty=dirty||unsaved;if(dirty)scheduleDraftSave(project);renderServerContentPanel();}
}
function confirmServerContent(){
 if(!serverSwitch||serverSwitch.phase!=='ready'||draft!==serverSwitch.project)return;
 const {project,confirmedContent}=serverSwitch;
 draftLifecycle.invalidate(project);clearTimeout(saveTimer);
 draft=structuredClone(confirmedContent);dirty=false;serverSwitch=null;
 const index=state.projects.findIndex(p=>p.id===draft.id);if(index>=0)state.projects[index]=structuredClone(confirmedContent);
 serverContentViews.delete(project);planningReviews.delete(project);render();toast('已改用刚才确认的已保存内容。');
}

function scheduleDraftSave(project){
 clearTimeout(saveTimer);
 if(project?.kind==='sets'&&!draftLifecycle.active(project))return;
 saveTimer=setTimeout(()=>{if(draft===project)save().catch(error=>{if(!isIgnoredDraftReply(error))toast(error.message);});},800);
}

let workspaceSuspended=false,workspaceSnapshot;
globalThis.ShelfiePlanDraft=()=>workspaceSuspended?null:draft;
export function suspendWorkspace(){
 if(workspaceSuspended)return;
 clearTimeout(saveTimer);
 const root=document.querySelector('#app');
 if(root.querySelector('#content'))workspaceSnapshot={nodes:[...root.childNodes],className:root.className,hash:draft?'#'+route+'/'+draft.id:'#'+route,subnav:root.querySelector('.ecommerce-subnav')?.innerHTML};
 if(route==='sets'&&draft?.kind==='sets')sessionStorage.setItem('setsLabReturnRoute','#sets/'+draft.id);
 workspaceSuspended=true;
}
export async function resumeWorkspace(){
 workspaceSuspended=false;
 if(workspaceSnapshot&&location.hash===workspaceSnapshot.hash){
  const root=document.querySelector('#app');root.className=workspaceSnapshot.className;root.replaceChildren(...workspaceSnapshot.nodes);
  const nav=root.querySelector('.ecommerce-subnav');if(nav&&workspaceSnapshot.subnav)nav.innerHTML=workspaceSnapshot.subnav;
  return;
 }
 await navigate({displayOnly:true});
}
const analysisRuns=new Map();
const seconds=ms=>(ms/1000).toFixed(1)+' 秒';

async function readPlanningPreview(body,onText){
 const reader=body.pipeThrough(new TextDecoderStream()).getReader();
 let pending='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   pending+=value;
   for(let index;(index=pending.indexOf('\n'))>=0;){
    const event=JSON.parse(pending.slice(0,index));
    pending=pending.slice(index+1);
    if(event.type==='result')return event;
    if(event.type==='delta'&&typeof event.text==='string')onText(event.text);
   }
  }
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 throw Error('策划连接已中断，请刷新查看任务状态后再决定是否重试。');
}
function showPlanningText(request,chunk){
 if(!planningRequestCurrent(request))return;
 request.streamText=((request.streamText||'')+chunk).slice(-6000);
 if(request.previewFrame)return;
 request.previewFrame=requestAnimationFrame(()=>{
  request.previewFrame=null;
  if(!planningRequestCurrent(request))return;
  const preview=document.querySelector('#plan-drawer [data-planning-stream]');
  if(!preview)return;
  const follow=preview.hidden||preview.scrollHeight-preview.scrollTop-preview.clientHeight<30;
  preview.textContent=request.streamText;
  preview.hidden=false;
  if(follow)preview.scrollTop=preview.scrollHeight;
  const status=document.querySelector('#plan-drawer [data-planning-stream-status]');
  if(status)status.textContent='正在接收模型输出';
 });
}
async function api(url,method='GET',body,options={}){
  if(method==='POST'&&draft&&url.startsWith('/api/projects/'+draft.id+'/')&&['plan','explore','analyze','visual','strategy','select-strategy','generate','review-marketing','rewrite-sku-task','recommend-skus'].includes(url.split('/').at(-1)))requireResolvedConflict();
  const project=draft?.kind==='sets'?draft:null;
  const scoped=!options.serverPreview&&project&&(url==='/api/state'||url.startsWith('/api/state?')||url.startsWith('/api/projects/'+project.id));
  const ticket=scoped?draftLifecycle.capture(project):null;
  if(scoped&&!draftLifecycle.active(project))throw ignoredDraftReply();
  const finish=scoped&&method!=='GET'?draftLifecycle.writing(project):null;
  let r,data;
  try{
   const headers=body?{'Content-Type':'application/json'}:{};
   if(options.onPlanningText)headers.Accept='application/x-ndjson';
   if(options.stateView)headers['X-State-View']=options.stateView;
   if(options.stateView==='workspace'){
     headers['X-Project-View']='summary';
     if(options.aplus)headers['X-Workspace-Kind']='aplus';
     if(options.activeId&&/^[a-zA-Z0-9_-]{1,100}$/.test(options.activeId))headers['X-Active-Project']=options.activeId;
   }
   if(options.stateRevision){headers['X-State-Revision']=options.stateRevision;headers['X-State-Delta']='1';}
   if(method==='GET'&&options.stateView&&globalThis.ShelfieInitialSets){
     const take=globalThis.ShelfieInitialSets;
     delete globalThis.ShelfieInitialSets;
     r=await take(url,headers);
   }
   r??=await fetch(url,{method,headers,body:body?JSON.stringify(body):undefined});
   if(options.onPlanningText&&r.headers.get('content-type')?.startsWith('application/x-ndjson')){
    const result=await readPlanningPreview(r.body,options.onPlanningText);
    data=result.value;
    r={ok:result.status<400,status:result.status};
   }else data=await r.json();
  }catch(error){if(ticket&&!acceptsDraftReply(ticket))throw ignoredDraftReply();throw error;}
  finally{finish?.();}
  if(ticket&&!acceptsDraftReply(ticket))throw ignoredDraftReply();
  if(!r.ok){
    const error=new Error(data.error||'请求失败');
    error.status=r.status;
    error.data=data;
    if(project&&method==='PUT'&&url==='/api/projects/'+project.id&&savedVersionConflict(error)){
     enterSaveConflict(project);
     error.message=conflictMessage+'当前输入已保留，请查看已保存的内容。';
    }
    throw error;
  }
  return data;
}
function toast(message){if(!message)return;$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),4500);}
let assetLibraryProjects=[];
const pollSnapshots=new WeakMap();
// Keep only the last paged sets and ordinary A+ responses, never a live draft.
// An inactive response can be used only after the server validates its revision.
const returnSnapshots={sets:null,aplus:null};
const resolvedEditors=new WeakMap();
function mergeStateDelta(base,reply){
  const next={...base,revision:reply.revision};
  for(const [kind,{rows,created,removed}] of Object.entries(reply.delta)){
    const updates=new Map(rows.map(row=>[row.id,row]));
    const skip=new Set([...removed,...created]);
    const list=created.map(id=>updates.get(id)).reverse();
    for(const row of base[kind]){
      if(skip.has(row.id))continue;
      list.push(updates.get(row.id)??row);
      updates.delete(row.id);
    }
    for(const [id,row] of updates)if(!skip.has(id))list.push(row);
    if(kind==='projects')list.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    next[kind]=list;
  }
  return next;
}
let historyRequestId=0;
async function refresh({poll=false,navigation=false,workspace=false,gallery=false}={}){
  const previous=state,target=route,requestedHash=location.hash;
  const cached=pollSnapshots.get(previous);
  const historyView=route==='history'&&!draft&&!workspace;
  const view=historyView?'history':poll&&cached&&cached.view!=='history'?cached.view:navigation&&route==='home'&&!draft&&cached?.view!=='workspace'?'home':'workspace';
  const requestId=poll?historyRequestId:++historyRequestId;
  const paged=view==='workspace'&&!workspace&&(draft?.kind||route)==='sets';
  const aplus=view==='workspace'&&(draft?.kind||target)==='aplus';
  const matching=cached?.view===view&&Boolean(cached.snapshot.setsPage)===paged&&Boolean(cached.aplus)===aplus;
  // A poll started between leaving and opening must not reload the opposite view.
  if(poll&&((paged&&setsLoading)||(!draft&&cached?.view==='workspace'&&!matching)))return false;
  const query=paged?setsQuery():'';
  const params=paged?'?'+query:historyView?'?'+new URLSearchParams({...historyPages,status:filter}):'';
  const slot=paged?'sets':aplus?'aplus':null;
  const current=matching?cached.snapshot:null;
  const base=current||(navigation&&slot?returnSnapshots[slot]:null);
  const next=await api('/api/state'+params,'GET',undefined,{stateView:view,aplus,activeId:draft?.id||location.hash.split('/')[1],stateRevision:poll||navigation||gallery?base?.revision:undefined});
  if((navigation||poll)&&(target!==route||requestedHash!==location.hash||requestId!==historyRequestId))return false;
  if(paged&&(requestId!==historyRequestId||(draft?.kind||route)!=='sets'||query!==setsQuery()))return false;
  if(!paged&&!workspace&&route==='sets'&&requestId!==historyRequestId)return false;
  if((aplus||route==='aplus')&&(target!==route||requestId!==historyRequestId))return false;
  if(historyView&&(requestId!==historyRequestId||route!=='history'||draft))return false;
  if(!historyView&&route==='history'&&!draft&&!workspace)return false;
  if((next.unchanged&&(!base||base===current))||(poll&&previous!==state)||(view==='home'&&(route!=='home'||draft||previous!==state)))return false;
  if(next.history)for(const key of Object.keys(historyPages))historyPages[key]=next.history[key].page;
  const snapshot=next.unchanged?base:next.delta?mergeStateDelta(base,next):next;
  if(next.setsPage){
    snapshot.setsPage=next.setsPage;
    if(next.jobs)snapshot.jobs=next.jobs;
    if(next.batches)snapshot.batches=next.batches;
  }
  if(snapshot.setsPage)setsPage=snapshot.setsPage.page;
  if(slot&&snapshot.revision&&Boolean(snapshot.setsPage)===paged)returnSnapshots[slot]=snapshot;
  else if(navigation){returnSnapshots.sets=null;returnSnapshots.aplus=null;}
  state={...snapshot,assets:snapshot.assets.slice(),config:{...snapshot.config}};
  pollSnapshots.set(state,{view,snapshot,aplus});
  restoreProductAnalyses();
  // A page switch alone must not invalidate the generation quote.
  const progressChanged=next.setsPage&&JSON.stringify(previous?.setsPage?.feedback)!==JSON.stringify(next.setsPage.feedback);
  if(!next.delta||next.delta.jobs||next.delta.batches||progressChanged)window.dispatchEvent?.(new Event('shelfie-generation-updated'));
  if(navigation&&next.unchanged){
    const editor=resolvedEditors.get(snapshot);
    if(editor)state.projects=state.projects.map(p=>p===editor.summary?structuredClone(editor.detail):p);
  }
  assetLibraryProjects=state.projects;const labIds=new Set(state.projects.filter(p=>p.kind==='setsLab').map(p=>p.id));state.projects=state.projects.filter(p=>!labIds.has(p.id));state.jobs=state.jobs.filter(j=>!labIds.has(j.projectId));state.batches=state.batches.filter(b=>!labIds.has(b.projectId));state.config.imageModels=(state.config.imageModels||[]).filter(m=>!['gpt-image-2.6','gpt-image-2.5'].includes(m));}
function asset(id){return state.assets.find(a=>a.id===id);}
function date(s){return new Date(s).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});}
const btn=(action,label,cls='',extra='')=>`<button class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
let ecommerceCollapsed=false;
let singleCollapsed=false;
function mainNavigationItem(key,icon){
 const label=key==='sets'?'电商模块':names[key];
 const active=route===key||(key==='single'&&['smart','highlights','closeup','whitebg','retouch','anyedit','aiediting'].includes(route))||(key==='sets'&&['aplus','clothing','replica'].includes(route));
 return '<a href="#'+(key==='single'?'smart':key)+'" class="nav-item '+(key==='sets'?'ecommerce-parent ':key==='single'?'single-parent ':'')+(active?'active':'')+'" aria-label="'+label+'" title="'+label+'" '+(active?'aria-current="page"':'')+'><span class="nav-icon">'+globalThis.ShelfieNavigation.icon(icon)+'</span><span class="nav-text">'+label+'</span>'+(key==='agent'?'<small>即将开放</small>':'')+'</a>';
}
function shell(){$("#app").className=(['highlights','closeup','whitebg'].includes(route)?'page-sets page-smart page-whitebg':route==='retouch'?'page-sets page-smart page-retouch':route==='aiediting'?'page-sets page-smart page-aiediting':route==='anyedit'?'page-sets page-smart page-anyedit':route==='smart'?'page-sets page-smart':route==='replica'?'page-sets page-replica':route==='clothing'?'page-sets page-clothing':route==='aplus'?'page-sets page-aplus':'page-'+route)+(['sets','clothing','aplus','replica'].includes(route)?' ecommerce-open'+(ecommerceCollapsed?' ecommerce-collapsed':''):'')+(['single','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting'].includes(route)?' single-open'+(singleCollapsed?' single-collapsed':''):'');const items=[['home','home'],['sets','store'],['single','image'],['video','video'],['templates','layout'],['agent','spark']];$('#app').innerHTML=`<aside class="sidebar"><a class="brand" href="#home" aria-label="Shelfie 首页"><img class="shelfie-brand-icon" src="/brand-icon.svg" alt=""><span>Shelfie<span class="brand-en">AI VISUAL STUDIO</span></span></a><nav class="primary-navigation" aria-label="主导航">${items.map(([k,i])=>mainNavigationItem(k,i)).join('')}</nav><div class="navigation-bottom"><nav aria-label="账号与管理导航">${mainNavigationItem('my','user')}</nav></div></aside>${['single','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting'].includes(route)?singleSubnav():['sets','clothing','aplus','replica'].includes(route)?ecommerceSubnav():''}<div class="main">${appHeader()}<main id="content"></main><footer>Shelfie <span>为商品，创造被看见的可能。</span><b>本地版本 0.1.2</b></footer></div>`;}
function appHeader(){
 const menuOpen=document.querySelector('[data-services-header] .home-service-menu')?.open;
 return `<header class="topbar online-service-header" data-services-header>${globalThis.ShelfieServices?.render(menuOpen)||""}</header>`;}
function intro(eyebrow,title,desc,actions=''){return `<div class="page-intro"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${desc}</p></div><div class="row">${actions}</div></div>`;}
function empty(title,desc,action=''){return `<div class="empty"><div class="empty-icon">✧</div><h3>${title}</h3><p>${desc}</p>${action}</div>`;}
function render(){if(workspaceSuspended||location.hash.split('/')[0]==='#sets-lab')return;const clothScroll=['.smart-form-scroll','.smart-results-scroll','.cloth-form-scroll','.cloth-content-scroll','.replica-form-scroll','.replica-results-scroll','.sku-drawer-scroll'].map(q=>[q,document.querySelector(q)?.scrollTop||0]);const skuOpen=[...document.querySelectorAll('.sku-editor[open]')].map(el=>el.querySelector('[data-sku-field]')?.dataset.sku);const clothOpen=[...document.querySelectorAll('[data-cloth-details][open]')].map(el=>el.dataset.clothDetails);const formScroll=document.querySelector('.aplus-form-scroll,.page-sets:not(.page-aplus) .brief-panels')?.scrollTop||0;const paramOpen=document.querySelector('.aplus-params')?.open;const planScroll=document.querySelector('.plan-drawer-scroll')?.scrollTop||0;const styleHeight=document.querySelector('textarea[data-field="style"]')?.style.height;shell();const c=$('#content');c.innerHTML=route==='membership'?(globalThis.ShelfieMembership?.render()||'<div class="loading">正在加载会员页面…</div>'):route==='my'?globalThis.ShelfieMy.render({state,toast}):route==='home'?home():['sets','clothing','aplus','replica','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting','single','video'].includes(route)?workbench():route==='templates'?templates():route==='assets'?assetsPage():route==='history'?history():agent();if(route==='my')void globalThis.ShelfieMy.mount();if(route==='membership')void globalThis.ShelfieMembership?.mount();updateBadges();const formPane=document.querySelector('.aplus-form-scroll,.page-sets:not(.page-aplus) .brief-panels');if(formPane&&formScroll)formPane.scrollTop=formScroll;const paramsPane=document.querySelector('.aplus-params');if(paramsPane&&paramOpen!==undefined)paramsPane.open=paramOpen;const planPane=document.querySelector('.plan-drawer-scroll');if(planPane&&planScroll)planPane.scrollTop=planScroll;const styleInput=document.querySelector('textarea[data-field="style"]');if(styleInput&&styleHeight)styleInput.style.height=styleHeight;for(const el of document.querySelectorAll('.sku-editor'))el.open=skuOpen.includes(el.querySelector('[data-sku-field]')?.dataset.sku);for(const [q,top] of clothScroll){const el=document.querySelector(q);if(el&&top)el.scrollTop=top;}for(const el of document.querySelectorAll("[data-cloth-details]"))if(clothOpen.includes(el.dataset.clothDetails))el.open=true;}
const homeModules=()=>[
 {id:'sets',name:names.sets,description:state.config.tools.find(t=>t.id==='sets')?.description||'从商品资料到整套视觉方案'},
 {id:'smart',name:names.smart,description:'快捷生成与 Agent 多任务策划'},
 {id:'aplus',name:names.aplus,description:'按详情页模块规划商品卖点与图文'},
 {id:'clothing',name:names.clothing,description:'服装参考图、基准模特与商拍场景'},
 {id:'replica',name:names.replica,description:'参考构图与商品图片复刻'},
 {id:'anyedit',name:names.anyedit,description:'上传原图与参考图，按修改要求编辑'}
 ];
function home(){return renderHome({config:state.config,settings:state.settings,modules:homeModules(),assets:state.assets,jobs:state.jobs,projects:state.projects,batches:state.batches,toast,applyTemplate:async id=>{
 const template=state.config.templates.find(t=>t.id===id);if(!template)throw Error('模板已更新，请刷新首页');
 await newProject('sets',false,template);
 const types=['poster','scene','benefit','specs'].map(id=>state.config.outputTypes.find(t=>t.id===id)).filter(Boolean);
 if(!types.length)throw Error('暂无可用出图类型');
 draft.freeTypes=types.map((t,i)=>({...t,id:crypto.randomUUID(),typeId:t.id,count:Math.floor(template.count/types.length)+(i<template.count%types.length?1:0)})).filter(t=>t.count>0);
 draft.mainCount=draft.freeTypes.filter(t=>t.outputKind==='main').reduce((n,t)=>n+t.count,0);draft.detailCount=draft.freeTypes.filter(t=>t.outputKind==='detail').reduce((n,t)=>n+t.count,0);draft.count=template.count;draft.executionMode='confirm';
 markDirty();await save();render();toast('已带入模板风格、出图类型和张数，请添加商品图片');
 },start:async input=>{
 const kind=input.tab;if(!['sets','smart','aplus'].includes(kind))throw Error('请选择已开放的创作功能');
 await newProject(kind);draft.product=input.brief.trim().split('\n')[0].slice(0,120);draft.brief=input.brief;
 draft.platform=input.platform;draft.market=input.market;draft.language=input.language;
 draft.resolution=input.resolution;draft.mainRatio=input.ratio;draft.detailRatio=input.ratio;draft.ratio=input.ratio;
 draft.globalImageModel=input.model;draft.executionMode=kind==='sets'?'confirm':input.mode;
 if(kind==='smart')draft.mode='live';
 if(kind==='smart')draft.smart={mode:'quick',prompt:input.brief.slice(0,4000),model:input.model,sizeMode:'ratio',ratio:input.ratio,resolution:input.resolution,width:1200,height:1200,quantity:input.quantity,sourceIndex:0,tasks:[]};
 if(['sets','aplus'].includes(kind)){
  const catalog=kind==='aplus'?state.config.aplusModules:state.config.outputTypes;
  draft.freeTypes=input.selected.map(id=>{const t=catalog.find(t=>t.id===id);if(!t)throw Error('出图类型已变更，请刷新重试');return {...t,id:crypto.randomUUID(),typeId:id,count:1};});
  draft.mainCount=draft.freeTypes.filter(t=>t.outputKind==='main').length;draft.detailCount=draft.freeTypes.filter(t=>t.outputKind==='detail').length;draft.count=draft.mainCount+draft.detailCount;
 }
 markDirty();await save();if(input.files.length)await upload(input.files,true,'product',true);else render();
 if(setsUploadBatch?.projectId===draft?.id&&setsUploadBatch?.failed)return;
 if(input.analyze)await runProductAnalysis('analyze');else toast('资料和参数已带入'+names[kind]+'，请核对后提交');
 }});}
function projectList(list){return list.length?`<div class="project-list">${list.map(p=>`<button class="project-row" data-action="open-project" data-id="${p.id}"><img src="${asset(p.assetIds[0])?.url||'/files/sample-product'}?thumb" alt="商品缩略图" loading="lazy" decoding="async"><div><strong>${esc(p.name)}</strong><p>${esc(p.product||'尚未填写商品')} · ${names[p.kind]} · ${p.cardCount??p.cards.length} 张方案</p></div><span class="tag">${p.mode==='demo'?(p.analysisSource==='ai'||p.planSource==='ai'?'AI 文本 · 图片演示':'演示排版'):'真实图片模型'}</span><time>${date(p.updatedAt)}</time><span>↗</span></button>`).join('')}</div>`:empty('第一份灵感，等你开启','上传商品图片，开启属于自己的视觉企划。',btn('new-sets','新建商品企划','primary'));}
function templateCards(){return state.config.templates.map((t,i)=>`<article class="template-card"><div class="template-art" style="background:${t.color}"><span class="template-number">0${i+1} / VISUAL NOTES</span><img src="/files/sample-product" alt="原创模板示意插画" style="filter:${i===1?'sepia(.45)':i===2?'hue-rotate(75deg)':i===3?'grayscale(.8)':'none'}"><em>${['Slow living.','Everyday warmth.','Simply precise.','Less, but better.'][i]}</em></div><div class="template-body"><span class="muted">${t.tag} · ${t.count} 张</span><h3>${t.title}</h3><p>${t.description}</p>${btn('apply-template','使用这个方案 →','outline',`data-id="${t.id}"`)}</div></article>`).join('');}
function templates(){return `${intro('CURATED STARTING POINTS','好创意，从一个方向开始。','原创参数模板，一键回填风格与套图张数；示意图为原创插画。')}<div class="template-grid">${templateCards()}</div>`;}
function field(label,input,hint=''){return `<label class="field"><span>${label}</span>${input}${hint?`<small>${hint}</small>`:''}</label>`;}
function sizeResolution(value){const key=Object.keys(state.config.sizes).find(key=>state.config.sizes[key]===value);return key?(key.match(/-(2K|4K)$/)?.[1]||'1K'):null;}
function resizedTaskSize(size,ratio){const tier=sizeResolution(size)||'1K';return state.config.sizes[ratio+(tier==='1K'?'':'-'+tier)]||state.config.sizes[ratio];}
function imageModelLabel(value){return String(value??'').replace(/-flare$/i,' 快速版').replace(/-sunburst$/i,' 高级版');}
function optionLabel(key,value){if(['globalImageModel','model'].includes(key))return imageModelLabel(value);if(key==='outputKind')return {main:'主图',detail:'详情图'}[value]||value;if(key==='quality')return {auto:'自动',low:'标准',medium:'中等',high:'高质量'}[value]||value;if(key==='size')return sizeResolution(value)||value;return value;}
function select(key,items,value){return `<select data-field="${key}" aria-label="${key==='quality'?'生成质量':key}">${items.map(x=>`<option value="${esc(x)}" ${x===value?'selected':''}>${esc(optionLabel(key,x))}</option>`).join('')}</select>`;}
function isSampleProject(p){const refs=p.assetIds.map(k=>asset(k)).filter(Boolean);return refs.length>0&&refs.every(a=>a.mime==='image/svg+xml');}
const temperaturePresets=['0℃～60℃','0℃～80℃','0℃～100℃','-20℃～120℃','-20℃～150℃'];
let customTemperatureProject=null;
function temperatureField(p){const custom=customTemperatureProject===p.id;const values=[...new Set([...temperaturePresets,...(p.temperatureRange?[p.temperatureRange]:[])])];return field('温度范围（可选填）',`<select data-field="temperatureRange" aria-label="温度范围（可选填）"><option value="" ${!p.temperatureRange&&!custom?'selected':''}>不填写</option>${values.map(v=>`<option value="${esc(v)}" ${p.temperatureRange===v&&!custom?'selected':''}>${esc(v)}</option>`).join('')}<option value="__custom__" ${custom?'selected':''}>自定义范围…</option></select>${custom?`<input data-field="temperatureRange" value="${esc(p.temperatureRange||'')}" maxlength="120" placeholder="填写已确认的温度范围" aria-label="自定义温度范围">`:''}<small>选择已确认的范围，同步到具体参数。</small>`);}
let customMaterialOpen=false;
function materialField(p){const recommendations=(p.materialRecommendations||[]).filter(t=>p.assetIds.length===p.materialRecommendationAssetIds?.length&&p.assetIds.every((id,i)=>id===p.materialRecommendationAssetIds[i]));const names=[...new Set([...(p.material?[p.material]:[]),...recommendations.map(t=>t.name),...(!recommendations.length?(p.kind==='clothing'?['棉','亚麻','聚酯纤维','羊毛']:['钠钙玻璃','高硼硅']):[])])];const reason=recommendations.find(t=>t.name===p.material)?.reason;return field('材质（可选填）',`<select data-field="material" aria-label="材质（可选填）"><option value="" ${!p.material&&!customMaterialOpen?'selected':''}>不填写</option>${names.map(m=>`<option value="${esc(m)}" ${p.material===m&&!customMaterialOpen?'selected':''}>${esc(imageModelLabel(m))}</option>`).join('')}<option value="__custom__" ${customMaterialOpen?'selected':''}>自定义材质…</option></select>${customMaterialOpen?`<input class="custom-material-input" data-field="material" value="${esc(p.material||'')}" maxlength="80" placeholder="填写你确认的材质" aria-label="自定义材质">`:''}<small class="material-help">${p.material?(p.kind==='sets'?'已选材质会同步到具体参数。':'已选材质会同步到卖点和具体参数。'):recommendations.length?(p.kind==='sets'?'AI 常见材质建议，确认后写入具体参数。':'AI 常见材质建议，待你确认；选定后同步卖点和参数。'):'点击“AI帮写”，推荐这类产品常见的材质。'}${reason?'<br>'+esc(reason):''}</small>`);}
function modelConnectionStatus(p,video){if(isSampleProject(p))return '<div class="mode-notice">✧ 示例素材使用本地演示，不调用模型。</div>';const s=state.settings,missing=[!s.textReady?'○ 文本接口待配置':'',!video&&!s.imageReady?'○ 图片接口待配置':''].filter(Boolean);return missing.length?`<div class="model-connection-status"><span>${missing.join('　')}</span><span>请联系管理员开通服务</span></div>`:'';}
function prepareModelAction(action){const sample=isSampleProject(draft);if(action==='plan'){const quick=draft.executionMode==='quick';if(!sample&&!quick&&!state.settings.textReady)throw new Error('文本服务暂未就绪，请联系管理员');draft.textMode=sample?'demo':'live';}if(action==='generate'&&!sample&&!state.settings.imageReady)throw new Error('图片服务暂未就绪，请联系管理员');if(draft.kind==='sets'&&!draft.globalImageModel)draft.globalImageModel=planningImageModels(draft)[0]||'';draft.mode=sample?'demo':'live';markDirty(false);}
function usesTextAI(p){return p.textMode==='live'||((!p.textMode||p.textMode==='auto')&&state.settings.textReady&&p.assetIds.some(k=>asset(k)?.mime!=='image/svg+xml'));}
function analysisLabel(){return '内容可手动编辑';}
function briefPlatformNotice(p){
 if(p?.kind!=='sets'||p.analysisSource!=='ai')return '';
 const oldPlatform=p.analysisContext?.platform||p.brief?.match(/(?:^|\n)6\. 目标平台及平台风格\s*\n目标平台为([^，\n]+)，/)?.[1];
 return oldPlatform&&oldPlatform!==p.platform?'销售平台已从「'+oldPlatform+'」切换为「'+p.platform+'」，请重新点击「AI帮写」更新商品理解与卖点。':'';
}
function updateBriefPlatformNotice(){
 const notice=$('#brief-platform-notice');
 if(notice){
  const message=briefPlatformNotice(draft);
  if(notice.textContent!==message)notice.textContent=message;
  notice.hidden=!message;
 }
}
function productUnderstandingDetails(p){
 const u=p.productUnderstanding;if(p.kind!=='sets'||!u?.recognition)return '';const r=u.recognition;
 const row=(k,v)=>'<p><strong>'+esc(k)+'</strong><br>'+esc(v||'未识别')+'</p>';
 const sources={user_provided:'用户资料',size_chart_recognized:'图片文字识别',not_provided:'未提供'};
 const parameters=Object.entries(r.params||{}).map(([k,v])=>row(k,v.value+' · '+(sources[v.source]||'未知来源')+(v.source_ref?' · '+v.source_ref:'')+(v.sku_id?' · 仅对应所标SKU':''))).join('');
 if(u.version===2)return '<details class="strategy-details"><summary>查看商品识别与卖点依据</summary><p class="muted">基础识别记录；修改资料或图片后请重新识别。人群、场景属于建议，图片文字识别可能有误。</p>'+row('品类',r.category_level1)+row('颜色',r.visual_features?.color)+row('结构',r.visual_features?.structure)+row('细节',r.visual_features?.details)+'<h4>卖点与依据</h4>'+(u.sellingPointAnalysis||[]).map(v=>row(v.text,({visual:'图片可见',user_provided:'用户资料',image_text:'图片文字识别'}[v.source]||'待核对')+'：'+v.evidence)).join('')+'<h4>参数与来源</h4>'+(parameters||'<p>未提供</p>')+'</details>';
 return '<details class="strategy-details"><summary>查看商品识别与卖点依据</summary><p class="muted">本次AI识别记录，修改资料或图片后请重新识别。外观、使用场景与人群推断仍需核对；图片文字识别可能有误。</p>'+row('品类',r.category_level1+' / '+r.category_level2)+row('商品视觉风格',r.style_tag)+row('材质与质感',r.material)+row('表面效果',r.surface_process)+row('颜色',r.visual_features?.color)+row('结构',r.visual_features?.structure)+row('细节',r.visual_features?.details)+row('标识文字或图案',r.has_logo_text?r.logo_desc:'未识别到可见标识')+'<h4>视觉特色 → 购买理由</h4>'+(u.sellingPointAnalysis||[]).map(v=>row(r.core_selling_points_visual?.[v.visual_index],v.benefit+'；情境建议：'+v.scene)).join('')+'<h4>参数与来源</h4>'+(parameters||'<p>未提供</p>')+'</details>';
}

// Original sets visual presentation only. Native details and window controls never save.
let setsVisualOpen=false;
function setsDirection(p){return selectedDirection(p);}
function setsVisualPanel(p){
  const selected=p.setsStrategy?.result.directions.find(row=>row.id===p.setsStrategy.selectedId);
  return `<section class="brief-section sets-visual-section" aria-label="策略与视觉方向"><h3>策略与视觉方向</h3>
    <strong>${esc(selected?.motivation||'尚未选定购买动机')}</strong>
    ${setsDirection(p)?`<p>${esc(setsDirection(p).title)}</p>`:''}
    <div class="row">${btn('open-sets-visual','查看策略与视觉方向','outline')}</div></section>`;
}

function purchaseAudienceOptions(project){
  const {primaryId,secondaryId}=project.purchaseAudience||{};
  const choices=(selected,excluded)=>(state.config.purchaseAudiences||[]).map(({id,name})=>
    `<option value="${id}" ${selected===id?'selected':''} ${excluded===id?'disabled':''}>${esc(name)}</option>`).join('');
  return `<section aria-label="八大人群"><h3>八大人群（可选）</h3>
    <div class="two-cols">
      ${field('主人群',`<select data-purchase-audience="primary"><option value="">未选</option>${choices(primaryId)}</select>`)}
      ${field('次人群',`<select data-purchase-audience="secondary" ${primaryId?'':'disabled'}><option value="">未选</option>${choices(secondaryId,primaryId)}</select>`)}
    </div></section>`;
}

function strategyDirectionFacts(strategy,direction){
  const basis=strategy.version===2?direction.basis:(direction.basis||[]).flatMap(id=>{
    const source=strategy.sources?.find(row=>row.id===id);
    return source?.text&&['provided-description','explicit-selection','sku-provided'].includes(source.kind)?[source.text]:[];
  });
  return `<p><strong>商品依据</strong> ${basis.length?basis.map(esc).join('；'):'历史结果未保存简报原文引用'}</p>
    <p><strong>使用情境</strong> ${esc(direction.occasion)}</p>
    <p><strong>取舍</strong> ${esc(direction.tradeoff)}</p>`;
}

function strategyThemeAndUncertainties(strategy){
  const uncertainties=strategy.uncertainties||[];
  return `<p><strong>传播主题</strong> ${esc(strategy.theme)}</p>
    ${uncertainties.length?`<p><strong>待验证事项</strong></p><ul>${uncertainties.map(value=>{
      if(typeof value==='string')return `<li>${esc(value)}</li>`;
      const directions=(value.directionIds||[]).map(id=>strategy.directions.find(row=>row.id===id)?.motivation).filter(Boolean);
      return `<li>${esc(value.text)}${directions.length?`<p>影响的购买动机 · ${directions.map(esc).join('；')}</p>`:''}<p>${esc(value.impact)}</p></li>`;
    }).join('')}</ul>`:''}`;
}

const strategyGeneratingProjects=new Set();
function updateStrategyLoading(){
 const loading=!!draft&&(strategyGeneratingProjects.has(draft.id)||analysisRuns.get(draft.id+':strategy')?.status==='running');
 document.querySelectorAll('.sets-strategy-options').forEach(section=>{
  section.querySelector('[data-strategy-idle]').hidden=loading;
  section.querySelector('[data-strategy-loading]').hidden=!loading;
  section.setAttribute('aria-busy',String(loading));
  section.querySelectorAll('[data-action="generate-sets-strategy"]').forEach(button=>{
   button.classList.toggle('is-strategy-generating',loading);
   button.textContent=loading?'生成中…':draft?.setsStrategy?'重新生成策略文案':'生成策略文案';
   button.disabled=hasSaveConflict()||loading||busy||projectAnalysisRunning(draft.id)||preparingServerContent();
  });
 });
}
function setsStrategyOptions(p){
  const strategy=p.setsStrategy;
  const selectedDirection=strategy?.result?.directions.find(direction=>direction.id===strategy.selectedId);
  return `<section class="sets-strategy-options" aria-label="策略文案"><h3>策略文案</h3>
    <div data-strategy-loading hidden><div class="sets-strategy-loading-box" role="status"><span class="sets-strategy-spinner" aria-hidden="true"></span><span>正在生成 3 条策略文案，请稍候</span></div><p class="sets-strategy-loading-help">生成完成后，可在上方选择一条购买动机。</p>${btn('generate-sets-strategy','生成中…','outline is-strategy-generating','disabled')}</div>
    <div data-strategy-idle><details class="sets-strategy-choices" ${selectedDirection&&!strategy.needsReview?'':'open'}><summary>${selectedDirection?'已选购买动机 · '+esc(selectedDirection.motivation):'选择购买动机'}<span>${selectedDirection?'展开更换':'查看方案'}</span></summary>
    <p>先选定一个购买动机，三个视觉方向会围绕它展开。</p>
    ${btn('generate-sets-strategy',strategy?'重新生成策略文案':'生成策略文案','outline')}
    <p role="status" data-sets-review="strategy" ${strategy?.needsReview?'':'hidden'}>策略文案待更新。以下为上次结果，仅供查看。</p>
    ${strategy?.result.directions.map((direction,index)=>{
      const selected=direction.id===strategy.selectedId;
      const recommended=direction.id===strategy.result.selectedId;
      return `<article class="sets-strategy-card ${selected?'is-selected':''}"><div class="sets-strategy-card-meta"><span>方案 ${index+1}</span>${selected?'<span class="sets-strategy-badge">已选用</span>':recommended?'<span class="sets-strategy-badge">AI 推荐 · 待验证</span>':''}</div><h4>${esc(direction.motivation)}</h4><details class="sets-strategy-facts"><summary>查看分析依据</summary>
        ${strategyDirectionFacts(strategy.result,direction)}
        ${recommended?`<p><strong>推荐理由（待验证）</strong> ${esc(strategy.result.selectionReason)}</p>`:''}
        </details>${btn('choose-sets-strategy',selected?'已选购买动机':'选用此购买动机','outline',`data-id="${esc(direction.id)}" aria-pressed="${selected}" ${selected||strategy.needsReview?'disabled':''}`)}</article>`;
    }).join('')||''}
    ${strategy?'<details class="sets-strategy-notes"><summary>传播主题与待验证事项</summary>'+strategyThemeAndUncertainties(strategy.result)+'</details>':String()}</details></div></section>`;
}

async function runSetsStrategy(action, selectedId){
 requireResolvedConflict();
  if(!draft||draft.kind!=='sets'||busy||projectAnalysisRunning(draft.id))return;
  const generatingProjectId=action==='strategy'?draft.id:null;
  if(generatingProjectId)strategyGeneratingProjects.add(generatingProjectId);
  let resultAccepted=false;
  let originalError=null;
  const savedPageIssue='策略结果已保存，页面显示异常，请刷新确认。等待期间新增的本地修改不一定已保存。';
  try{
    await withBusy(async()=>{
      const project=draft,replyTicket=currentDraftTicket();
      try{
        await save();
        if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
        const result=await api(`/api/projects/${project.id}/${action}`,'POST',{updatedAt:project.updatedAt,selectedId});
        if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
        const isRecord=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
        if(!isRecord(result)||result.id!==project.id){
          const error=new Error('返回数据异常，请刷新确认保存结果');
          error.responseInvalid=true;
          throw error;
        }
        resultAccepted=true;
        try{
          const index=state.projects.findIndex(row=>row.id===result.id);
          if(index>=0)state.projects[index]=result;
          if(draft!==project||hasSaveConflict(project))return;
          if(dirty){
            project.updatedAt=result.updatedAt;
            project.setsStrategy=result.setsStrategy;
            await save();
            render();
            return;
          }
          draft=result;
          render();
          toast(action==='strategy'?'策略文案已生成，请选定购买动机':'购买动机已选定，可以探索视觉方向');
        }catch(uiError){
          try{toast(savedPageIssue);}catch{}
        }
      }catch(e){
        if(isIgnoredDraftReply(e)||!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
        if(!resultAccepted)originalError=e;
        const saved=e.data?.project;
        if(!resultAccepted&&e.data?.retainedStrategy&&saved?.id===project.id){
          try{
            const index=state.projects.findIndex(row=>row.id===saved.id);
            if(index>=0)state.projects[index]=saved;
            if(draft===project){
              draft.setsStrategy=saved.setsStrategy;
              render();
            }
          }catch{}
        }
        throw e;
      }
    });
  }catch(e){
    if(isIgnoredDraftReply(e))return;
    if(resultAccepted){
      try{toast(savedPageIssue);}catch{}
      return;
    }
    throw originalError||e;
  }finally{
    if(generatingProjectId)strategyGeneratingProjects.delete(generatingProjectId);
    updateStrategyLoading();
  }
}
function setsGuidance(p){return '<section class="sets-guidance"><h3>统一指导</h3><strong>'+esc(setsDirection(p)?.title||'尚未选择方向')+'</strong><p class="sets-guidance-points">'+esc(manualStyle(p)||setsDirection(p)?.visualHook||p.globalVisualDirection||'尚无风格要点')+'</p><details><summary>查看完整风格与整套指导</summary><div class="sets-guidance-full"><p>'+esc(manualStyle(p)||'尚无手动风格')+'</p><p>'+esc(p.globalVisualDirection||'尚无整套指导')+'</p></div></details></section>';}
function updateVisualLoading(){
 const loading=analysisRuns.get(draft.id+':visual')?.status==='running';
 document.querySelectorAll('.sets-visual-choices').forEach(choices=>{
  choices.hidden=loading;
  choices.closest('.sets-visual-drawer').querySelector('.sets-visual-loading').hidden=!loading;
 });
}
function setsVisualChoices(p){
 const selected=(p.styleDirections||[]).find(d=>directionId(d)===p.selectedStyleDirectionId);
 const current=selected&&!p.setsVisualNeedsReview&&!p.selectedStyleDirection?.needsReview;
 return `<div class="sets-visual-loading" hidden><div class="sets-strategy-loading-box" role="status"><span class="sets-strategy-spinner" aria-hidden="true"></span><span>生成3个视觉方向文案中</span></div><button type="button" class="outline is-strategy-generating" disabled>生成中…</button></div>
 <details class="sets-strategy-choices sets-visual-choices" ${current?'':'open'}><summary>${selected?'已选视觉方向 · '+esc(selected.title):'探索视觉方向'}<span>${selected?'展开更换':'展开探索与选择'}</span></summary>
 ${btn('visual-analyze','探索三个视觉方向','outline',p.setsStrategy?.selectedId&&!p.setsStrategy.needsReview?'':'disabled')}
 <div class="sets-direction-results"><p role="status" data-sets-review="visual" ${p.setsVisualNeedsReview?'':'hidden'}>视觉方向待更新。以下为上次结果，仅供查看。</p>
 ${(p.styleDirections||[]).map(d=>'<article><h3>'+esc(d.title)+'</h3>'+setsDirectionDetails(d)+btn('choose-direction',p.selectedStyleDirectionId===directionId(d)?(p.selectedStyleDirection?.needsReview?'重新确认方向':'已选中'):'选用此方向','outline','data-id="'+esc(directionId(d))+'" '+(p.setsVisualNeedsReview?'disabled':''))+'</article>').join('')}</div></details>`;
}
function setsVisualDrawer(p){return '<button class="plan-drawer-tab sets-visual-tab" data-action="open-sets-visual" aria-expanded="'+setsVisualOpen+'">✣<span>策略与视觉方向</span></button><aside class="plan-drawer sets-visual-drawer '+(setsVisualOpen?'is-open':'')+'" '+(setsVisualOpen?'':'hidden')+' aria-label="策略与视觉方向"><header class="plan-drawer-header"><div><h2>策略与视觉方向</h2><p>选定购买动机后探索三个视觉方向</p></div>'+btn('close-sets-visual','×','text-button','aria-label="关闭视觉方向"')+'</header><div class="plan-drawer-scroll">'+(analysisRuns.get(p.id+':analyze')?.status==='running'?'<p role="status">正在探索，请稍候…</p>':'')+setsStrategyOptions(p)+setsVisualChoices(p)+(p.unappliedVisualResult?'<section aria-label="待核对视觉结果"><h3>上次视觉结果（资料已变化）</h3><p>'+esc(p.unappliedVisualResult.reason)+'</p>'+p.unappliedVisualResult.styleDirections.map(d=>'<article><h3>'+esc(d.title)+'</h3>'+setsDirectionDetails(d)+'</article>').join('')+'</section>':'')+'<details open><summary>自定义风格</summary>'+field('风格描述（可编辑）','<textarea data-field="style" rows="5">'+esc(manualStyle(p))+'</textarea>')+'</details><div data-server-content-host>'+serverContentPanel(p)+'</div></div></aside>';}
function setsDirectionDetails(direction){const row=directionForDisplay(direction);return '<details><summary>查看方向详情</summary><dl>'+Object.entries(directionFields).map(([key,label])=>'<dt>'+esc(key==='sceneComposition'?'整套拍摄场景':label)+'</dt><dd>'+esc(row[key])+'</dd>').join('')+'</dl></details>';}
function styleExploration(p){return `<div class="row spread"><h3 class="small-title workflow-step-title"><b class="workflow-step-number">2</b>视觉探索</h3><div class="row">${btn('visual-analyze','AI帮写','text-button')}${btn('visual-monitor','耗时监控','text-button')}</div></div><p class="muted">按需推荐视觉方向，不影响直接生成套图方案；选中后才作为策划参考。</p>${p.styleDirections?.length?`<div class="style-options ai-style-options" aria-label="AI 视觉方向">${p.styleDirections.map((d,i)=>`<button data-action="choose-direction" data-id="${esc(d.id)}" class="style-option ${p.selectedStyleDirectionId===d.id?'chosen':''}" aria-pressed="${p.selectedStyleDirectionId===d.id}"><i style="background:${['#9baa91','#d9b99a','#99b2c4'][i%3]}"></i><span>${esc(d.title)}</span></button>`).join('')}</div>`:''}`;}
let monitorKind='analyze';
function monitorData(){return draft?analysisRuns.get(draft.id+':'+monitorKind)||draft[monitorKind==='visual'?'visualTiming':'analysisTiming']:null;}
function monitorContent(){const t=monitorData();if(!t)return '<p class="muted">暂无计时记录。下次点击 AI帮写后，会自动显示实时耗时。</p>';const running=t.status==='running';return `<div class="analysis-clock">${seconds(running?performance.now()-t.clockStart:t.totalMs??t.durationMs)}</div><p>${esc(t.status==='unknown'?'结果待确认':running?'AI帮写进行中':t.status==='failed'?'本次未完成':t.source==='manual'?(t.phase||'当前为手动资料模式，原有商品资料已保留。'):'AI帮写已完成')}</p><dl class="monitor-details"><dt>开始时间</dt><dd>${esc(new Date(t.startedAt).toLocaleString('zh-CN'))}</dd><dt>模型</dt><dd>${esc(t.model||state.settings.textModel)}</dd><dt>当前阶段</dt><dd>${esc(t.phase||(running?'等待模型返回':t.status==='failed'?'请求失败':'结果已保存'))}</dd>${!running&&Number.isFinite(t.durationMs)?`<dt>服务端识图与解析</dt><dd>${seconds(t.durationMs)}</dd>`:''}${t.error?`<dt>错误信息</dt><dd>${esc(t.error)}</dd>`:''}${t.uiErrorDetail?`<dt>页面异常详情</dt><dd>${esc(t.uiErrorDetail)}</dd>`:''}</dl><p class="muted">实时总耗时从点击 AI帮写开始，包含保存资料、请求及结果回填。服务端耗时包含图片准备、模型请求和结果解析，不代表模型内部纯推理时间。刷新后保留最近一次服务端记录。</p>`;}
function restoreProductAnalyses(){
 for(const project of state.projects){
  for(const kind of ['analyze','visual','strategy']){
   if(kind==='strategy'&&strategyGeneratingProjects.has(project.id))continue;
   const timingKey=kind==='strategy'?'strategyTiming':kind==='visual'?'visualTiming':'analysisTiming';
   const timing=project[timingKey],key=project.id+':'+kind,previous=analysisRuns.get(key);
   if(!timing||previous&&!previous.restored)continue;
   if(timing.status!=='running'&&!previous)continue;
   const sameRun=previous?.startedAt===timing.startedAt;
   const changed=!sameRun||previous?.status!==timing.status;
   analysisRuns.set(key,{...timing,projectId:project.id,projectKind:project.kind,product:project.product,restored:true,seen:sameRun?previous.seen:false,clockStart:performance.now()-Math.max(0,Date.now()-Date.parse(timing.startedAt)),totalMs:timing.durationMs});
   if(draft?.id!==project.id)continue;
   if(timing.status==='running')draft[timingKey]=timing;
   else if(changed&&!dirty&&!hasSaveConflict(draft)){
    draft=structuredClone(project);
    analysisRuns.get(key).seen=true;
    render();
   }
  }
 }
}
function projectAnalysisRunning(id){return ['analyze','visual','strategy'].some(kind=>analysisRuns.get(id+':'+kind)?.status==='running');}
function analysisReturnProject(kind){const runs=[...analysisRuns.values()].filter(r=>r.projectKind===kind&&(r.status==='running'||!r.seen)).sort((a,b)=>b.clockStart-a.clockStart);return runs.map(r=>state.projects.find(p=>p.id===r.projectId)).find(Boolean);}
function updateAnalysisNotice(){
 const entries=[...analysisRuns.entries()];
 const running=entries.find(([,r])=>r.status==='running');
 const finished=entries.find(([,r])=>r.projectId&&r.projectId!==draft?.id&&!r.seen&&r.status!=='running');
 const entry=running||finished;
 let notice=document.querySelector('#ai-analysis-notice');
 if(!entry){notice?.remove();return;}
 const [key,run]=entry,kind=key.endsWith(':strategy')?'strategy':key.endsWith(':visual')?'visual':'analyze';
 if(!notice){notice=document.createElement('div');notice.id='ai-analysis-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');}
 const header=document.querySelector('.results-panel > .shared-results-header');
 if(header){
  if(header.nextElementSibling!==notice)header.after(notice);
 }else if(notice.parentElement!==document.body)document.body.appendChild(notice);
 const label=(names[run.projectKind]||'')+(run.product?' · '+run.product:'');
 const message=(label?label+' · ':'')+(run.status==='unknown'?'结果待确认':running?(kind==='strategy'?'AI正在生成策略文案，请稍候…':kind==='visual'?'AI正在分析视觉方向，请稍候…':'AI正在分析核心卖点，请稍候…'):run.status==='failed'?'AI帮写未完成':run.source==='manual'?(run.phase||'当前为手动资料模式，原有商品资料已保留。'):'AI帮写已完成');
 const signature=key+':'+run.status+':'+(run.projectId===draft?.id)+':'+message;
 if(notice.dataset.message!==signature){notice.dataset.message=signature;notice.innerHTML=(running?'<span class="ai-analysis-spinner" aria-hidden="true"></span>':'')+'<span>'+esc(message)+'</span>'+(run.projectKind&&run.projectId!==draft?.id?'<button data-action="view-analysis" data-id="'+esc(run.projectId)+'">'+(running?'查看进度':'点击查看')+'</button>':'')+(!running?'<button data-action="dismiss-analysis" data-key="'+esc(key)+'" aria-label="关闭分析提示">×</button>':'');}
}
// Track saves and visual merges by editing object, without adding persisted versions.
const pendingDraftSaves=new WeakMap();
const appliedVisualResults=new WeakMap();
function visualInputSnapshot(p){
 return JSON.stringify({
  kind:p.kind,product:p.product||'',brief:p.brief||'',material:p.material||'',temperatureRange:p.temperatureRange||'',
  market:p.market,platform:p.platform,language:p.language,
  images:(p.assetIds||[]).map(id=>({id,purpose:p.assetPurposes?.[id]||'product'})),multiSku:!!p.multiSku,
  skus:p.multiSku?(p.skus||[]).map(s=>({id:s.id,name:s.name,assetIds:s.assetIds,specs:s.specs,material:s.material,temperatureRange:s.temperatureRange})):[],
  style:p.style||'',selectedStyleDirectionId:p.selectedStyleDirectionId,closed:!!p.workspaceClosed,reset:!!p.workspaceReset,
  setsConfirmation:p.setsConfirmation,styleManual:p.styleManual,selectedStyleDirection:p.selectedStyleDirection,
  directionSetId:p.directionSetId,planningStatus:p.planningStatus,styleDirections:p.styleDirections,textMode:p.textMode,
  setsStrategy:p.setsStrategy,purchaseAudience:p.purchaseAudience,evidenceSellingPoints:p.evidenceSellingPoints,
  userRequirements:p.userRequirements,manualTheme:p.manualTheme,confirmedSpecs:p.confirmedSpecs||[]
 });
}
function mergeVisualSuccess(project,inputSnapshot,saved){
 if(draft!==project||!draftLifecycle.active(project))return;
 const applicable=!dirty&&!pendingDraftSaves.get(project)&&visualInputSnapshot(project)===inputSnapshot;
 appliedVisualResults.set(project,{});
 if(applicable){
  for(const key of ['directionSetId','styleDirections','unappliedVisualResult','selectedStyleDirectionId','selectedStyleDirection','setsVisualNeedsReview','setsPlanNeedsReview','visualAssetIds','visualSource','visualTiming'])project[key]=saved[key];
  project.updatedAt=saved.updatedAt;
 }else{
  project.unappliedVisualResult={directionSetId:saved.directionSetId,styleDirections:saved.styleDirections,needsReview:true,
   completedAt:saved.visualTiming?.completedAt,reason:'生成期间本地资料有修改或保存尚未完成，本次结果保留供查看，不能直接用于策划。'};
  project.setsVisualNeedsReview=true;
 }
 return applicable;
}
function mergeRetainedVisual(project,data){
 if(!draftLifecycle.active(project))return false;
 if(data?.retainedVisual!==true||data.projectId!==project.id||!Array.isArray(data.unappliedVisualResult?.styleDirections))return false;
 if(draft===project){
  appliedVisualResults.set(project,{});
  project.unappliedVisualResult=data.unappliedVisualResult;
 }
 const row=state.projects.find(p=>p.id===project.id);
 if(row&&row!==project)row.unappliedVisualResult=data.unappliedVisualResult;
 return true;
}
async function runProductAnalysis(kind){
 requireResolvedConflict();
 if(!draft||projectAnalysisRunning(draft.id))return;
 if(kind==='visual'?!state.settings.visualTextReady:!state.settings.textReady)throw new Error(kind==='visual'?'视觉方向服务暂未就绪，请联系管理员':'文本服务暂未就绪，请联系管理员');
 if(!draft.assetIds.some(k=>asset(k)?.source==='upload'))throw new Error('请先上传真实商品图片，再使用 AI帮写');
 const original=draft,projectId=original.id,replyTicket=currentDraftTicket();
 const setsVisual=kind==='visual'&&original.kind==='sets';
 let visualSnapshot,visualApplicable=true;
 const run={projectId,projectKind:original.kind,product:original.product,status:'running',startedAt:new Date().toISOString(),clockStart:performance.now(),model:state.settings.textModel,phase:'正在保存资料',seen:false};
 analysisRuns.set(projectId+':'+kind,run);monitorKind=kind;
let resultAccepted=false;
const manualMessage='当前为手动资料模式，原有商品资料已保留。切换 AI 识图后可读取商品图片。';
const notePageIssue=error=>{
 const detail=error instanceof Error?error.message:String(error??'');
 if(detail)run.uiErrorDetail=detail;
 if(analysisRuns.get(projectId+':'+kind)!==run)return;
 run.phase='结果已保存，页面显示异常，请刷新页面';
 try{toast(run.phase);}catch{}
};
try{
 if(setsVisual)updateVisualLoading();
 original.textMode='live';markDirty(false);await save();if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();updateBadges();
 run.phase='图片提交与模型分析中';
 if(setsVisual)visualSnapshot=visualInputSnapshot(original);
 const v=await api('/api/projects/'+projectId+'/'+kind,'POST',{});
 if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
 const isRecord=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 const responseValid=isRecord(v)
  &&(v.source==='ai'||v.source==='manual')
  &&(v.source!=='ai'||(isRecord(v.project)&&v.project.id===projectId));
 if(!responseValid){
  const error=new Error('返回数据异常，请刷新确认保存结果');
  error.responseInvalid=true;
  throw error;
 }
 resultAccepted=true;
 run.status='succeeded';
 run.source=v.source;
 run.phase=v.source==='manual'?(typeof v.message==='string'&&v.message.trim()?v.message:manualMessage):'结果已保存';
 run.totalMs=performance.now()-run.clockStart;
 run.completedAt=new Date().toISOString();
 try{
  if(v.source==='ai'){
   const timing=v.project?.[kind==='visual'?'visualTiming':'analysisTiming'];
   run.durationMs=timing?.durationMs;
   if(timing?.model)run.model=timing.model;
   if(setsVisual)visualApplicable=mergeVisualSuccess(original,visualSnapshot,v.project);
   else if(draft?.id===projectId&&!dirty&&!hasSaveConflict(original)){draft=v.project;dirty=false;}
  }
  if(draft?.id===projectId){
   run.seen=true;
   render();
   toast(v.source==='manual'
    ?run.phase
    :setsVisual&&visualApplicable===false?'视觉结果已保存，本地资料或保存状态已变化，请刷新核对后使用。'
    :(kind==='visual'?'视觉方向已生成':'AI帮写完成')+'，用时 '+seconds(run.totalMs)+(kind==='visual'?'，请选择视觉方向':'，五项商品资料已保存'));
  }
  updateBadges();
 }catch(uiError){
  notePageIssue(uiError);
 }
 if(v.source==='ai'){
  try{
   await refresh();
  }catch(refreshError){
   run.refreshError=refreshError.message;
   if(analysisRuns.get(projectId+':'+kind)===run)run.phase='结果已保存，页面刷新失败';
  }
  try{
   if(draft?.id===projectId)render();
  }catch(uiError){
   notePageIssue(uiError);
  }
 }
}catch(e){
 if(isIgnoredDraftReply(e)||!acceptsDraftReply(replyTicket)){run.status='unknown';run.seen=true;return;}
 if(!resultAccepted&&e.responseInvalid){
  run.responseInvalid=true;
  run.status='unknown';
  run.phase='返回数据异常，请刷新确认保存结果';
  run.responseError=e.message;
  run.totalMs=performance.now()-run.clockStart;
  run.completedAt=new Date().toISOString();
  if(draft?.id===projectId){run.seen=true;toast(run.phase);}
 }else if(!resultAccepted){
  if(setsVisual){
   try{if(mergeRetainedVisual(original,e.data)&&draft===original)render();}catch{}
  }else if(kind==='visual'&&draft===original){try{await save();const latest=await api('/api/projects/'+projectId);if(acceptsDraftReply(replyTicket)&&!dirty){draft=latest;render();}}catch{}}
  run.status='failed';run.error=e.message;run.phase='请求失败';run.totalMs=performance.now()-run.clockStart;
  if(draft?.id===projectId){run.seen=true;toast((kind==='visual'?'视觉方向分析未完成：':'AI帮写未完成：')+e.message);}
 }else{
  notePageIssue(e);
 }
}finally{
 if(!acceptsDraftReply(replyTicket)){if(!resultAccepted){run.status='unknown';run.seen=true;}}
 else try{
  updateBadges();
 }catch(uiError){
  if(resultAccepted){
   notePageIssue(uiError);
  }else{
   run.uiErrorDetail=
    uiError instanceof Error?uiError.message:String(uiError);
  }
 }
}

}

function updateMonitor(){if(workspaceSuspended||location.hash.split('/')[0]==='#sets-lab')return;updateAnalysisNotice();for(const kind of ['analyze','visual']){const b=document.querySelector('[data-action="'+(kind==='visual'?'visual-monitor':'analysis-monitor')+'"]');const t=draft?(analysisRuns.get(draft.id+':'+kind)||draft[kind==='visual'?'visualTiming':'analysisTiming']):null;if(b){const label=t?.status==='running'?'耗时 '+seconds(performance.now()-t.clockStart):t?'耗时 '+seconds(t.totalMs??t.durationMs):'耗时监控';if(b.textContent!==label)b.textContent=label;}}const panel=$('#analysis-monitor-content');if(panel)panel.innerHTML=monitorContent();}
setInterval(updateMonitor,200);
let pickerItems=null,pickerReturnFocus=null;
let pickerExpandedGroups=new Set();
function existingFreeTypes(p){return structuredClone(p.freeTypes??[]);}
function syncFreeTypes(){if(draft.freeTypes===undefined)return;draft.mainCount=draft.freeTypes.filter(t=>t.outputKind==='main').reduce((n,t)=>n+t.count,0);draft.detailCount=draft.freeTypes.filter(t=>t.outputKind==='detail').reduce((n,t)=>n+t.count,0);draft.count=draft.mainCount+draft.detailCount;}
function freeTypeSelection(p){const list=p.freeTypes||existingFreeTypes(p),total=list.reduce((n,t)=>n+t.count,0);return `<div class="free-selected-types">${list.map(t=>`<div class="free-type-row"><div><strong>${esc(t.name)}</strong><small>${t.outputKind==='detail'?'详情页':'主图'}${t.typeId==='custom'?' · 自定义':''}</small>${t.typeId==='custom'&&t.goal?`<p>${esc(t.goal)}</p>`:''}</div><div class="free-type-actions"><button data-action="free-count" data-id="${t.id}" data-delta="-1" aria-label="减少${esc(t.name)}" ${t.count<=1?'disabled':''}>−</button><span>${t.count}</span><button data-action="free-count" data-id="${t.id}" data-delta="1" aria-label="增加${esc(t.name)}" ${t.count>=10||total>=25?'disabled':''}>＋</button><button data-action="free-remove" data-id="${t.id}" aria-label="移除${esc(t.name)}">×</button></div></div>`).join('')}</div><button class="add-output-type" data-action="open-type-picker"><span>▦</span><strong>＋ 添加出图类型或自定义</strong><i>›</i></button><p class="planning-hint">已选 ${list.length} 种类型，共 ${total} 张图片</p>`;}
function typeCatalogGroups(){return [['main','商品主图',6],['conversion','核心转化详情页',14],['trust','信任背书详情页',4],['marketing','营销素材',4]].map(([kind,title,limit])=>{const items=(state.config.outputTypes||[]).filter(t=>(t.group||(t.outputKind==='detail'?'conversion':'main'))===kind),expanded=pickerExpandedGroups.has(kind);return `<section class="type-catalog-group" data-type-group="${kind}"><h3>${title}</h3><div class="type-catalog-grid" id="type-catalog-${kind}">${(expanded?items:items.slice(0,limit)).map(t=>{const selected=pickerItems.some(p=>p.typeId===t.id);return `<button data-action="toggle-output-type" data-id="${t.id}" class="type-catalog-option ${selected?'selected':''}" aria-pressed="${selected}"><strong>${esc(t.name)}${selected?' ✓':''}</strong><span>${esc(t.goal)}</span></button>`;}).join('')}</div>${items.length>limit?`<button class="type-catalog-more" data-action="toggle-type-group" data-group="${kind}" aria-expanded="${expanded}" aria-controls="type-catalog-${kind}">${expanded?'收起':'更多'} <span aria-hidden="true">${expanded?'⌃':'⌄'}</span></button>`:''}</section>`;}).join('');}
function typePicker(){return `<section class="type-picker-panel" role="dialog" aria-modal="false" aria-labelledby="type-picker-title"><header><div><h2 id="type-picker-title">推荐类型</h2><span>选择出图方向与自定义要求</span></div><button data-action="close-type-picker" aria-label="关闭类型选择">×</button></header><div class="type-picker-scroll"><section class="custom-type-box"><h3>自定义出图方向</h3><div class="custom-type-title"><input id="custom-type-name" maxlength="120" placeholder="主标题（如：极光流光色彩美学）" aria-label="自定义方向标题"><button data-action="add-custom-type">＋ 添加</button></div><textarea id="custom-type-goal" rows="2" maxlength="1500" placeholder="策划要求（选填，输入该方向的出图要求或描述）" aria-label="自定义策划要求"></textarea><label>输出角色 <select id="custom-type-kind"><option value="main">商品主图</option><option value="detail">详情页</option></select></label></section>${typeCatalogGroups()}<section class="picker-custom-list"><h3>已添加的自定义方向</h3>${pickerItems.filter(t=>t.typeId==='custom').map(t=>`<div><span><strong>${esc(t.name)}</strong><small>${t.outputKind==='detail'?'详情页':'主图'}${t.goal?' · '+esc(t.goal):''}</small></span><button data-action="remove-picker-custom" data-id="${t.id}" aria-label="移除${esc(t.name)}">×</button></div>`).join('')||'<p>可在上方添加你的创意方向。</p>'}</section></div><footer><span id="picker-selection-count">已选 ${pickerItems.length} 种类型，共 ${pickerItems.reduce((n,t)=>n+t.count,0)} 张</span><button data-action="complete-type-picker">完成选择</button></footer></section>`;}
function renderTypePicker(){const holder=document.querySelector('#type-picker');const scroll=holder?.querySelector('.type-picker-scroll')?.scrollTop||0;const values=['custom-type-name','custom-type-goal','custom-type-kind'].map(id=>document.getElementById(id)?.value);holder.innerHTML=typePicker();holder.querySelector('.type-picker-scroll').scrollTop=scroll;['custom-type-name','custom-type-goal','custom-type-kind'].forEach((id,i)=>{if(values[i]!==undefined)document.getElementById(id).value=values[i];});}
function openTypePicker(){if(pickerItems){document.querySelector('.type-picker-panel').focus();return;}pickerReturnFocus=document.activeElement;pickerExpandedGroups=new Set();pickerItems=existingFreeTypes(draft);const holder=document.createElement('div');holder.id='type-picker';document.body.append(holder);document.body.classList.add('type-picker-open');renderTypePicker();holder.querySelector('[data-action="close-type-picker"][aria-label]').focus();}
function closeTypePicker(){document.querySelector('#type-picker')?.remove();document.body.classList.remove('type-picker-open');pickerItems=null;const target=pickerReturnFocus?.isConnected?pickerReturnFocus:document.querySelector('[data-action="open-type-picker"]');target?.focus();}
document.addEventListener('keydown',e=>{if(planDrawerOpen&&e.key==='Escape'){planDrawerOpen=false;render();document.querySelector('.plan-drawer-tab')?.focus();}if(pickerItems&&e.key==='Escape'){e.preventDefault();closeTypePicker();}});
function planningCounts(p){if(p.kind==='single')return {main:1,detail:0};const empty=p.mainCount===0&&p.detailCount===0;return {main:Math.max(0,Math.min(22,empty?1:p.mainCount??1)),detail:Math.max(3,Math.min(25,p.detailCount??3))};}
function applyPlanningCounts(){const {main,detail}=planningCounts(draft);draft.mainCount=main;draft.detailCount=Math.min(detail,25-main);draft.count=draft.mainCount+draft.detailCount;}
function visualReviewButton(j){return (j.status==='succeeded'&&j.mode==='live'&&state.projects.find(p=>p.id===j.projectId)?.kind==='sets'?btn('visual-review',j.visualReview?.status==='running'?'检查中…':j.visualReview?.status==='succeeded'?'查看检查':j.visualReview?.status==='failed'?'重试检查':'成图检查','text-button','data-id="'+j.id+'" '+(j.visualReview?.status==='running'?'disabled':'')):'');}
function showVisualReview(j){const r=j.visualReview;const labels={fidelity:'商品还原',focus:'视觉焦点',color:'配色与材质',composition:'构图与使用关系',typography:'字体与阅读',theme:'主题表达'};modal('<h2>成图检查</h2><div class="review-images">'+[j.resultId,...r.referenceAssetIds].map((id,i)=>{const a=asset(id);return a?'<figure><img src="'+esc(a.url)+'" alt="'+(i?'商品参考图':'生成结果')+'"><figcaption>'+(i?'商品参考图':'生成结果')+'</figcaption></figure>':'';}).join('')+'</div><p>对照本次生成图与商品参考图；模型判断供人工复核，不会自动重画。</p><h3>'+esc({acceptable:'整体可用',needs_revision:'建议修改',uncertain:'尚不能确定'}[r.verdict])+'</h3><p>'+esc(r.summary)+'</p>'+r.dimensions.map(d=>'<p><strong>'+labels[d.key]+' · '+({pass:'通过',concern:'需留意',uncertain:'无法确认'}[d.status])+'</strong><br>'+esc(d.evidence)+'</p>').join('')+r.issues.map(i=>'<article class="review-issue"><strong>'+esc(i.location)+' · '+(i.severity==='major'?'主要问题':'细节问题')+'</strong><p>'+esc(i.problem)+'</p><p>建议：'+esc(i.suggestion)+'</p></article>').join('')+'<h3>建议修改要求</h3>'+((r.resultId===j.resultId&&r.suggestedEdit&&(r.verdict==='needs_revision'||r.issues.length>0))?btn('apply-visual-review','按建议修改','primary',`data-id="${j.id}"`):'')+'<p class="muted">带入修改要求后可编辑，再点击生成修改版；将消耗一次图片生成额度。</p><textarea rows="7" readonly aria-label="建议修改要求">'+esc(r.suggestedEdit)+'</textarea><small>已对照 '+r.referenceAssetIds.length+' 张商品图'+(r.omittedReferenceCount?'，其余参考图未送审':'')+' · '+esc(r.completedAt)+'</small>');}
const setsModelOrder=['gpt-image-2.5-sunburst','gpt-image-2.6-sunburst','gpt-image-2.6-flare','gpt-image-2.5-flare','gpt-image-2'];
function planningImageModels(p){
 const models=[...new Set([p.globalImageModel||state.settings.imageModel,...(state.config.imageModels||[])].filter(model=>model&&!['gpt-image-2.6','gpt-image-2.5'].includes(model)))];
 if(p.kind!=='sets')return models;
 return [...setsModelOrder.filter(model=>models.includes(model)),...models.filter(model=>!setsModelOrder.includes(model))];
}
function planningControls(p){if(p.kind==='aplus')return aplusControls(p);if(p.kind==='video')return '';const mode=p.planningMode||(p.kind==='sets'?'free':'smart'),{main,detail}=planningCounts(p);const models=planningImageModels(p);const selected=p.globalImageModel||(p.kind==='sets'?(models.includes(state.settings.imageModel)?state.settings.imageModel:models[0]):'');return `<section class="planning-box"><h3 class="workflow-step-title"><b class="workflow-step-number">4</b>出图规划方向</h3><div class="planning-tabs" role="group" aria-label="组图方式">${[['smart','♙','智能组图'],['free','ϟ','自由组合'],['category','▦','品类模板']].map(([key,icon,label])=>`<button data-action="planning-tab" data-value="${key}" class="${mode===key?'active':''}" aria-pressed="${mode===key}"><span>${icon}</span>${label}</button>`).join('')}</div><div class="planning-grid"><label><span>模型</span><select data-field="globalImageModel" aria-label="图片模型" ${!models.length&&p.kind==='sets'?'disabled':''}>${p.kind==='sets'?'<button><selectedcontent></selectedcontent></button>':''}${p.kind!=='sets'?'<option value="">跟随全局模型</option>':models.length?'':'<option value="">暂无可用模型</option>'}${models.map(m=>`<option value="${esc(m)}" ${selected===m?'selected':''}>${esc(imageModelLabel(m))}</option>`).join('')}</select></label><label><span>分辨率</span><select data-field="resolution" aria-label="输出分辨率">${['1K','2K','4K'].map(r=>`<option ${(p.resolution||'1K')===r?'selected':''}>${r}</option>`).join('')}</select></label><label><span>主图</span>${select('mainRatio',state.config.ratios,p.mainRatio||p.ratio||'1:1')}</label><label><span>详情页</span>${select('detailRatio',state.config.ratios,p.detailRatio||'3:4')}</label></div>${mode==='free'?freeTypeSelection(p):`<div class="planning-counts">${[['mainCount','▣','主图数量',main],['detailCount','▤','详情页数量',detail]].map(([key,icon,label,value])=>`<div class="planning-counter"><span class="counter-icon ${key==='detailCount'?'detail':''}">${icon}</span><strong>${label}</strong><div class="counter-controls"><button data-action="planning-count" data-key="${key}" data-delta="-1" aria-label="减少${label}" ${value<=(key==='detailCount'&&p.kind!=='single'?3:0)?'disabled':''}>−</button><input type="number" data-field="${key}" min="${key==='detailCount'&&p.kind!=='single'?3:0}" max="${25-(key==='mainCount'?detail:main)}" value="${value}" aria-label="${label}"><button data-action="planning-count" data-key="${key}" data-delta="1" aria-label="增加${label}" ${main+detail>=25?'disabled':''}>＋</button></div></div>`).join('')}</div>`}${mode==='category'?field('品类模板',`<select data-field="categoryTemplate">${state.config.categoryTemplates.map(t=>`<option value="${t.id}" ${p.categoryTemplate===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select>`):''}${p.kind==='sets'?'':`<div class="planning-execution">${field('执行方式',`<select data-field="executionMode"><option value="confirm" ${p.executionMode==='confirm'?'selected':''}>逐步确认 · 编辑任务后执行</option><option value="auto" ${(!p.executionMode||p.executionMode==='auto')?'selected':''}>智能直出 · 策划后自动执行</option><option value="quick" ${p.executionMode==='quick'?'selected':''} ${mode!=='free'?'disabled':''}>极速出图 · 跳过 AI 策划</option></select>`)}</div>`}</section>`;}

function imageModelSuggestions(){return `<datalist id="image-model-options">${(state.config.imageModels||[]).map(m=>`<option value="${esc(m)}"></option>`).join('')}</datalist>`;}
function taskSizes(ratio){return Object.entries(state.config.sizes).filter(([key])=>key===ratio||key.startsWith(ratio+'-')).map(([,size])=>size);}
function taskSelect(c,key,options,value){return `<select data-card="${c.id}" data-key="${key}" aria-label="${{outputKind:'输出角色',quality:'质量',size:'像素尺寸',imgRatio:'比例'}[key]||key}">${options.map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(optionLabel(key,v))}</option>`).join('')}</select>`;}
function compactBatchImage(j,kind,eager=false){const a=asset(j.resultId);return `<article class="batch-image-tile"><div class="batch-image-frame">${a?`<button data-action="preview" data-id="${a.id}" aria-label="查看${esc(j.title)}"><img src="${a.url}?thumb" alt="${esc(j.title)}" loading="${eager?'eager':'lazy'}" decoding="async"></button>`:`<div class="batch-image-pending ${j.status}" role="status">${esc(statusNames[j.status])}${j.error?'<small>'+esc(j.error)+'</small>':''}</div>`}</div><div class="batch-image-actions">${a&&j.mode==='live'&&a.source==='ai'?btn('edit-image-text','编辑文字','text-button',`data-id="${j.id}"`):''}${a?`<a href="${a.url}?download" download class="text-button">下载</a>`:''}${j.status==='failed'?btn('retry-job','重试','text-button',`data-id="${j.id}"`):''}${kind!=='sets'&&kind!=='whitebg'&&!j.whitebg&&j.timing?btn('generation-timing','耗时','text-button',`data-id="${j.id}"`):''}<span title="${esc(j.title)}">${esc(j.title)}</span></div></article>`;}
const collapsedBatchImages=new Set();
const batchTimeFormat=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function batchHeading(b){
 const p=(state.projects||[]).find(p=>p.id===b.projectId);
 const ordinal=Number.isSafeInteger(b.batchNumber)&&b.batchNumber>0?b.batchNumber:null;
 const product=b.snapshot?.product||b.snapshot?.name||b.projectName||p?.product||p?.name||'未命名商品';
 const stamp=new Date(b.createdAt);const parts=batchTimeFormat.formatToParts(stamp);const values=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 const time=values.year+'/'+values.month+'/'+values.day+' '+values.hour+':'+values.minute;
 return '<div class="batch-heading"><strong class="batch-product-name">'+esc(product)+'</strong><span class="batch-kind">'+esc(names[b.snapshot?.kind||p?.kind]||'电商套图')+'</span><span class="batch-heading-detail">'+(ordinal?'第 '+ordinal+' 批 · ':'')+'<time datetime="'+esc(b.createdAt)+'">'+esc(time)+'</time></span></div>';
}
function compactBatchPanels(list,visibleJobs){
 // Count positions, not finished images, so polling keeps existing thumbnails in place.
 const eagerLimit=['sets','aplus'].includes(draft?.kind)?8:0;
 let position=0;
 return list.map(b=>{
  const p=state.projects.find(p=>p.id===b.projectId);
  const batchJobs=(visibleJobs||state.jobs).filter(j=>j.batchId===b.id).sort((a,b)=>a.cardIndex-b.cardIndex||a.outputIndex-b.outputIndex);
  const grid=draft?.kind==='sets'&&galleryView==='grid'&&batchJobs.length;
  const size=grid?' style="--batch-rows:'+Math.ceil(batchJobs.length/galleryColumns)+'"':'';
  return `<article class="batch-panel compact-batch${grid?' sets-grid-batch':''}"${size} data-result-batch="${esc(b.id)}"><header class="compact-batch-header"><div class="compact-batch-meta">${batchHeading(b)}</div><div class="compact-batch-actions">${btn('restore-batch','查看并再次创作','batch-recreate',`data-id="${b.id}"`)}${btn('batch-add-project','加入项目','outline',`data-id="${b.projectId}"`)}<a class="text-button" href="/api/batches/${b.id}/export">打包下载</a><details class="batch-more"><summary aria-label="更多批次操作">⋯</summary><div class="batch-more-menu">${btn('batch-guidance','查看策划指导','text-button',`data-id="${b.id}"`)}${deleteTaskButton('batches',b.id)}${b.counts.failed?btn('retry-batch','只重试失败项','text-button',`data-id="${b.id}"`):''}</div></details></div></header><div class="compact-batch-images" id="batch-images-${esc(b.id)}" ${collapsedBatchImages.has(b.id)?'hidden':''}>${batchJobs.map(job=>compactBatchImage(job,b.snapshot?.kind||p?.kind,!collapsedBatchImages.has(b.id)&&position++ < eagerLimit)).join('')}</div><div class="batch-images-footer"><button data-action="toggle-batch-images" data-id="${esc(b.id)}" aria-controls="batch-images-${esc(b.id)}" aria-expanded="${!collapsedBatchImages.has(b.id)}">${collapsedBatchImages.has(b.id)?'展开图片 ⌄':'收起图片 ⌃'}</button></div></article>`;}).join('');}
function batchPanels(projectId=null,visibleJobs=null,batches=state.batches||[]){const list=batches.filter(b=>(!projectId||b.projectId===projectId)&&(!visibleJobs||visibleJobs.some(j=>j.batchId===b.id)));if(!list.length)return '';if(['aiediting','highlights','closeup','whitebg','retouch','anyedit','smart','sets','clothing','aplus','replica'].includes(draft?.kind))return compactBatchPanels(draft?.kind==='sets'?[...list].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))):list,visibleJobs);return `<div class="section-title"><h2>生成批次与输入快照</h2><span>历史回填会创建副本</span></div>${list.map(b=>`<article class="batch-panel"><div class="row spread">${batchHeading(b)}<span class="tag">${({queued:'排队中',running:'执行中',succeeded:'全部完成',partial:'部分失败',failed:'失败'})[b.status]}</span></div><p class="muted">${date(b.createdAt)} · ${b.total} 张 · 完成 ${b.counts.succeeded} / 失败 ${b.counts.failed} / 排队 ${b.counts.queued} / 运行 ${b.counts.running}</p><details><summary>查看本批统一视觉指导</summary><p>${esc(b.globalVisualDirection)}</p></details><div class="row">${b.counts.failed?btn('retry-batch','只重试失败项','outline',`data-id="${b.id}"`):''}${btn('restore-batch','回填为新企划','text-button',`data-id="${b.id}"`)}<a class="text-button" href="/api/batches/${b.id}/export">下载本批 ZIP ↓</a><details class="batch-more"><summary aria-label="更多批次操作">⋯</summary><div class="batch-more-menu">${deleteTaskButton('batches',b.id)}</div></details></div><div class="results-grid batch-results">${(visibleJobs||state.jobs).filter(j=>j.batchId===b.id).sort((a,b)=>a.cardIndex-b.cardIndex||a.outputIndex-b.outputIndex).map(jobCard).join('')}</div></article>`).join('')}`;}
let planDrawerOpen=false,planningPending=false;const planningProjects=new Set();
function capturePlanningSubmission(project){
 if(project.kind!=='sets')return null;
 const selected=setsDirection(project);
 const strategy=project.setsStrategy;
 const motive=strategy?.result?.directions?.find(d=>d.id===strategy.selectedId)?.motivation;
 const scope=[
  project.mainCount&&'主图 '+project.mainCount+' 张'+(project.mainRatio?' · '+project.mainRatio:''),
  project.detailCount&&'详情图 '+project.detailCount+' 张'+(project.detailRatio?' · '+project.detailRatio:'')
 ].filter(Boolean).join(' / ');
 const types=project.planningMode==='free'?(project.freeTypes||[]).map(type=>type.name+' × '+type.count+(type.typeId==='custom'&&type.goal?' · '+type.goal:'')).join('\n'):'';
 const references=(project.assetIds||[]).map((id,index)=>
  (asset(id)?.name||'参考图 '+(index+1))+' · '+(project.assetPurposes?.[id]==='spec'?'参数图':'商品图')
 ).join('\n');
 return {
  facts:[
   ['商品',project.product||'未命名商品'],
   ['出图',scope||(project.count?project.count+' 张':'')],
   ['平台与文案',[project.platform,project.language].filter(Boolean).join(' · ')],
   ['购买动机',motive],
   ['视觉方向',selected?.title||selected?.theme]
  ],
  details:[
   ['出图类型',types],['参考资料',references],['商品简报',project.brief],
   ['已确认规格',(project.confirmedSpecs||[]).map(spec=>[spec.label,spec.value].filter(Boolean).join(' · ')).join('\n')],
   ['核心卖点',project.evidenceSellingPoints],['风格要求',manualStyle(project)],
   ['补充要求',project.userRequirements]
  ]
 };
}
function planningSubmissionPanel(project){
 const request=planningRequests.get(project);
 if(!request?.submission)return '';
 const {facts,details}=request.submission;
 const rows=values=>values.filter(([,value])=>value).map(([label,value])=>
  '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>'
 ).join('');
 const expanded=request.phase==='running'||request.phase==='failed';
 return `<details class="planning-submission" ${expanded?'open':''}>
  <summary>本次提交的策划资料</summary>
  <dl>${rows(facts)}</dl>
  ${details.some(([,value])=>value)?`<details class="planning-submission-details"><summary>查看商品资料与出图要求</summary><dl>${rows(details)}</dl></details>`:''}
 </details>`;
}
function planningProgress(p){
 if(p.planningStatus!=='running'&&!planningProjects.has(p.id))return '';
 const elapsed=Math.max(0,Date.now()-Date.parse(p.planningStartedAt||new Date().toISOString()));
 const preview=planningRequests.get(p)?.streamText||'';
 return `<section class="planning-progress" aria-label="AI策划进度"><div class="row spread"><strong>正在策划方案</strong><span data-planning-elapsed>已用 ${seconds(elapsed)}</span></div><ol><li class="done">商品资料与出图要求已保存</li><li class="current" role="status">已提交策划请求，<span data-planning-stream-status>${preview?'正在接收模型输出':'等待方案返回'}</span><span class="planning-progress-dots" aria-hidden="true">…</span></li><li>返回后校验并展示逐张方案</li></ol>${p.kind==='sets'?`<pre class="planning-stream-preview" data-planning-stream aria-label="模型实时输出" tabindex="0" ${preview?'':'hidden'}>${esc(preview)}</pre>`:''}${planningRequests.get(p)?.submission?'':`<dl><div><dt>商品</dt><dd>${esc(p.product||'未命名商品')}</dd></div><div><dt>策划范围</dt><dd>${Number(p.count)||p.cards?.length||0} 张 · ${esc(p.platform||'')} · ${esc(p.language||'')}</dd></div><div><dt>视觉方向</dt><dd>${esc(p.style||'根据商品与模块要求策划')}</dd></div></dl>`}<p>返回后可查看统一视觉方向、每张图的用途、构图和提示词。</p></section>`;
}
function updatePlanningProgress(){const el=document.querySelector('[data-planning-elapsed]');if(el&&draft?.planningStartedAt)el.textContent='已用 '+seconds(Math.max(0,Date.now()-Date.parse(draft.planningStartedAt)));}
setInterval(updatePlanningProgress,1000);
function strategyDetails(p){
 if(p.kind!=='sets')return '';
 const strategy=p.creativeStrategy;
 if(!strategy)return '<p class="muted">本轮未记录策略依据，重新策划后可查看。</p>';
 return `<details class="strategy-details"><summary>查看策划依据与方向比较</summary>
   <p>购买动机为策略假设，需验证。</p>
   <p><strong>选择理由</strong> ${esc(strategy.selectionReason)}</p>
   ${strategy.directions.map(direction=>`<article class="review-issue">
     <strong>${direction.id===strategy.selectedId?'已选方向':'比较方向'} · ${esc(direction.motivation)}</strong>
     ${strategyDirectionFacts(strategy,direction)}
   </article>`).join('')}
   ${strategyThemeAndUncertainties(strategy)}
 </details>`;
}
function planDrawer(){const p=draft;if(p.kind==='clothing')return globalThis.ShelfieClothing.drawer(clothingContext(),planDrawerOpen);const video=p.kind==='video',pending=planningPending||p.planningStatus==='running'||planningProjects.has(p.id),showPlan=!pending&&p.cards.length>0;return `<button class="plan-drawer-tab" data-action="open-plan-drawer" aria-expanded="${planDrawerOpen}" aria-controls="plan-drawer">▦<span>策划方案</span><b class="${p.cards.length?'has-plan':'empty-plan'}">${p.cards.length}</b></button><aside id="plan-drawer" class="plan-drawer ${planDrawerOpen?'is-open':''}" role="dialog" aria-modal="false" aria-labelledby="plan-drawer-title" ${planDrawerOpen?'':'hidden'}><header class="plan-drawer-header"><div><h2 id="plan-drawer-title">${video?'分镜策划任务列表':p.kind==='clothing'?'服装场景策划任务列表':p.kind==='aplus'?'A+详情页策划任务列表':'电商套图策划任务列表'}</h2><p>方案与提示词可手动编辑</p></div><button data-action="close-plan-drawer" aria-label="收起策划方案">×</button></header><div class="plan-drawer-scroll">${planningReviewPanel(p)}${planningProgress(p)}${planningSubmissionPanel(p)}<div class="plan-drawer-summary"><strong>${pending?'正在生成策划方案…':'策划方案'}</strong><span>${pending?'完成后会在这里展示任务':p.cards.length+' 个任务'}</span>${showPlan?btn('export','导出企划 ↓','text-button'):''}</div>${showPlan?`${p.kind==='sets'?setsPlanReviewNotice(p):''}${strategyDetails(p)}${p.kind==='sets'?setsGuidance(p):field('整套统一视觉指导（可编辑）',`<textarea data-field="globalVisualDirection" rows="5" placeholder="共享配色、光线、版式与商品约束">${esc(p.globalVisualDirection||p.style)}</textarea>`)}<div class="plan-note"><p>逐张编辑标题、构图说明和提示词，勾选需要生成的方案。</p></div><div class="row spread select-row">${btn('toggle-all','全选 / 取消全选','text-button')}<span id="selected-count" class="muted"></span></div>${p.kind==='sets'&&p.multiSku?`<div class="row spread"><span class="muted">按画面用途推荐，可手动调整</span>${btn('recommend-skus','✧ 智能推荐 SKU','outline')}</div>`:''}${skuCoverage(p)}<div class="plan-cards">${p.cards.map((c,i)=>card(c,i,video)).join('')}</div><div class="generate-bar"><div><strong>${video?'分镜已准备就绪':p.kind==='sets'?'批量生成':'确认方案，让创意落地'}</strong><small>${video?'导出包含完整分镜文字的企划 ZIP':p.kind==='sets'?'提交所有勾选项，已生成的勾选项也会再次生成。':'每张图片独立提交任务，可单独重做'}</small></div>${p.kind==='sets'?btn('generate','生成已选图片','primary'):btn(video?'export':'generate',video?'导出分镜 ↓':isSampleProject(p)?'生成演示排版 →':'开始逐图生成 →','primary')}</div>`:p.kind==='sets'&&planningRequests.get(p)?.submission?'':empty(pending?'正在策划中…':'暂无策划任务',pending?'你可以继续浏览页面，等待策划完成。':'点击生成策划方案后，任务将在这里展示。',`<div class="empty-steps"><span>▧ 商品主图</span><span>✧ 品牌视觉</span><span>⌁ 使用场景</span></div>`)}</div></aside>`;}
function aplusHistoryJobs(){const ids=new Set(state.projects.filter(p=>p.kind==='aplus'&&p.id!==draft?.id).map(p=>p.id));return state.jobs.filter(j=>ids.has(j.projectId));}
function aplusResultsView(){
 const current=resultsForProject(),historyJobs=aplusHistoryJobs();
 const currentContent=current?'<section class="aplus-current-results"><div class="section-title"><h2>当前企划</h2></div>'+current+'</section>':'';
 const historyContent=historyJobs.length?'<section class="aplus-history-results"><div class="section-title"><h2>A+ 历史生成记录</h2><span>'+historyJobs.length+' 条任务 · 保留之前商品的作品</span></div>'+galleryJobBlocks(historyJobs)+'</section>':'';
 return currentContent+historyContent||empty('暂无生成记录','完成策划并生成后，作品会在这里展示。');
}
function resultsHeader(project,{planning=true,extraClass=''}={}){return `<header class="panel-title shared-results-header ${extraClass}"><h2 id="studio-results-title" class="results-sr-title">生成作品</h2>${galleryToolbar()}</header>`;}

function projectResultsView(){
  if(draft?.kind==='aplus')return '<div data-gallery-content>'+aplusResultsView()+'</div>';
  if(draft?.kind==='sets'){
    return `<div data-gallery-content>${galleryContent()}</div>`;
  }
  return resultsForProject()||empty('生成图片将在这里展示','策划方案在右侧栏查看和编辑，生成后可在这里预览、下载图片。');
}
let briefTab='product';
const briefTabs=[['product','商品资料'],['visual','视觉偏好（可选）'],['output','出图设置']];
function setsHeader(){return appHeader();}
function setBriefTab(tab){
  if(!briefTabs.some(([key])=>key===tab))return;
  briefTab=tab;
  document.querySelectorAll('[role="tab"][data-action="brief-tab"]').forEach(b=>{const selected=b.dataset.tab===tab;b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});
  document.querySelectorAll('[data-brief-panel]').forEach(panel=>panel.hidden=panel.dataset.briefPanel!==tab);
}
document.addEventListener('keydown',e=>{
  const tab=e.target.closest?.('[role="tab"][data-action="brief-tab"]');
  if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const index=briefTabs.findIndex(([key])=>key===tab.dataset.tab),next=e.key==='Home'?0:e.key==='End'?briefTabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+briefTabs.length)%briefTabs.length;
  setBriefTab(briefTabs[next][0]);document.querySelector('[data-tab="'+briefTab+'"]')?.focus();
});

let skuDrawerProjectId=null;
function skuPanel(p){if(p.kind!=='sets')return '';return `<section class="sku-panel sku-panel-compact"><div class="row spread"><strong>多规格商品</strong><label class="check"><input type="checkbox" data-multi-sku aria-label="启用多 SKU" ${p.multiSku===true?'checked':''}><span>启用多 SKU</span></label></div>${p.multiSku===true?'<div class="row spread"><small>已添加 '+(p.skus||[]).length+' 个规格</small>'+btn('open-sku-drawer','管理 SKU →','outline sku-manage-button')+'</div>':'<small>当前按单 SKU 商品处理</small>'}</section>`;}
function skuDrawer(p){if(p.kind!=='sets'||!p.multiSku||skuDrawerProjectId!==p.id)return '';return `<aside id="sku-drawer" class="plan-drawer sku-drawer" role="dialog" aria-modal="false" aria-labelledby="sku-drawer-title"><header class="plan-drawer-header"><div><h2 id="sku-drawer-title">管理商品 SKU</h2><p>绑定各款图片，填写独立材质、温度范围和参数。</p></div><button data-action="close-sku-drawer" aria-label="关闭 SKU 管理">×</button></header><div class="sku-drawer-scroll">${skuEditorContent(p)}</div><footer>${btn('close-sku-drawer','完成','primary full')}</footer></aside>`;}
function skuEditorContent(p){if(p.kind!=='sets')return '';const skus=p.skus||[];return `<section class="sku-panel">${p.multiSku?`<small>整套覆盖所有款式，每张图可展示一款或多款。先上传商品图，再绑定到对应 SKU。</small>${skus.map((s,i)=>`<details class="sku-editor" ${i===0?'open':''}><summary>${esc(s.name)} · ${s.assetIds.length} 张商品图</summary><div class="field"><span>规格名称</span><input data-sku-field="name" data-sku="${s.id}" value="${esc(s.name)}" maxlength="120" placeholder="例如：透明款 · 500ml"></div><div class="sku-image-options">${p.assetIds.filter(id=>p.assetPurposes?.[id]!=='spec').map(id=>{const a=asset(id);return a?`<label><input type="checkbox" data-sku-image="${s.id}" data-id="${id}" ${s.assetIds.includes(id)?'checked':''}><img src="${a.url}" alt="${esc(a.name)}"><span>${esc(a.name)}</span></label>`:''}).join('')||'<small>请先在上方上传各款商品图。</small>'}</div><div class="two-cols"><div class="field"><span>独立材质（空白继承共用）</span><input data-sku-field="material" data-sku="${s.id}" value="${esc(s.material||'')}" maxlength="80"></div><div class="field"><span>独立温度范围</span><input data-sku-field="temperatureRange" data-sku="${s.id}" value="${esc(s.temperatureRange||'')}" placeholder="空白继承共用" maxlength="120"></div></div><div class="field"><span>该款具体参数</span><textarea data-sku-field="specs" data-sku="${s.id}" rows="2" maxlength="2000" placeholder="容量、尺寸、重量等，按原始资料填写">${esc(s.specs||'')}</textarea></div>${btn('sku-remove','删除此规格','text-button',`data-id="${s.id}"`)}</details>`).join('')}${btn('sku-add','＋ 添加 SKU','outline')}<small>共用简报只填写共用属性，各款容量、尺寸等请填写到独立参数。</small>`:''}</section>`;}
function skuReferences(p,ids){
 return [...new Set(p.skus.filter(s=>ids.includes(s.id)).flatMap(s=>s.assetIds))];
}
function pausedSkuConflict(c,p){
 const ids=c.pausedSkuIds;
 return !p.multiSku&&Array.isArray(ids)&&(c.skuNeedsRewrite||c.skuBindingChanged||!ids.length||
  ids.some(id=>!p.skus?.some(s=>s.id===id))||JSON.stringify(skuReferences(p,ids))!==JSON.stringify(c.referenceAssetIds));
}
function switchTaskSkus(c,p,enabled){
 if(!enabled){
  c.pausedSkuIds=[...(c.skuIds||[])];
  c.skuIds=[];
  return;
 }
 const refs=c.referenceAssetIds||[];
 const saved=c.pausedSkuIds??(c.planSkuIds?.length?c.planSkuIds:null);
 // A new single-product card has no saved selection. Only infer unambiguous matches.
 const matches=p.skus.filter(s=>s.assetIds.length&&JSON.stringify(s.assetIds)===JSON.stringify(refs));
 const ids=saved??(matches.length===1?matches.map(s=>s.id):[]);
 c.skuIds=ids.filter(id=>p.skus.some(s=>s.id===id));
 delete c.pausedSkuIds;
 const bound=skuReferences(p,c.skuIds);
 const changed=!saved||c.skuIds.length!==ids.length||JSON.stringify(refs)!==JSON.stringify(bound);
 c.referenceAssetIds=bound;
 const pending=c.skuNeedsRewrite;
 syncTaskSkuText(c,p,changed);
 if(pending)c.skuNeedsRewrite=true;
}
function syncTaskSkuText(c,p,bindingChanged=false){
 if(bindingChanged)c.skuBindingChanged=true;
 const changed=Array.isArray(c.planSkuIds)?JSON.stringify([...c.planSkuIds].sort())!==JSON.stringify([...(c.skuIds||[])].sort()):true;
 c.skuNeedsRewrite=!!c.skuBindingChanged||changed||/【当前展示 SKU】/.test(c.prompt||'');
}
function skuTaskPicker(c){if(draft?.kind!=='sets'||!draft.multiSku)return '';return `<div class="sku-task-picker"><span>展示 SKU</span><div class="row">${(draft.skus||[]).map(s=>`<label class="check"><input type="checkbox" data-task-sku="${c.id}" data-id="${s.id}" ${c.skuIds?.includes(s.id)?'checked':''}>${esc(s.name)}</label>`).join('')}</div>${c.skuNeedsRewrite||/【当前展示 SKU】/.test(c.prompt||'')?`<div class="sku-rewrite-notice"><span>展示款式已更改，方案待更新</span>${btn('rewrite-sku-task','✧ 更新该图方案','outline',`data-id="${c.id}"`)}</div>`:''}</div>`;}
function skuCoverage(p){if(p.kind!=='sets'||!p.multiSku)return '';const skus=p.skus||[],cards=p.cards.filter(c=>c.selected);const missing=skus.filter(s=>!cards.some(c=>c.skuIds?.includes(s.id)));return `<div class="sku-coverage ${missing.length?'has-missing':''}" role="status"><strong>${missing.length?'待覆盖：'+esc(missing.map(s=>s.name).join('、')):'✓ 所选任务已覆盖全部 '+skus.length+' 个 SKU'}</strong><small>${skus.map(s=>esc(s.name)+' '+cards.filter(c=>c.skuIds?.includes(s.id)).length+' 张').join(' · ')}</small></div>`;}

function savedExplorationPlans(){
 const generated=new Set(state.jobs.map(j=>j.projectId));for(const b of state.batches||[])generated.add(b.projectId);
 const plans=historyRows('plans',state.projects)||state.projects.filter(p=>p.kind==='sets'&&p.cards?.length&&!generated.has(p.id)&&(p.retainedForExploration||p.explorationSourceId));
 return plans.length?`<div class="section-title"><h2>已保存的探索方案 · 尚未出图</h2></div>${historyPage("plans",plans,12,projectList,state.history?.plans)}`:'';
}
function setsPlanReviewNotice(p){
  return `<p role="status" data-sets-review="plan" ${p.setsPlanNeedsReview?'':'hidden'}>套图方案待更新。旧方案仍可查看，请重新策划后出图。</p>`;
}
function setsPlanningActions(p){
 const hasPlan=!!p.cards?.length;
 return `${setsPlanReviewNotice(p)}<div class="sets-planning-actions">${btn('plan',hasPlan?'重新策划方案':'生成套图方案 ↗','primary btn large')}${hasPlan?btn('explore-direction','✧ 探索新方向','outline btn large','title="以当前商品开启新一轮创作，避开近期重复创意"'):''}</div><p>${hasPlan?'重新策划沿用当前方向；探索新方向另开一轮创作。':'方案可在右侧查看，并逐张编辑提示词。'}${hasPlan?(p.multiSku?' 新方向完成后逐步确认 SKU 与构图。':' 新方向完成后确认方案再出图。'):''}</p>${p.explorationNote?`<p class="exploration-note">${esc(p.explorationNote)}</p>`:''}${p.explorationSourceId?btn('open-project','查看上一轮方案','text-button',`data-id="${esc(p.explorationSourceId)}"`):''}`;
}
function setsUploadTile(){
  return `<div class="sets-upload-tile">
    <label class="sets-upload-local">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2m-3 3 3-3 3 3M3 9v4h10V9"/></svg>
      本地上传<input id="upload" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="本地上传商品图片">
    </label>
    <label class="sets-upload-local">上传参数图<input id="sets-spec-upload" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="上传参数图"></label>
    <button type="button" class="sets-upload-library" data-action="pick-assets">
      <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1"/><circle cx="5.5" cy="6" r="1"/><path d="m3 12 4-4 2 2 2-2 3 3"/></svg>
      资产库
    </button>
    <small>或拖入文件</small>
  </div>`;
}
let setsPreviewProjectId=null;
let setsUploadBatch=null;
const setsPreviewUrls=new Map();

function clearSetsUploadBatch() {
  for (const item of setsUploadBatch?.items||[]) {
    if (setsPreviewUrls.get(item.asset?.id)!==item.url) URL.revokeObjectURL(item.url);
  }
  setsUploadBatch=null;
}

function clearSetsPreviews() {
  clearSetsUploadBatch();
  for (const url of setsPreviewUrls.values()) URL.revokeObjectURL(url);
  setsPreviewUrls.clear();
  setsPreviewProjectId=null;
}

function setsUploadPreviews(project,batch) {
  const cards=batch.items.filter(item=>!project.assetIds.includes(item.asset?.id)).map(item=>`
    <div class="upload-preview-item">
      <div class="upload-preview-open"><img src="${esc(item.url)}" alt="${esc(item.file.name)}" decoding="async"></div>
      <span class="upload-preview-caption" role="status">${batch.failed?'添加失败':item.status}</span>
    </div>`).join('');
  return cards+(batch.failed?`<div class="sets-upload-tile">
    ${btn('sets-upload-retry','重试添加','text-button')}
    ${btn('sets-upload-dismiss','移除待添加图片','text-button')}
  </div>`:'');
}

async function runSetsUpload(project,batch,withinBusy=false) {
  const operation=async()=>{
    batch.failed=false;
    for (const item of batch.items) item.status='等待上传';
    render();
    try {
      const additions=new Map();
      for (const item of batch.items) {
        item.status='上传中';
        render();
        const uploaded=item.asset||await getUpload(item.file);
        if (draft!==project||workspaceSuspended) throw Error('当前企划已切换，请重新添加。');
        item.asset=uploaded;
        if (projectHasAsset(uploaded)||additions.has(uploaded.id)) {
          item.status='重复图片';
          continue;
        }
        additions.set(uploaded.id,item);
        item.status='等待保存';
      }
      if (additions.size) {
        await saveSetsReferences(project,[...additions.keys()],batch.purpose);
        if (draft!==project) throw Error('当前企划已切换。');
        for (const [id,item] of additions) setsPreviewUrls.set(id,item.url);
      }
      const duplicates=batch.items.length-additions.size;
      clearSetsUploadBatch();
      if (additions.size||duplicates) toast([
        additions.size?`已添加 ${additions.size} 张图片`:'',
        duplicates?`已跳过 ${duplicates} 张重复图片`:'',
      ].filter(Boolean).join('，'));
    } catch (error) {
      if (setsUploadBatch!==batch) return;
      batch.failed=true;
      toast(error.message||'图片添加失败，请重试。');
    }
    render();
  };
  if(withinBusy)await operation();else await withBusy(operation);
}

async function startSetsUpload(files,purpose,withinBusy=false) {
  if (busy&&!withinBusy||setsUploadBatch) throw Error('请先完成或处理当前这批图片。');
  const project=draft;
  const valid=[...files].filter(validUpload);
  const slots=Math.max(0,6-project.assetIds.length);
  if (valid.length>slots) toast('每个企划最多使用 6 张图片');
  const items=valid.slice(0,slots).map(file=>({file,url:URL.createObjectURL(file),status:'等待上传'}));
  if (!items.length) return;
  if (setsPreviewProjectId!==project.id) clearSetsPreviews();
  setsPreviewProjectId=project.id;
  setsUploadBatch={projectId:project.id,purpose,items,failed:false};
  await runSetsUpload(project,setsUploadBatch,withinBusy);
}


function setsWorkbench(){
  const p=draft,refs=p.assetIds.map(k=>asset(k)).filter(Boolean);
  if(setsPreviewProjectId&&setsPreviewProjectId!==p.id)clearSetsPreviews();
  const pending=setsUploadBatch?.projectId===p.id?setsUploadBatch:null;
  const previewCount=refs.length+(pending?.items.filter(item=>!p.assetIds.includes(item.asset?.id)).length||0);
  const product=`<div class="brief-section-heading reset-heading"><div><h3 class="workflow-step-title"><b class="workflow-step-number">1.</b> 商品与素材</h3><p class="sets-upload-note">*最多 6 张图片。商品图仅限同一商品的不同角度。</p></div>${btn('sets-reset','↺','parameter-reset','title="重置参数" aria-label="重置参数"')}</div>
    <div class="field"><span>商品图片 <small>${refs.length} / 6</small></span><div class="upload-area sets-product-upload ${refs.length?'has-images':''}" id="dropzone"><div class="upload-preview-grid">${refs.map(a=>`<div class="upload-preview-item"><button class="upload-preview-open m-zoom" data-action="preview" data-id="${a.id}" aria-label="预览 ${esc(a.name)}"><img src="${esc(setsPreviewProjectId===p.id?setsPreviewUrls.get(a.id)||a.url:a.url)}" alt="${esc(a.name)}" title="${esc(a.name)}" width="160" height="160" decoding="async"></button><button class="upload-preview-remove" title="移除此图片" aria-label="移除 ${esc(a.name)}" data-action="remove-ref" data-id="${a.id}">×</button><select class="asset-purpose" data-purpose="${a.id}" aria-label="${esc(a.name)}的图片用途"><option value="product" ${p.assetPurposes?.[a.id]!=='spec'?'selected':''}>商品图</option><option value="spec" ${p.assetPurposes?.[a.id]==='spec'?'selected':''}>参数图</option></select></div>`).join('')}${setsUploadBatch?.projectId===p.id?setsUploadPreviews(p,setsUploadBatch):refs.length<6?setsUploadTile():''}</div>${refs.length===0?'<div class="sets-upload-help"><small>商品图 · 用于生成；参数图 · 仅提取资料</small><small>JPG / PNG / WebP · 单张 ≤ 10MB</small></div>':''}</div></div>

    <div class="two-cols product-identity material-temperature-row">${materialField(p)}${temperatureField(p)}</div>
    <div class="two-cols">${field('目标市场',select('market',Object.keys(state.config.markets),p.market))}${field('销售平台',select('platform',state.config.markets[p.market],p.platform))}</div>${field('文案语言',select('language',state.config.languages,p.language))}
    ${skuPanel(p)}<div class="field"><div class="row spread"><span>商品理解与卖点</span><div class="row brief-ai-actions">${btn('analyze','✧ AI帮写','text-button')}${btn('analysis-monitor','耗时监控','text-button')}</div></div><textarea data-field="brief" rows="7" placeholder="填写商品特点、适用人群、使用场景和已确认参数">${esc(p.brief)}</textarea><small>${esc(analysisLabel(p))}</small><small id="brief-platform-notice" role="status" class="brief-platform-notice" ${briefPlatformNotice(p)?'':'hidden'}>${esc(briefPlatformNotice(p))}</small></div>`;
  const output=`<div class="brief-section-heading"><h3 class="workflow-step-title"><b class="workflow-step-number">2.</b> 出图设置</h3><p>确定图片类型、比例和生成方式。</p></div>${planningControls(p)}`;
  return `<div class="sets-workspace">${imageModelSuggestions()}
    <div class="workspace"><section class="form-panel" aria-label="创作简报"><div class="brief-panels"><section class="brief-section" aria-label="商品资料">${product}${purchaseAudienceOptions(p)}</section>${setsVisualPanel(p)}<section class="brief-section combined-output-settings" aria-label="出图设置">${output}</section></div><div class="brief-submit">${modelConnectionStatus(p,false)}${setsPlanningActions(p)}</div></section>
    <section class="results-panel" aria-labelledby="studio-results-title">${resultsHeader(p)}<div id="project-results">${projectResultsView()}</div></section></div></div>${planDrawer()}${setsVisualDrawer(p)}${skuDrawer(p)}`;
}

function workbench(){if(['whitebg','highlights','closeup'].includes(draft?.kind))return globalThis.ShelfieWhitebg.workbench(clothingContext());if(draft?.kind==='retouch')return globalThis.ShelfieRetouch.workbench(clothingContext());if(draft?.kind==='aiediting')return globalThis.ShelfieEditing.workbench(clothingContext());if(draft?.kind==='anyedit')return globalThis.ShelfieAnyedit.workbench(clothingContext());if(draft?.kind==='smart')return globalThis.ShelfieSmart.workbench(clothingContext());if(draft?.kind==='replica')return globalThis.ShelfieReplica.workbench(clothingContext());if(draft?.kind==='clothing')return clothingWorkbench(clothingContext());if(draft?.kind==='aplus')return aplusWorkbench();if(draft?.kind==='sets')return setsWorkbench();if(!draft)return empty('正在准备创作空间…','');const p=draft,video=p.kind==='video';const refs=p.assetIds.map(k=>asset(k)).filter(Boolean);return `<div class="workbench-toolbar"><div class="workflow"><span class="current"><b>1</b> 商品与素材</span><i>→</i><span class="${p.cards.length?'current':''}"><b>2</b> ${video?'分镜策划':'风格与方案'}</span><i>→</i><span><b>3</b> ${video?'导出分镜':'逐图任务与作品'}</span></div><div class="workspace-actions">${btn('new-current','＋ 新建企划','outline')}${btn('save','保存企划','outline')}<span id="save-state" class="save-state"></span></div></div>${imageModelSuggestions()}<div class="workspace"><section class="form-panel"><div class="panel-title"><h2 class="workflow-step-title"><b class="workflow-step-number">1</b>创作简报</h2><span class="tag">${video?'分镜策划':p.kind==='single'?'单图':'套图'}</span></div>${field('企划名称',`<input data-field="name" value="${esc(p.name)}" maxlength="120" placeholder="为这次创作取个名字">`)}<div class="field"><span>商品图片 <small>${refs.length}/6</small></span><div class="upload-area ${refs.length?'has-images':''}" id="dropzone">${refs.length?`<div class="upload-preview-grid">${refs.map(a=>`<div class="upload-preview-item"><button class="upload-preview-open" data-action="preview" data-id="${a.id}" aria-label="预览 ${esc(a.name)}"><img src="${a.url}" alt="${esc(a.name)}"></button><button class="upload-preview-remove" title="移除此图片" aria-label="移除 ${esc(a.name)}" data-action="remove-ref" data-id="${a.id}">×</button><span class="upload-preview-caption">${a.source==='sample'?'示例插画':esc(a.name)}</span><select class="asset-purpose" data-purpose="${a.id}" aria-label="图片用途"><option value="product" ${p.assetPurposes?.[a.id]!=='spec'?'selected':''}>商品图 · 用于生成</option><option value="spec" ${p.assetPurposes?.[a.id]==='spec'?'selected':''}>参数图 · 仅提取资料</option></select></div>`).join('')}${refs.length<6?`<label class="upload-add-tile"><span>＋</span><strong>继续添加</strong><small>也可拖入图片</small><input id="upload" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="继续上传商品图片"></label>`:''}</div>`:`<div class="upload-symbol">↥</div><strong>上传商品图片</strong><p>拖入文件，或点击选择图片</p><small>JPG / PNG / WebP，单张 ≤ 10MB</small><input id="upload" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="上传商品图片">`}</div><div class="row spread">${btn('pick-assets','从素材库选择','text-button')}${btn('use-sample','填入原创示例','text-button')}</div></div><div class="two-cols product-identity">${field('商品名称',`<input data-field="product" value="${esc(p.product)}" placeholder="例如：晨间随行杯" maxlength="120">`)}${materialField(p)}</div><div class="field"><div class="row spread"><span>商品理解与卖点</span><div class="row">${btn('analyze','AI帮写','text-button')}${btn('analysis-monitor','耗时监控','text-button')}</div></div><textarea data-field="brief" rows="9" placeholder="建议包含以下信息，生成更精准：&#10;1. 产品名称&#10;2. 核心卖点&#10;3. 适用人群&#10;4. 期望场景&#10;5. 具体参数（仅填写你提供的信息）">${esc(p.brief)}</textarea><small>${esc(analysisLabel(p))}</small></div><div class="two-cols">${field('目标市场',select('market',Object.keys(state.config.markets),p.market))}${field('销售平台',select('platform',state.config.markets[p.market],p.platform))}</div>${field('文案语言',select('language',state.config.languages,p.language))}<div class="divider"></div>${styleExploration(p)}<h3 class="small-title workflow-step-title"><b class="workflow-step-number">3</b>预设与自定义视觉方向</h3><div class="style-options">${state.config.styles.map((s,i)=>`<button data-action="choose-style" data-style="${esc(s)}" class="style-option ${p.style===s?'chosen':''}"><i style="background:${['#9baa91','#d9b99a','#99b2c4','#a6a19a'][i]}"></i>${s}</button>`).join('')}</div>${planningControls(p)}${field('风格描述（可编辑）',`<textarea data-field="style" rows="2" placeholder="选择上方方向，或手动输入自定义风格">${esc(p.style)}</textarea>`)}<div class="two-cols">${p.kind==='single'?field('图片类型',select('singleType',['白底主图','生活场景','核心卖点'],p.singleType)):video?field(video?'分镜数量':'套图任务数',`<input type="number" min="1" max="16" data-field="count" value="${p.count}">`):''}${video?field('输出比例',select('ratio',state.config.ratios,p.ratio)):''}</div>${!video&&!isSampleProject(p)&&state.settings.imageReady?field('生成质量',select('quality',state.config.qualities,p.quality)):''}${modelConnectionStatus(p,video)}${btn('plan',p.cards.length?'重新策划方案 ↗':video?'生成分镜方案 ↗':'生成套图方案 ↗','primary full large')}</section><section class="results-panel">${resultsHeader(p)}<div id="project-results">${projectResultsView()}</div></section></div>${planDrawer()}`;}
const expandedPlanCards=new Set();
const setsCopyLabels=[['headline','主标题'],['subheadline','副标题'],['paramText','参数原文']];
function setsCardHasNoCopy(project,card){
 return project.language==='无文案';
}
let copyReviewDialog=null;
function copyReviewButton(card){
 if(draft.kind!=='sets'||draft.language==='无文案')return '';
 const valid=card.copyReview?.prompt===card.prompt;
 return '<p class="muted">'+(valid?'当前正文已人工复核':card.copySource?.kind==='generated'?'当前正文来自策划结果':'旧正文或来源不明，请复核禁字要求')+'</p>'+btn('review-copy-conflict','保存并复核正文','text-button','data-id="'+esc(card.id)+'"');
}
async function openCopyReview(cardId){
 requireResolvedConflict();await save();const projectId=draft.id;
 const review=await api('/api/projects/'+projectId+'/confirm-copy-conflict');
 const row=review.cards.find(c=>c.cardId===cardId);if(!row)throw Error('卡片已不存在');
 if(dirty||draft.cards.find(c=>c.id===cardId)?.prompt!==row.prompt)throw Error('正文正在修改，请保存后重新复核');
 copyReviewDialog={projectId,updatedAt:review.updatedAt,...row};
 const blocked=row.diagnosis?.reason==='recorded_no_text_conflict';
 modal('<section class="copy-review-panel"><h2>复核正文中的文字要求</h2><p>核对原正文和当前正文，确认当前正文允许安排主标题等上图文字。</p><h3>来源正文</h3><pre>'+esc(row.originalPrompt??'未保存来源正文，请完整核对当前正文。')+'</pre><h3>当前正文</h3><pre>'+esc(row.prompt)+'</pre>'+(blocked?'<p class="error-text">仍含已记录的禁字片段：'+esc(row.clauses.filter(c=>row.prompt.includes(c)).join('；'))+'。请关闭后手动修改，再重新复核。</p>':'<label class="check"><input type="checkbox" id="copy-review-confirmed">我已核对，当前正文没有禁止整张图片加字的要求。</label>')+'<p class="muted">此确认仅复核正文；主标题、参数和成图仍须分别核对。再次编辑正文后需重新确认。</p><div class="row">'+btn('close-dialog','返回编辑','outline')+(blocked?'':btn('confirm-copy-conflict','确认当前正文','primary'))+'</div></section>');
}
async function submitCopyReview(){
 requireResolvedConflict();
 const review=copyReviewDialog;
 if(!review||draft?.id!==review.projectId)throw Error('企划已切换，请重新复核');
 if(!document.querySelector('#copy-review-confirmed')?.checked)throw Error('请先逐字核对并勾选确认');
 await save();
 const saved=await api('/api/projects/'+review.projectId+'/confirm-copy-conflict','POST',{updatedAt:review.updatedAt,cardId:review.cardId,sourceVersion:review.sourceVersion,prompt:review.prompt,promptHash:review.promptHash,confirmed:true});
 if(draft?.id!==review.projectId)return;
 draft.updatedAt=saved.updatedAt;
 if(!dirty)draft.cards=saved.cards;
 copyReviewDialog=null;$('#dialog').close();render();toast('当前正文已复核；主标题和参数仍按原规则检查');
}
function setsCopyEditor(card){
 const copy=card.lockedCopy||{};
 const noCopy=setsCardHasNoCopy(draft,card);
 const fields=noCopy?'':setsCopyLabels.map(([key,label])=>field(label,'<textarea rows="2" data-sets-copy="'+key+'" data-id="'+esc(card.id)+'">'+esc(copy[key])+'</textarea>')).join('');
 const waiting=!copy.paramText&&!noCopy&&(['specs','specs-detail'].includes(card.typeId)||/规格|尺寸|参数/.test(card.cateName));
 return (waiting?'<p class="muted">请填写这张图的参数原文。</p>':'')+fields;
}
function card(c,i,video){const expanded=expandedPlanCards.has(c.id);return `<article class="plan-card collapsible-plan-card"><div class="card-heading"><label class="check"><input type="checkbox" data-card="${c.id}" data-key="selected" ${c.selected?'checked':''}><span>${String(i+1).padStart(2,'0')}</span></label><strong class="plan-task-title">${esc(c.title)}</strong><button type="button" class="plan-detail-toggle" data-action="toggle-plan-details" data-id="${esc(c.id)}" aria-expanded="${expanded}" aria-controls="plan-details-${esc(c.id)}">${expanded?'收起详情':'展开详情'} <span aria-hidden="true">${expanded?'⌃':'⌄'}</span></button></div>${c.referenceNeedsReview?'<p class="error-text">商品参考图已移除，请重新策划；多 SKU 也可更新该图方案。</p>':''}${draft.kind==='sets'&&pausedSkuConflict(c,draft)?'<p class="error-text">款式或参考图已更改，请重新策划或开启多 SKU 更新该图方案。</p>':''}${skuTaskPicker(c)}<div class="plan-task-details" id="plan-details-${esc(c.id)}" ${expanded?'':'hidden'}>${draft.kind==='sets'?setsCopyEditor(c):''}${field('任务名称',`<input class="card-title" data-card="${c.id}" data-key="title" value="${esc(c.title)}" aria-label="任务名称">`)}${field('任务目的 / 构图',`<textarea data-card="${c.id}" data-key="description" rows="3">${esc(c.description||c.role)}</textarea>`)}${field('独立生成提示词',`<textarea data-card="${c.id}" data-key="prompt" rows="6">${esc(c.prompt)}</textarea>`)}${copyReviewButton(c)}${!video?`<div class="task-params">${field('内容方向',`<input data-card="${c.id}" data-key="cateName" value="${esc(c.cateName||'自定义')}">`)}${field('输出角色',taskSelect(c,'outputKind',['main','detail'],c.outputKind||'main'))}${field('比例',taskSelect(c,'imgRatio',state.config.ratios,c.imgRatio||draft.ratio))}${field('输出分辨率',taskSelect(c,'size',taskSizes(c.imgRatio||draft.ratio),c.size||state.config.sizes[draft.ratio]))}${field('张数',`<input type="number" min="1" max="10" data-card="${c.id}" data-key="imgNum" value="${c.imgNum||1}">`)}${draft.kind==='sets'?'':field('质量',taskSelect(c,'quality',state.config.qualities,c.quality||draft.quality))}</div>${draft.kind==='clothing'?field('图片模型',`<input data-card="${c.id}" data-key="model" value="${esc(c.model)}" placeholder="跟随全局模型">`):''}<details><summary>任务参考图（只传商品图）</summary><div class="task-reference-list">${draft.assetIds.filter(k=>draft.assetPurposes?.[k]!=='spec'&&(!draft.multiSku||c.referenceAssetIds.includes(k))).map(k=>{const a=asset(k);return a?`<label><input type="checkbox" data-task-ref="${c.id}" data-id="${k}" ${draft.multiSku?'disabled':''} ${(c.referenceAssetIds||draft.assetIds).includes(k)?'checked':''}><img src="${a.url}" alt="${esc(a.name)}"><span>${esc(a.name)}</span></label>`:'';}).join('')}</div></details><div class="card-bottom">${draft.kind==='sets'&&c.typeId!=='custom'&&(['poster','hero-detail'].includes(c.typeId)||/营销主图|营销海报|主视觉海报|首屏视觉/.test(c.cateName||''))?btn('review-marketing','优化营销方案','text-button',`data-id="${c.id}"`):''}${btn('copy-task','复制','text-button',`data-id="${c.id}"`)}${btn('delete-task','删除','text-button',`data-id="${c.id}"`)}${btn('generate-one','执行此任务 ↗','text-button',`data-id="${c.id}"`)}</div>`:''}</div></article>`;}

function setsRestoredBatch(){
 if(draft?.kind!=='sets'||state.jobs.some(j=>j.projectId===draft.id))return null;
 let restoredBatchId=draft.restoredBatchId;try{restoredBatchId ||= sessionStorage.getItem('shelfie-restored-batch:'+draft.id);}catch{}
 if(restoredBatchId)return (state.batches||[]).find(b=>b.id===restoredBatchId)||null;
 // Compatibility for copies restored before the source batch was recorded.
 if(!draft.name?.endsWith(' · 历史副本')||!draft.cards?.length)return null;
 return (state.batches||[]).find(b=>b.snapshot?.kind==='sets'&&b.snapshot.cards?.length===draft.cards.length&&b.snapshot.cards.every((c,i)=>c.id===draft.cards[i].id))||null;
}
function setsResultProjectId(){const restored=setsRestoredBatch();return restored?restored.projectId:draft.kind==='sets'&&draft.completedSetsSourceId&&!state.jobs.some(j=>j.projectId===draft.id)?draft.completedSetsSourceId:draft.id;}
function resultsForProject(){if(!draft)return '';const resultProjectId=setsResultProjectId();const legacy=state.jobs.filter(j=>j.projectId===resultProjectId&&!(state.batches||[]).some(b=>b.id===j.batchId));return batchPanels(resultProjectId)+(legacy.length?'<div class="section-title"><h2>早期任务记录</h2></div><div class="results-grid">'+legacy.map(jobCard).join('')+'</div>':'');}
const statusNames={queued:'排队中',running:'制作中',succeeded:'已完成',failed:'未完成'};
function jobCard(j){const a=asset(j.resultId);return `<article class="result-card"><div class="result-image">${a?`<button class="result-preview" data-action="preview" data-id="${a.id}" aria-label="查看图片：${esc(j.title)}"><img src="${a.url}?thumb" alt="${esc(j.title)}" loading="lazy" decoding="async" width="1024" height="1024"></button>`:`<div class="job-placeholder ${j.status}">${j.status==='failed'?'!':'✧'}<small>${statusNames[j.status]}</small></div>`}<span class="result-mode ${j.mode==='demo'?'demo':''}">${j.mode==='demo'?'演示 · 非 AI 生成':'AI 生成'}</span></div><div class="result-info"><div class="row spread"><strong>${esc(j.title)}${j.outputIndex!==undefined?' · '+(j.outputIndex+1):''}</strong><span class="status ${j.status}">${statusNames[j.status]}</span></div><small>${esc(j.projectName)} · ${date(j.createdAt)}</small>${j.error?`<p class="error-text">${esc(j.error)}</p>`:''}<div class="row">${a?`<a class="text-button" href="${a.url}?download" download>下载图片 ↓</a>`:''}${a&&j.status==='succeeded'&&j.mode==='live'&&a.source==='ai'?btn('edit-image-text','编辑文字','text-button',`data-id="${j.id}"`):''}${['failed','succeeded'].includes(j.status)?btn('retry-job','再次生成','text-button',`data-id="${j.id}"`):''}${j.timing?btn('generation-timing','耗时','text-button',`data-id="${j.id}"`):''}${!j.batchId||!state.batches.some(b=>b.id===j.batchId)?deleteTaskButton('jobs',j.id):''}</div></div></article>`;}
function assetsPage(){const list=state.assets.filter(a=>filter==='all'||a.source===filter);return `${intro('YOUR CREATIVE LIBRARY','素材，让创意有了起点。','商品原图与完成作品统一保存，可在不同企划间复用。',btn('upload-library','＋ 上传素材','primary'))}<div class="tabs">${[['all','全部素材'],['upload','上传原图'],['demo','演示作品'],['ai','AI 作品'],['sample','示例插画']].map(([v,n])=>`<button data-action="filter" data-value="${v}" class="${filter===v?'active':''}">${n}</button>`).join('')}</div><input id="library-upload" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>${list.length?`<div class="asset-grid">${list.map(a=>`<article class="asset-card"><button class="asset-image" data-action="preview" data-id="${a.id}"><img src="${a.url}" alt="${esc(a.name)}"><span class="tag">${{upload:'上传原图',demo:'演示排版',ai:'AI 作品',sample:'原创插画'}[a.source]}</span></button><div class="asset-info"><strong>${esc(a.name)}</strong><small>${(a.size/1024).toFixed(0)} KB · ${date(a.createdAt)}</small><div class="row">${btn('rename-asset','重命名','text-button',`data-id="${a.id}"`)}<a class="text-button" href="${a.url}?download">下载 ↓</a></div></div></article>`).join('')}</div>`:empty('这个分类还没有素材','上传商品图片，或在工作台完成作品。')}`;}
const historyPages={projects:0,plans:0,batches:0,jobs:0};
function historyRows(key,items){
  if(!state.history)return null;
  const lookup=new Map(items.map(row=>[row.id,row]));
  return state.history[key].ids.map(id=>lookup.get(id)).filter(Boolean);
}
function historyPage(key,items,size,view,meta){
  const count=meta?.count??items.length;
  const total=Math.ceil(count/(meta?.size||size));
  const page=historyPages[key]=meta?.page??Math.max(0,Math.min(historyPages[key],total-1));
  const content=view(meta?items:items.slice(page*size,(page+1)*size));
  if(total<=1)return content;
  const button=(step,label)=>btn('history-page',label,'outline','data-section="'+key+'" data-step="'+step+'"'+(page+step<0||page+step>=total?' disabled':''));
  return '<section id="history-'+key+'">'+content+'<div class="row spread">'+button(-1,'上一页')+'<span>第 '+(page+1)+' / '+total+' 页 · 共 '+count+' 条</span>'+button(1,'下一页')+'</div></section>';
}
function history(){
 const projects=historyRows('projects',state.projects)||generatedProjects();
 const batches=historyRows('batches',state.batches)||state.batches||[];
 const jobs=historyRows('jobs',state.jobs)||state.jobs.filter(j=>filter==='all'||j.status===filter);return `${intro('EVERY IDEA HAS A STORY','每一步创作，都值得保存。','重新打开企划、查看逐图状态、下载结果。关闭页面不会中断后台队列。')}<div class="section-title"><h2>历史生成</h2><span>${state.history?.projects.count??projects.length} 份</span></div>${historyPage("projects",projects,12,projectList,state.history?.projects)}${savedExplorationPlans()}${historyPage("batches",batches,5,list=>batchPanels(null,null,list),state.history?.batches)}<div class="section-title"><h2>逐图任务与作品</h2><span>每张图片保留独立记录</span></div><div class="tabs">${[['all','全部任务'],['running','制作中'],['queued','排队中'],['succeeded','已完成'],['failed','未完成']].map(([v,n])=>`<button data-action="filter" data-value="${v}" class="${filter===v?'active':''}">${n}</button>`).join('')}</div>${jobs.length?`${historyPage("jobs",jobs,24,list=>'<div class="history-grid">'+list.map(jobCard).join('')+'</div>',state.history?.jobs)}`:empty('暂时没有这类任务','在电商套图中确认方案，创建你的第一组作品。')}`;}
function agent(){return `${intro('A SPACE FOR WHAT COMES NEXT','下一步，让想法自由生长。','Agent 对话与画板入口已规划，当前版本尚未实现。')}<div class="agent-preview"><div class="agent-chat"><span class="tag">功能预告 · 不可执行</span><h2>从一句想法，<br>到一张创作地图。</h2><p>未来在这里讨论商品、引用素材、确认任务，再把结果铺到画板。</p><a class="primary" href="#sets">先去套图工作台 →</a></div><div class="agent-board"><div>▧ 商品素材</div><span>→</span><div>✧ 确认方案</div><span>→</span><div>▦ 作品画板</div></div></div>`;}
let generationSubmitting=null;
function generationFeedback(cardId){
 if(!draft)return null;
 if(generationSubmitting===draft.id)return {label:'正在提交生成任务…',disabled:true,pending:true};
 if(draft.kind==='sets'&&draft.setsPlanNeedsReview)return {label:'套图方案待更新',disabled:true};
 if(state.setsPage&&draft.kind==='sets'){
  const info=state.setsPage.feedback.find(f=>f.projectId===draft.id&&f.cardId===(cardId||undefined));
  if(!info)return null;
  if(info.running)return {label:'生成中 · '+info.done+'/'+info.total+'（'+info.running+' 张处理中）',disabled:true,pending:true};
  return {label:info.failed?'本批已结束 · '+info.failed+' 张失败 · 再次生成':'生成完成 · 再次生成',disabled:false,pending:false};
 }
 const jobs=state.jobs.filter(j=>j.projectId===draft.id&&(!cardId||j.cardId===cardId));
 const active=jobs.filter(j=>['queued','running'].includes(j.status));
 if(active.length){const batchIds=new Set(active.map(j=>j.batchId));const batch=jobs.filter(j=>batchIds.has(j.batchId));const done=batch.filter(j=>['succeeded','failed'].includes(j.status)).length;return {label:'生成中 · '+done+'/'+batch.length+'（'+active.length+' 张处理中）',disabled:true,pending:true};}
 if(!jobs.length)return null;
 const latest=jobs.reduce((a,b)=>String(a.createdAt)>String(b.createdAt)?a:b);
 const batch=jobs.filter(j=>j.batchId===latest.batchId),failed=batch.filter(j=>j.status==='failed').length;
 return {label:failed?'本批已结束 · '+failed+' 张失败 · 再次生成':'生成完成 · 再次生成',disabled:false,pending:false};
}
function updateGenerationFeedback(){
 document.querySelectorAll('button[data-action="generate"],button[data-action="generate-one"]').forEach(b=>{
  const feedback=generationFeedback(b.dataset.action==='generate-one'?b.dataset.id:null);
  if(!b.dataset.idleLabel)b.dataset.idleLabel=b.textContent;
  b.textContent=feedback?.label||b.dataset.idleLabel;b.disabled=hasSaveConflict()||busy||!!feedback?.disabled;
  b.setAttribute('aria-busy',String(!!feedback?.pending));b.setAttribute('aria-live','polite');
 });
}

function updateBadges(){updateMonitor();updateBriefPlatformNotice();const el=$('#save-state');if(el)el.textContent=hasUnsavedInput()?(preparingServerContent()?'有未保存修改 · 保存已暂停':'有修改 · 即将保存'):'已保存到本机';const c=$('#selected-count');if(c&&draft)c.textContent=`已选 ${draft.cards.filter(c=>c.selected).length} / ${draft.cards.length} 个任务，合计 ${draft.cards.filter(c=>c.selected).reduce((n,c)=>n+(Number(c.imgNum)||1),0)} 张图片`;document.querySelectorAll('button[data-action="plan"],button[data-action="explore-direction"],button[data-action="analyze"],button[data-action="visual-analyze"],button[data-action="visual-analyze"],button[data-action="generate"],button[data-action="generate-one"]').forEach(b=>b.disabled=busy||!!(draft&&(projectAnalysisRunning(draft.id)||setsUploadBatch?.projectId===draft.id)));if(draft?.kind==='sets'){
  const blocked=busy||projectAnalysisRunning(draft.id)||preparingServerContent();
  updateVisualLoading();
  const review={strategy:draft.setsStrategy?.needsReview,visual:draft.setsVisualNeedsReview,plan:draft.setsPlanNeedsReview};
  document.querySelectorAll('[data-sets-review]').forEach(status=>status.hidden=!review[status.dataset.setsReview]);
  document.querySelectorAll('[data-action="generate-sets-strategy"]').forEach(button=>button.disabled=blocked);
  document.querySelectorAll('[data-action="choose-sets-strategy"]').forEach(button=>button.disabled=blocked||!!review.strategy||button.getAttribute('aria-pressed')==='true');
  document.querySelectorAll('.sets-visual-drawer [data-action="choose-direction"]').forEach(button=>button.disabled=blocked||!!review.visual);
  document.querySelectorAll('[data-action="visual-analyze"]').forEach(button=>button.disabled=blocked||!draft.setsStrategy?.selectedId||draft.setsStrategy.needsReview);
}updateStrategyLoading();updateGenerationFeedback();updateConflictPresentation();if(preparingServerContent())document.querySelectorAll('[data-action="plan"],[data-action="generate"],[data-action="generate-one"],[data-action="analyze"]').forEach(b=>b.disabled=true);}
function markDirty(userEdit=true){if(userEdit)notePlanningEdit(draft);dirty=true;if(draft?.kind==='sets')draftLifecycle.edited(draft);updateBadges();scheduleDraftSave(draft);}
export async function saveBeforePageRefresh(){
  if(preparingServerContent())throw Error('正在核对服务器内容，当前输入已保留。');
  do { await save(); } while(draft&&dirty);
}
async function save(){
 clearTimeout(saveTimer);
 if(!draft||!dirty)return savePromise;
 const current=draft,replyTicket=currentDraftTicket();
 if(current.kind==='sets'&&!draftLifecycle.active(current))throw ignoredDraftReply();
 if(current.product?.trim()&&(!current.name||current.name==='未命名商品企划'))current.name=current.product.trim().slice(0,120);
 const data=structuredClone(current),visualAtStart=appliedVisualResults.get(current),editAtStart=planningEditVersion(current);
 pendingDraftSaves.set(current,(pendingDraftSaves.get(current)||0)+1);
 const finishQueued=current.kind==='sets'?draftLifecycle.queue(current):null;
 dirty=false;
 savePromise=savePromise.catch(()=>{}).then(async()=>{
  try{
   if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
   data.updatedAt=current.updatedAt;
   const saved=await api(`/api/projects/${current.id}`,'PUT',data);
   if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
   const visualChanged=appliedVisualResults.get(current)!==visualAtStart;
   // An older save must not undo a visual merge or roll back its version.
   if(!visualChanged&&acceptsDraftReply(replyTicket)&&!hasSaveConflict(current)){
    current.updatedAt=saved.updatedAt;
    if(!dirty&&draft===current&&planningEditVersion(current)===editAtStart){
     draft.brief=saved.brief;draft.material=saved.material;
     if(draft.kind==='sets')for(const key of ['style','styleManual','selectedStyleDirectionId','selectedStyleDirection','setsStrategy','unappliedVisualResult','setsVisualNeedsReview','setsPlanNeedsReview','purchaseAudience','confirmedSpecs','cards'])draft[key]=saved[key];
     const briefInput=document.querySelector('[data-field="brief"]');if(briefInput)briefInput.value=saved.brief;
    }
    if(draft===current){draft.analysisContext=saved.analysisContext;draft.updatedAt=saved.updatedAt;}
    const idx=state.projects.findIndex(x=>x.id===saved.id);if(idx>=0)state.projects[idx]=saved;
   }
   if(draft===current&&dirty)markDirty(false);
   updateBadges();
  }catch(e){
   if(isIgnoredDraftReply(e)||!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
   if(draft===current)dirty=true;
   updateBadges();throw e;
  }finally{
   finishQueued?.();
   if(draft===current&&hasSaveConflict(current))dirty=true;
   const remaining=(pendingDraftSaves.get(current)||1)-1;
   if(remaining)pendingDraftSaves.set(current,remaining);else pendingDraftSaves.delete(current);
   updateBadges();
  }
 });
 return savePromise;
}
async function newProject(kind='sets',sample=false,template=null){if(kind==='single')kind='smart';await loadWorkspace(kind);await leaveWorkspace();briefTab='product';aplusResultTab='results';aplusDirectionsExpanded=false;planDrawerOpen=false;customMaterialOpen=false;if(pickerItems)closeTypePicker();await save();draft=await api('/api/projects','POST',{name:sample?'晨间随行杯 · 自然生活企划':'未命名商品企划',kind,assetIds:sample?['sample-product']:[],product:sample?'晨间随行杯':'',brief:sample?'示例插画展示绿色随行杯外观，面向通勤与居家场景。实际容量、材质、保温性能均待确认。':'',style:template?.style||'',count:template?.count||4,planningMode:['sets','aplus'].includes(kind)?'free':'smart',executionMode:['sets','aplus'].includes(kind)?'confirm':'auto',...(kind==='clothing'?{ratio:'3:4',sceneCount:6,executionMode:'confirm',textMode:'auto',modelAssetId:'',sceneRequirement:''}:kind==='sets'?{mainCount:1,detailCount:3,freeTypes:[]}:kind==='aplus'?{mainCount:0,detailCount:5,freeTypes:aplusDefaults()}:{}),mode:'demo'});dirty=false;await refresh();route=kind;historyReplace(`#${kind}/${draft.id}`);render();}
function historyReplace(hash){window.history.replaceState(null,'',hash);}
async function leaveWorkspace(){
 if(setsUploadBatch)throw Error('请先重试或移除待添加图片，再切换工作区。');
 clearSetsPreviews();if(preparingServerContent())throw Error('请先确认或取消改用服务器内容，当前输入已保留。');await save();if(draft&&!projectAnalysisRunning(draft.id)&&![...analysisRuns.values()].some(r=>r.projectId===draft.id&&!r.seen)&&['sets','clothing','aplus','replica','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting','single','video'].includes(route))await api('/api/projects/'+draft.id+'/leave','POST',{});draft=null;dirty=false;clearTimeout(saveTimer);}
function generatedProjects(){const ids=new Set([...state.jobs.map(j=>j.projectId),...(state.batches||[]).map(b=>b.projectId)]);return state.projects.filter(p=>ids.has(p.id));}
async function editorProject(row,loaded){
 if(!row?.summaryOnly)return row;
 const snapshot=pollSnapshots.get(state)?.snapshot;
 const result=loaded??await api('/api/projects/'+encodeURIComponent(row.id),'GET',undefined,{serverPreview:true});
 if(result?.id!==row.id||result.kind!==row.kind||result.summaryOnly)throw Error('无法加载完整企划，请重新打开。');
 const index=state.projects.indexOf(row);
 if(index!==-1){
  state.projects[index]=result;
  if(snapshot&&snapshot===pollSnapshots.get(state)?.snapshot&&row.updatedAt&&row.updatedAt===result.updatedAt&&
    (snapshot===returnSnapshots.sets||snapshot===returnSnapshots.aplus)){
   resolvedEditors.set(snapshot,{summary:row,detail:structuredClone(result)});
  }
 }
 return result;
}
function recentGeneratedProject(kind){
 const candidates=state.projects.filter(p=>p.kind===kind&&(!p.workspaceClosed||p.cards?.length||p.cardCount));
 const records=state.setsPage?.activity||[...state.jobs,...(state.batches||[])];
 const activity=p=>[...(p.planningStatus||p.cards?.length||p.cardCount?[{status:p.planningStatus==='running'?'running':'succeeded',createdAt:p.planningStartedAt||p.updatedAt||p.createdAt||''}]:[]),...records.filter(j=>j.projectId===p.id)];
 const reset=candidates.filter(p=>p.workspaceReset).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')))[0];
 if(reset&&!candidates.some(p=>activity(p).some(j=>String(j.createdAt||'')>String(reset.createdAt||''))))return reset;
 return candidates.filter(p=>activity(p).length&&(!reset||activity(p).some(j=>String(j.createdAt||'')>=String(reset.createdAt||'')))).sort((a,b)=>{
  const active=p=>activity(p).some(j=>['queued','running'].includes(j.status));
  const latest=p=>activity(p).reduce((time,j)=>String(j.createdAt||'')>time?String(j.createdAt||''):time,'');
  return Number(active(b))-Number(active(a))||latest(b).localeCompare(latest(a));
 })[0]||null;
}
async function refreshCompletedSetsProject(project){
 // The completion endpoint already returns the full editor or its fresh successor.
 if(!project.summaryOnly&&Array.isArray(project.cards)&&!project.cards.length)return project;
 try{
  const opened=await api('/api/projects/'+project.id+'/refresh-completed-sets','POST',{});
  if(opened?.kind!=='sets'||opened.summaryOnly||!Array.isArray(opened.cards)||
     (opened.id!==project.id&&opened.completedSetsSourceId!==project.id))throw Error('企划数据不完整');
  return project.summaryOnly&&opened.id===project.id?editorProject(project,opened):opened;
 }catch(error){
  console.error('刷新后准备新企划失败，尝试恢复原企划',error);
  return editorProject(project);
 }
}
async function navigate({displayOnly=false,refreshCompleted=false}={}){if(preparingServerContent()){historyReplace('#'+route+'/'+draft.id);toast('请先确认或取消改用服务器内容，当前输入已保留。');return;}const requestedHash=location.hash;if(location.hash.split('/')[0]==='#sets-lab'){if(route==='sets'&&draft?.kind==='sets')sessionStorage.setItem('setsLabReturnRoute','#sets/'+draft.id);return;}const [rawRoute,rawId]=location.hash.slice(1).split('/');const r=rawRoute==='single'?'smart':rawRoute,k=rawRoute==='single'?undefined:rawId;const next=r==='settings'?'home':names[r]?r:'home';if(busy){historyReplace(draft?'#'+route+'/'+draft.id:'#'+route);toast('当前操作进行中，请完成后再切换功能');return;}
 const loading=loadWorkspace(next);
 if(loading){
  try{await loading;}
  catch(error){
   if(location.hash!==requestedHash)return;
   if(state)historyReplace('#'+route+(draft?'/'+draft.id:''));
   throw error;
  }
  if(location.hash!==requestedHash)return;
 }
 briefTab='product';planDrawerOpen=false;customMaterialOpen=false;if(pickerItems)closeTypePicker();if(!displayOnly){if(draft&&(next!==route||k!==draft.id))await leaveWorkspace();else await save();}route=next;filter='all';await refresh({navigation:true});if(location.hash!==requestedHash||route!==next)return;if(['sets','clothing','aplus','replica','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting','single','video'].includes(route)){const found=k?state.projects.find(p=>p.id===k&&p.kind===route&&(!p.workspaceClosed||p.cards?.length||p.cardCount)):analysisReturnProject(route)||recentGeneratedProject(route)||(route==='replica'?state.projects.find(p=>p.kind==='replica'):null);if(!found){if(displayOnly){const existing=state.projects.find(p=>p.kind===route);if(existing){const detail=await editorProject(existing);if(location.hash!==requestedHash||route!==next)return;draft=structuredClone(detail);dirty=false;historyReplace('#'+route+'/'+draft.id);render();}else{draft=null;route='home';render();}return;}await newProject(route);return;}const opened=refreshCompleted&&found.kind==='sets'?await refreshCompletedSetsProject(found):await editorProject(found);
 if(location.hash!==requestedHash||route!==next)return;
 draft=structuredClone(opened);if(draft.id!==found.id)await refresh();for(const r of analysisRuns.values())if(r.projectId===draft.id&&r.status!=='running')r.seen=true;dirty=false;planningPending=draft.planningStatus==='running'||planningProjects.has(draft.id);planDrawerOpen=false;if(draft.kind==='aplus')aplusResultTab='results';historyReplace('#'+route+'/'+draft.id);}else draft=null;render();}

async function withBusy(fn){
  if(busy)return;
  busy=true;
  try{
    updateBadges();
    await fn();
  }finally{
    busy=false;
    updateBadges();
  }
}
function projectHasAsset(a){return draft.assetIds.some(k=>k===a.id||(a.contentHash&&asset(k)?.contentHash===a.contentHash));}
async function saveSetsReferences(project,ids,purpose){
 const replyTicket=project?.kind==='sets'?draftLifecycle.capture(project):null;
 if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
 if(draft!==project||workspaceSuspended)throw Error('当前企划已切换，请重新添加。');
 await save();
 if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
 if(draft!==project||workspaceSuspended)throw Error('当前企划已切换，请重新添加。');
 const assetIds=[...new Set([...project.assetIds,...ids])];
 if(assetIds.length>6)throw Error('同一企划最多添加 6 张图片。');
 const assetPurposes={...project.assetPurposes};
 for(const id of ids)assetPurposes[id]=purpose;
 const saved=await api('/api/projects/'+project.id,'PUT',{...project,assetIds,assetPurposes});
 if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
 if(draft!==project)return;
 if(dirty){
  Object.assign(project,{assetIds:saved.assetIds,assetPurposes:saved.assetPurposes,updatedAt:saved.updatedAt});
  markDirty();
 }else Object.assign(project,saved);
 state.projects=state.projects.map(p=>p.id===saved.id?saved:p);
 render();
}
async function openSetsAssetLibrary(){
 const project=draft;
 const {openLabAssetLibrary}=await import('/sets-lab.js');
 if(workspaceSuspended||draft!==project||busy||document.querySelector('dialog.lab-asset-library[open]'))return;
 openLabAssetLibrary({assets:state.assets,projects:assetLibraryProjects,selectedIds:project.assetIds,onConfirm:async ids=>{
  if(workspaceSuspended||draft!==project||busy)throw Error('当前企划已变化，请关闭后重新选择。');
  const additions=[];
  const hashes=new Set();
  for(const id of ids){
   const item=asset(id);
   if(!item||item.deleted||projectHasAsset(item)||item.contentHash&&hashes.has(item.contentHash))continue;
   additions.push(id);
   if(item.contentHash)hashes.add(item.contentHash);
  }
  if(project.assetIds.length+additions.length>6)throw Error('每个企划最多使用 6 张图片。');
  if(additions.length)await withBusy(()=>saveSetsReferences(project,additions,'product'));
  if(additions.length<ids.length)toast('已跳过重复或不可用的图片');
 }});
}
function detachProductReference(p,id){
 if(setsPreviewProjectId===p.id&&setsPreviewUrls.has(id)){URL.revokeObjectURL(setsPreviewUrls.get(id));setsPreviewUrls.delete(id);}
 p.assetIds=p.assetIds.filter(k=>k!==id);
 if(p.assetPurposes)delete p.assetPurposes[id];
 for(const s of p.skus||[])s.assetIds=(s.assetIds||[]).filter(k=>k!==id);
 for(const c of p.cards||[]){
  if(!(c.referenceAssetIds||[]).includes(id))continue;
  c.referenceAssetIds=c.referenceAssetIds.filter(k=>k!==id);
  c.referenceImageNumbers=c.referenceAssetIds.map(k=>p.assetIds.indexOf(k)+1);
  c.referenceNeedsReview=true;
  if(p.multiSku){c.skuBindingChanged=true;c.skuNeedsRewrite=true;}
 }
}
function validUpload(file) {
  if (file.size>10*1024*1024) {toast(`${file.name} 超过 10MB`);return false;}
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
    toast('请选择 JPG、PNG 或 WebP 图片');
    return false;
  }
  return true;
}

async function findUpload(file) {
  const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  return state.assets.find(a=>a.source==='upload'&&a.contentHash===hash);
}

async function storeUpload(file) {
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
  const uploaded=await api('/api/assets','POST',{name:file.name,data});
  if (!state.assets.some(a=>a.id===uploaded.id)) state.assets.unshift(uploaded);
  return uploaded;
}

async function getUpload(file) {
  return await findUpload(file)||await storeUpload(file);
}

async function upload(files,toDraft=true,purpose='product',withinBusy=false) {
  if (toDraft&&draft?.kind==='sets') return startSetsUpload(files,purpose,withinBusy);
  let added=0,duplicates=0;
  for (const file of files) {
    if (!validUpload(file)) continue;
    let image=await findUpload(file);
    if (image&&(!toDraft||projectHasAsset(image))) {duplicates++;continue;}
    if (toDraft&&draft.assetIds.length>=6) {toast('每个企划最多使用 6 张商品图片');break;}
    image||=await storeUpload(file);
    if (toDraft) {
      if (projectHasAsset(image)) {duplicates++;continue;}
      draft.assetIds.push(image.id);
      markDirty();
    }
    added++;
  }
  if (toDraft) await save();
  render();
  if (duplicates) toast(`${added?'已添加 '+added+' 张，':''}已跳过 ${duplicates} 张重复图片，同一图片只能添加一张`);
  else if (added) toast('图片已保存到本机素材库');
}


function generationTimingView(j){
 const t=j.timing||{},duration=(a,b)=>{const ms=Date.parse(t[b])-Date.parse(t[a]);return Number.isFinite(ms)?(Math.max(0,ms)/1000).toFixed(2)+' 秒':'待完成';};
 const rows=[['排队等待','queuedAt','startedAt'],['准备参考图','startedAt','referencesReadyAt'],['请求发出至收到响应头','requestStartedAt','headersReceivedAt'],['接收完整图片数据','headersReceivedAt','bodyReceivedAt'],['解析接口数据','bodyReceivedAt','responseParsedAt'],['解码图片','responseParsedAt','imageDecodedAt'],['保存图片到本地','saveStartedAt','savedAt'],['处理总耗时（不含排队）','startedAt',t.failedAt?'failedAt':'finishedAt'],['总耗时（含排队）','queuedAt',t.failedAt?'failedAt':'finishedAt']];
 return `<section><h2>生成耗时</h2><p>${esc(j.title)}</p><p class="muted">${j.status==='failed'?'本次生成失败，已完成阶段的计时仍保留。':j.status==='running'?'任务仍在进行，关闭后重新打开可查看最新记录。':'本次任务的分段记录。'}</p><table style="width:100%;text-align:left;border-spacing:0 12px"><tbody>${rows.map(([label,a,b])=>`<tr><th style="font-weight:400">${label}</th><td style="text-align:right">${duration(a,b)}</td></tr>`).join('')}</tbody></table><p class="muted">“请求发出至收到响应头”包含参考图上传、网络往返和服务端等待，不能单独视为模型生成时间。接收阶段也可能包含中转站持续输出数据的等待。本记录截至本地处理结束，不包含浏览器加载与显示图片的时间。</p></section>`;
}
function modal(html){const d=$('#dialog');d.innerHTML=`<button class="dialog-close" aria-label="关闭弹窗" data-action="close-dialog">×</button>${html}`;d.showModal();}
function deleteTaskButton(kind,id){return `<button class="text-button task-delete-menu" data-action="request-task-delete" data-kind="${kind}" data-id="${esc(id)}">删除任务</button>`;}
let deletingTask=false;
function openTaskDelete(kind,id){
 if(!['batches','jobs'].includes(kind)||!state[kind]?.some(v=>v.id===id))return;
 document.querySelectorAll('.batch-more[open]').forEach(el=>el.open=false);
 let skip=false;try{skip=localStorage.getItem('shelfie-task-delete-skip-day')===resetLocalDay();}catch{}
 if(skip){void performTaskDelete(kind,id);return;}
 modal(`<section class="reset-confirm task-delete-confirm" data-kind="${kind}" data-id="${esc(id)}" aria-labelledby="task-delete-title"><h2 id="task-delete-title">删除任务</h2><div class="reset-confirm-message"><span aria-hidden="true">!</span><div><p>删除任务会删除原任务及生成结果，并使其从所有项目中消失。确定继续吗？</p><label><input id="task-delete-skip-today" type="checkbox">今天不再提示</label></div></div><p class="error-text" role="alert"></p><div class="reset-confirm-actions"><button class="outline" data-action="close-dialog">取消</button><button class="primary" data-action="confirm-task-delete">删除任务</button></div></section>`);
 document.querySelector('.task-delete-confirm [data-action="close-dialog"]')?.focus();
}
async function performTaskDelete(kind,id,panel=null){
 if(deletingTask)return;deletingTask=true;
 const skip=!!panel?.querySelector('#task-delete-skip-today')?.checked;
 panel?.querySelectorAll('button,input').forEach(el=>el.disabled=true);
 try{
  await api('/api/'+kind+'/'+encodeURIComponent(id),'DELETE');
  if(skip){try{localStorage.setItem('shelfie-task-delete-skip-day',resetLocalDay());}catch{}}
  if(panel?.isConnected)$('#dialog').close();
  await refresh();render();toast('任务及生成结果已删除');
 }catch(error){const alert=panel?.isConnected&&panel.querySelector('[role="alert"]');if(alert)alert.textContent=error.message;else toast(error.message);}
 finally{deletingTask=false;panel?.querySelectorAll('button,input').forEach(el=>el.disabled=false);}
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action="request-task-delete"],[data-action="confirm-task-delete"]');if(!button)return;
 if(button.dataset.action==='request-task-delete')openTaskDelete(button.dataset.kind,button.dataset.id);
 else{const panel=button.closest('.task-delete-confirm');if(panel)void performTaskDelete(panel.dataset.kind,panel.dataset.id,panel);}
});
function imageWorkspacePanel(j,a){
 const editable=j?.status==='succeeded'&&j.mode==='live'&&a.source==='ai';
 return `<aside class="image-workspace-tools"><h3>图片编辑</h3>${editable?`<div class="image-workspace-tool-tabs">${btn('workspace-edit-prompt','描述改图','outline',`data-id="${j.id}" aria-pressed="true"`)}${btn('workspace-edit-text','编辑文字','outline',`data-id="${j.id}" aria-pressed="false"`)}</div><form id="workspace-image-edit" data-job-id="${j.id}"><input type="hidden" name="mode" value="image"><div class="workspace-prompt-fields">${field('描述修改要求',`<textarea name="instructions" rows="7" maxlength="1000" required placeholder="例如：背景改为浅米色，降低玻璃纹理的黑色边线，保留商品形状与文字。"></textarea>`)}</div><div class="workspace-text-fields" hidden>${field('图片中的原文字',`<textarea name="original" rows="3" maxlength="2000"></textarea>`)}${field('替换为',`<textarea name="replacement" rows="3" maxlength="2000" placeholder="留空表示删除原文字"></textarea>`)}</div><small>使用当前图片生成修改版，原图保留。将调用图片模型，按接口计费。</small><p class="error-text" role="alert"></p><p class="workspace-edit-status" role="status" aria-live="polite"></p><button type="submit" class="primary full">生成修改版</button></form>`:'<p class="muted">这张图片可预览和下载。完成的 AI 生成图片支持编辑。</p>'}<a class="outline full" href="${a.url}?download" download>下载当前图片 ↓</a></aside>`;
}
function openImageWorkspace(assetId){
 const a=asset(assetId);if(!a)throw Error('图片已不存在');
 const j=state.jobs.find(j=>j.resultId===a.id&&j.status==='succeeded');
 const referenceIds=j?.task?.referenceAssetIds||j?.assetIds||[];const refs=referenceIds.map(asset).filter(Boolean);
 const siblings=j?state.jobs.filter(x=>x.batchId===j.batchId&&x.status==='succeeded'&&asset(x.resultId)):[];
 modal(`<section class="image-workspace"><header><div><span class="tag">${j?esc(names[state.projects.find(p=>p.id===j.projectId)?.kind]||'生成作品'):'素材预览'}</span><h2>${esc(a.name)}</h2></div>${j?visualReviewButton(j):''}</header><div class="image-workspace-body">${refs.length?`<div class="image-workspace-reference"><h3>参考图</h3><div>${refs.map(r=>`<img src="${r.url}" alt="${esc(r.name)}">`).join('')}</div></div>`:''}<div class="image-workspace-main"><h3>${a.source==='ai'?'AI 生成':'图片预览'}</h3><img src="${a.url}" alt="${esc(a.name)}"></div>${siblings.length>1?`<nav class="image-workspace-thumbs" aria-label="本批图片">${siblings.map(x=>`<button data-action="workspace-image" data-id="${x.resultId}" class="${x.resultId===a.id?'active':''}" aria-label="查看${esc(x.title)}"><img src="${asset(x.resultId).url}" alt="${esc(x.title)}"></button>`).join('')}</nav>`:''}${imageWorkspacePanel(j,a)}</div></section>`);
 void loadImageEditPrice(document.querySelector('#workspace-image-edit'));
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action^="workspace-"]');if(!b)return;
 if(b.dataset.action==='workspace-image'){openImageWorkspace(b.dataset.id);return;}
 const form=document.querySelector('#workspace-image-edit');if(!form||form.querySelector('[type="submit"]').disabled)return;
 if(['workspace-edit-prompt','workspace-edit-text'].includes(b.dataset.action)){const text=b.dataset.action==='workspace-edit-text';for(const tab of b.closest('.image-workspace-tool-tabs').querySelectorAll('button'))tab.setAttribute('aria-pressed',String(tab===b));form.elements.mode.value=text?'text':'image';form.querySelector('.workspace-text-fields').hidden=!text;form.querySelector('.workspace-prompt-fields').hidden=text;form.elements.instructions.required=!text;form.elements.original.required=text;form.querySelector('[role="alert"]').textContent='';}
});
document.addEventListener('submit',async e=>{
 if(e.target.id!=='workspace-image-edit')return;e.preventDefault();const form=e.target,b=form.querySelector('[type="submit"]');if(b.disabled)return;
 const data=Object.fromEntries(new FormData(form));if(data.mode==='text'){delete data.mode;data.instructions='';}else{delete data.original;delete data.replacement;}
 b.disabled=true;b.textContent='正在提交修改…';form.querySelector('[role="alert"]').textContent='';
 try{await api('/api/jobs/'+form.dataset.jobId+'/edit-text','POST',data);await refresh();form.querySelector('[role="status"]').textContent='修改任务已加入队列。完成后会作为新图片出现在生成记录中，原图保留。';b.textContent='已提交修改';toast('图片修改已加入队列');}
 catch(error){form.querySelector('[role="alert"]').textContent=error.message;b.textContent='生成修改版';b.disabled=false;await loadImageEditPrice(form);}
});

// Read decoded file pixels rather than the requested generation size.
document.addEventListener('load',event=>{
 const img=event.target;if(!(img instanceof HTMLImageElement)||!img.naturalWidth||!img.naturalHeight)return;
 const tile=img.closest('.batch-image-tile,.result-card'),workspace=img.closest('.image-workspace-main');
 if(tile&&!workspace&&route==='sets')return;
 const host=workspace||tile?.querySelector('.batch-image-actions,.result-info');if(!host)return;
 let label=host.querySelector('.actual-image-pixels');if(!label){label=document.createElement('small');label.className='actual-image-pixels muted';host.append(label);}
 label.textContent='实际像素 '+img.naturalWidth+'×'+img.naturalHeight;
},true);
async function loadImageEditPrice(form){
 if(!form)return;const version=String((Number(form.dataset.quoteVersion)||0)+1);form.dataset.quoteVersion=version;
 form.querySelectorAll('input[name^="quoted"]').forEach(input=>input.remove());
 let line=form.querySelector('.image-edit-price');if(!line){line=document.createElement('p');line.className='image-edit-price';line.setAttribute('aria-live','polite');form.querySelector('small').after(line);}line.textContent='正在预估积分…';
 try{const q=await api('/api/jobs/'+form.dataset.jobId+'/edit-text/estimate');if(!form.isConnected||form.dataset.quoteVersion!==version)return;if(!Number.isFinite(q.cost)||q.cost<0)throw Error('Invalid quote');
 for(const [name,value]of Object.entries({quotedCost:q.cost,quotedModel:q.model,quotedResolution:q.resolution})){let input=form.querySelector('input[name="'+name+'"]');if(!input){input=document.createElement('input');input.type='hidden';input.name=name;form.append(input);}input.value=value;}
 line.textContent='预计消耗 '+Number(q.cost).toLocaleString('zh-CN')+' 积分';
 }catch{if(form.isConnected&&form.dataset.quoteVersion===version)line.textContent='暂无法预估积分，生成后按实际扣除';}
}
function openImageTextEditor(jobId){const j=state.jobs.find(j=>j.id===jobId),a=asset(j?.resultId);if(!a||j.status!=='succeeded'||j.mode!=='live')throw new Error('请选择已完成的 AI 图片');modal(`<form id="image-text-edit-form" class="image-text-editor" data-job-id="${esc(j.id)}"><h2>编辑图片文字</h2><p class="muted">填写图片中的原文字和替换内容，AI 将修改文字并尽量保留原图布局。</p><img class="text-edit-preview" src="${a.url}" alt="待修改图片：${esc(j.title)}"><div class="two-cols">${field('图片中的原文字',`<textarea name="original" rows="3" maxlength="2000" required placeholder="准确填写需要替换的文字" aria-label="图片中的原文字"></textarea>`)}${field('修改后的文字',`<textarea name="replacement" rows="3" maxlength="2000" placeholder="填写新文字，留空则删除原文字" aria-label="修改后的文字"></textarea>`)}</div>${field('补充要求（选填）',`<textarea name="instructions" rows="2" maxlength="1000" placeholder="例如：文字改为深蓝色，位置和字号保持不变" aria-label="文字修改补充要求"></textarea>`)}<small>将调用图片模型生成新版本，按接口计费。原图会保留。</small><p class="error-text" role="alert"></p><div class="row text-edit-actions"><button type="button" class="outline" data-action="close-dialog">取消</button><button type="submit" class="primary">生成修改版</button></div></form>`);document.querySelector('#image-text-edit-form [name="original"]').focus();void loadImageEditPrice(document.querySelector('#image-text-edit-form'));}
document.addEventListener('submit',async e=>{if(e.target.id!=='image-text-edit-form')return;e.preventDefault();const form=e.target,button=form.querySelector('[type="submit"]');if(button.disabled)return;button.disabled=true;form.querySelector('[role="alert"]').textContent='';try{const values=Object.fromEntries(new FormData(form));await api('/api/jobs/'+form.dataset.jobId+'/edit-text','POST',values);$('#dialog').close();await refresh();render();toast('文字修改已加入队列，完成后会显示为新图片，原图保留');}catch(error){form.querySelector('[role="alert"]').textContent=error.message;await loadImageEditPrice(form);}finally{button.disabled=false;}});
let explorationSubmission=null;
async function startPlanning(explore=false){
 requireResolvedConflict();
 let replyTicket=currentDraftTicket();
 if(planningProjects.has(draft.id)||draft.planningStatus==='running')throw Error('该企划正在策划，请等待完成。');
 if(explore&&(draft.kind!=='sets'||!state.settings.textReady))throw Error('探索新方向需要先配置文本模型。');
 if(explore&&isSampleProject(draft))throw Error('示例素材仅用于本地演示，请上传实际商品图片后探索新方向。');
 if(draft.kind==='sets')draft.executionMode='confirm';
 else draft.executionMode||='auto';
 prepareModelAction('plan');
 if(draft.kind==='aplus'){draft.executionMode=draft.executionMode==='auto'?'auto':'confirm';if(!draft.brief.trim())throw Error('请填写商品核心卖点描述');aplusResultTab='results';}
 if(draft.kind!=='video'){
  if(draft.planningMode==='free'){draft.freeTypes??=existingFreeTypes(draft);syncFreeTypes();if(!draft.freeTypes.length)throw Error('请先添加至少一种出图类型');}else applyPlanningCounts();
  if(draft.kind==='single'){draft.mainCount=1;draft.detailCount=0;}
  draft.count=draft.mainCount+draft.detailCount;markDirty(false);
 }
 await save();
 if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
 if(unconfirmedPlanningInput(draft))throw Error('资料仍有未确认保存的修改，请保存完成后再策划。');
 if(explore){
  const sourceId=draft.id,sourceVersion=draft.updatedAt;
  if(explorationSubmission?.sourceId!==sourceId||explorationSubmission?.updatedAt!==sourceVersion)explorationSubmission={sourceId,updatedAt:sourceVersion,requestId:crypto.randomUUID()};
  const next=await api(`/api/projects/${sourceId}/explore`,'POST',explorationSubmission);
  if(draft?.id!==sourceId||dirty||draft.updatedAt!==sourceVersion)throw Error('创建期间商品资料发生了修改，已保留你的修改，请再次探索。');
  explorationSubmission=null;
  draft=next;dirty=false;route='sets';skuDrawerProjectId=null;historyReplace('#sets/'+draft.id);
  replyTicket=currentDraftTicket();
 }
 if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();
 return requestPlanning(draft);
}
function planningReviewPanel(project){
 const review=planningReviews.get(project),request=planningRequests.get(project);
 const error=request?.error,refreshError=request?.refreshError;
 const notices=(error?'<p class="error-text" role="alert">'+esc(error)+'</p>':'')+
  (refreshError?'<p role="status">状态刷新失败：'+esc(refreshError)+(request?.result||review?'。当前输入和已收到的策划结果已保留。':'。当前输入已保留。')+'</p>':'');
 if(!review)return notices;
 const result=review.result;
 const textBlock=(title,value)=>value?'<h4>'+esc(title)+'</h4><pre>'+esc(typeof value==='string'?value:JSON.stringify(value,null,2))+'</pre>':'';
 return notices+'<section class="planning-readonly" aria-label="策划成功结果（只读）"><h3>策划已成功 · 结果待核对</h3><p>基于提交时资料生成。当前输入和原有方案已保留，以下内容仅供查看。</p>'+textBlock('整套视觉指导',result.globalVisualDirection)+textBlock('策划依据',result.creativeStrategy?.selectionReason)+
  (result.cards||[]).map((card,index)=>'<article><h4>'+esc((index+1)+'. '+(card.title||card.name||'策划任务'))+'</h4>'+textBlock('任务目的 / 构图',card.description||card.role)+textBlock('标题',card.lockedCopy?.headline)+textBlock('副标题',card.lockedCopy?.subheadline)+textBlock('参数文案',card.lockedCopy?.paramText)+textBlock('提示词',card.prompt)+textBlock('出图参数',[card.imgRatio&&'比例：'+card.imgRatio,card.size&&'尺寸：'+card.size,'张数：'+(card.imgNum||1)].filter(Boolean).join(' · '))+textBlock('参考图',(card.referenceAssetIds||[]).map((id,i)=>state.assets?.find(a=>a.id===id)?.name||'参考图 '+(i+1)).join('、'))+'</article>').join('')+'</section>';
}
function acceptPlanningResult(request,result){
 if(!planningRequestCurrent(request))return false;
 request.result=result;request.phase='succeeded';
 if(planningMayReplace(request.project,request)){
  draft=result;dirty=false;
  // Keep the completed request associated with its adopted object for polling.
  planningEdits.set(result,request.editVersion);request.project=result;request.ticket=currentDraftTicket();planningRequests.set(result,request);
 }else{
  planningReviews.set(request.project,{result:structuredClone(result),requestId:request.id});
  request.project.planningStatus='ready';request.project.planningError='';
 }
 return true;
}
function finishPlanningRequest(request){
 if(planningRequests.get(request.originalProject)===request)planningProjects.delete(request.originalProject.id);
 if(activePlanningRequest===request){activePlanningRequest=null;planningPending=false;}
}
async function requestPlanning(project){
 requireResolvedConflict(project);
 if(draft!==project)throw ignoredDraftReply();
 if(unconfirmedPlanningInput(project))throw Error('资料仍有未确认保存的修改，请保存完成后再策划。');
 const request={id:Symbol('planning'),originalProject:project,project,ticket:currentDraftTicket(),editVersion:planningEditVersion(project),phase:'running',submission:capturePlanningSubmission(project)};
 planningRequests.set(project,request);activePlanningRequest=request;
 planningProjects.add(project.id);project.planningStatus='running';project.planningStartedAt=new Date().toISOString();planDrawerOpen=true;planningPending=true;render();
 let result,originalError;
 try{
  result=await api('/api/projects/'+project.id+'/plan','POST',{},project.kind==='sets'?{onPlanningText:chunk=>showPlanningText(request,chunk)}:{});
  if(!acceptPlanningResult(request,result))return;
 }catch(error){
  if(isIgnoredDraftReply(error)||!planningRequestCurrent(request))return;
  originalError=error;
  if(error.status===409&&error.message==='策划期间企划已修改，请重新生成方案。')error.message='策划期间资料已变化，请核对后重新策划';
  request.phase='failed';request.error=error.message;
  project.planningStatus='failed';project.planningError=error.message;
 }finally{
  if(request.phase==='running')request.phase='ignored';
  finishPlanningRequest(request);
  if(planningRequestCurrent(request))render();
 }
 // A state refresh cannot change whether the planning request succeeded.
 if(!planningRequestCurrent(request))return;
 try{await refresh();}catch(error){if(planningRequestCurrent(request)){request.refreshError=error.message;render();}}
 if(!planningRequestCurrent(request))return;
 if(originalError)throw originalError;
 const message=planningReviews.has(project)?'策划已成功，当前输入已保留，请查看只读方案':result.autoSubmission?.status==='blocked'?'策划已保存，自动执行未提交：'+result.autoSubmission.error:result.autoSubmission?.status==='queued'?'策划已保存，任务已自动加入队列':project.kind==='clothing'?(result.planSource==='ai'?'场景策划完成':'本地场景草案已保存，可逐项编辑'):'方案已保存，请核对统一视觉指导及逐张参数';
 toast(message+(request.refreshError?'；状态刷新失败，已收到的方案已保留':''));
 return result;
}
function reconcilePlanningPoll(project,ticket,editAtStart,unsavedAtStart,latest){
 if(draft!==project||!acceptsDraftReply(ticket)||!latest||latest.summaryOnly||latest.planningStatus==='running')return false;
 const request=planningRequests.get(project);
 // The POST owns completion while it is in flight, even if GET sees it first.
 if(request?.phase==='running')return false;
 if(unsavedAtStart||planningEditVersion(project)!==editAtStart||!planningMayReplace(project,request)){
  if(latest.planningStatus==='ready'&&!planningReviews.has(project))planningReviews.set(project,{result:structuredClone(latest)});
  project.planningStatus=latest.planningStatus;project.planningError=latest.planningError||'';
 }else{draft=structuredClone(latest);dirty=false;}
 if(!activePlanningRequest)planningPending=false;
 render();return true;
}

async function generate(cardIds){
 requireResolvedConflict();
 const generatingDraft=draft,replyTicket=currentDraftTicket();
 if(draft?.cards?.some(c=>c.selected&&(!cardIds||cardIds.includes(c.id))&&c.referenceNeedsReview))throw Error('商品参考图已移除，请重新策划或更新该图方案后再生成。');
 if(draft?.kind==='sets'&&!draft.multiSku&&draft.cards.some(c=>c.selected&&(!cardIds||cardIds.includes(c.id))&&pausedSkuConflict(c,draft)))throw Error('款式或参考图已更改，请重新策划或开启多 SKU 更新该图方案。');
 if(draft?.kind==='sets'&&draft.multiSku&&draft.cards.some(c=>c.selected&&(!cardIds||cardIds.includes(c.id))&&(c.skuNeedsRewrite||/【当前展示 SKU】/.test(c.prompt||''))))throw new Error('展示 SKU 已更改，请先点击“更新该图方案”，确认新构图后再生成。');
 if(generationFeedback(cardIds?.length===1?cardIds[0]:null)?.disabled){toast('生成任务正在处理中，请等待完成');return;}
 generationSubmitting=draft.id;updateGenerationFeedback();
 try{prepareModelAction('generate');await save();if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();const submission=cardIds?{cardIds}:{};if(draft.kind==='sets')submission.updatedAt=draft.updatedAt;await api(`/api/projects/${draft.id}/generate`,'POST',submission);if(!acceptsDraftReply(replyTicket))throw ignoredDraftReply();if(draft.kind==='sets')setsPage=1;await refresh();if(draft===generatingDraft&&acceptsDraftReply(replyTicket)&&draft.kind==='sets'&&!dirty&&!hasSaveConflict(generatingDraft)){const saved=state.projects.find(p=>p.id===draft.id);if(saved&&!saved.summaryOnly)draft=structuredClone(saved);}if(draft.kind==='aplus')aplusResultTab='results';render();toast('任务已加入本机队列，可以继续编辑或离开此页');}
 finally{generationSubmitting=null;updateGenerationFeedback();}
}
document.addEventListener('input',e=>{const el=e.target;if(!draft)return;if(el.dataset.skuField){const sku=draft.skus.find(s=>s.id===el.dataset.sku);if(sku){sku[el.dataset.skuField]=el.value;markDirty();}}});
document.addEventListener('change',e=>{
  const {purchaseAudience}=e.target.dataset;
  if(draft?.kind!=='sets'||!purchaseAudience)return;
  const choice=draft.purchaseAudience||{};
  const primaryId=purchaseAudience==='primary'?e.target.value:choice.primaryId;
  const secondaryId=purchaseAudience==='secondary'?e.target.value:choice.secondaryId;
  draft.purchaseAudience=primaryId?{primaryId,secondaryId:secondaryId&&secondaryId!==primaryId?secondaryId:null}:null;
  markDirty();
  render();
  document.querySelector(`[data-purchase-audience="${purchaseAudience}"]`)?.focus();
});
document.addEventListener('change',e=>{const el=e.target;if(!draft)return;if(el.hasAttribute('data-multi-sku')){
 if(!!draft.multiSku===el.checked)return;
 draft.multiSku=el.checked;skuDrawerProjectId=el.checked?draft.id:null;if(el.checked)planDrawerOpen=false;draft.skus||=[];if(el.checked&&!draft.skus.length)draft.skus.push({id:crypto.randomUUID(),name:'规格 1',assetIds:draft.assetIds.filter(id=>draft.assetPurposes?.[id]!=='spec'),specs:'',material:'',temperatureRange:''});
 for(const c of draft.cards)switchTaskSkus(c,draft,el.checked);
 markDirty();render();return;
}if(el.dataset.skuImage){const sku=draft.skus.find(s=>s.id===el.dataset.skuImage);sku.assetIds=el.checked?[...new Set([...sku.assetIds,el.dataset.id])]:sku.assetIds.filter(id=>id!==el.dataset.id);for(const c of draft.cards){c.referenceAssetIds=[...new Set(draft.skus.filter(s=>c.skuIds?.includes(s.id)).flatMap(s=>s.assetIds))];if(c.skuIds?.includes(sku.id))syncTaskSkuText(c,draft,true);}markDirty();render();}if(el.dataset.taskSku){const c=draft.cards.find(c=>c.id===el.dataset.taskSku);if(!Array.isArray(c.planSkuIds)&&!c.skuNeedsRewrite)c.planSkuIds=[...(c.skuIds||[])];c.skuIds=el.checked?[...new Set([...(c.skuIds||[]),el.dataset.id])]:(c.skuIds||[]).filter(id=>id!==el.dataset.id);c.referenceAssetIds=skuReferences(draft,c.skuIds);syncTaskSkuText(c,draft);markDirty();render();}if(el.dataset.key==='selected'&&draft.multiSku)render();});
document.addEventListener('input',e=>{const el=e.target;if(draft?.kind==='sets'&&el.dataset.setsCopy){const c=draft.cards.find(card=>card.id===el.dataset.id);if(c){c.lockedCopy={headline:'',subheadline:'',paramText:'',...c.lockedCopy,[el.dataset.setsCopy]:el.value};c.copyLocked=false;markDirty();}return;}if(draft?.kind==='sets'&&el.hasAttribute('data-sets-specs')){draft.confirmedSpecs=el.value.split('\n').filter(s=>s.trim()).map(line=>{const [skuId,label,value]=line.split('|').map(s=>s.trim());return {skuId:skuId||null,label:label||'',value:value||''};});markDirty();return;}if(el.dataset.directionCount&&draft){draft.directionCounts||=Object.fromEntries(state.config.directions.map(d=>[d.id,['poster','benefit','scene','hand','angles'].includes(d.id)?1:0]));draft.directionCounts[el.dataset.directionCount]=Math.max(0,Math.min(10,Number(el.value)||0));markDirty();}if(el.dataset.purpose&&draft){if(draft.kind==='sets'&&el.value==='product'&&draft.assetPurposes?.[el.dataset.purpose]==='spec'){const project=draft;el.value='spec';if(!busy)withBusy(()=>saveSetsReferences(project,[el.dataset.purpose],'product')).catch(error=>toast(error.message));return;}draft.assetPurposes||={};draft.assetPurposes[el.dataset.purpose]=el.value;if(el.value==='spec')draft.cards.forEach(c=>{c.referenceAssetIds=(c.referenceAssetIds||draft.assetIds).filter(k=>k!==el.dataset.purpose);});markDirty();render();}if(el.dataset.taskRef&&draft){const c=draft.cards.find(c=>c.id===el.dataset.taskRef);c.referenceAssetIds||=draft.assetIds.filter(k=>draft.assetPurposes?.[k]!=='spec');c.referenceAssetIds=el.checked?[...new Set([...c.referenceAssetIds,el.dataset.id])]:c.referenceAssetIds.filter(k=>k!==el.dataset.id);markDirty();}if(el.dataset.field&&draft){const k=el.dataset.field;if(k==='temperatureRange'&&el.tagName==='SELECT'){if(el.value==='__custom__'){customTemperatureProject=draft.id;render();document.querySelector('[aria-label="自定义温度范围"]')?.focus();return;}customTemperatureProject=null;draft.temperatureRange=el.value;markDirty();render();return;}if(k==='material'&&el.value==='__custom__'){customMaterialOpen=true;render();document.querySelector('[aria-label="自定义材质"]')?.focus();return;}if(k==='material'&&el.tagName==='SELECT')customMaterialOpen=false;if(k==='style'){if(draft.kind==='sets')updateManualStyle(draft,el.value);else draft.selectedStyleDirectionId=el.value.trim()?'custom':null;}draft[k]=el.type==='checkbox'?el.checked:['mainCount','detailCount'].includes(k)?Math.max(0,Math.min(25,Number(el.value)||0)):['count'].includes(k)?Math.min(16,Math.max(1,Number(el.value)||1)):el.value;if(['mainCount','detailCount'].includes(k)){applyPlanningCounts();el.value=draft[k];}if(k==='market'){draft.platform=state.config.markets[draft.market][0];markDirty();render();}else{markDirty();if(k==='planningMode'&&draft.planningMode!=='free'&&draft.executionMode==='quick')draft.executionMode='confirm';if(['mode','ratio','textMode','planningMode','executionMode','categoryTemplate'].includes(k)||(k==='material'&&el.tagName==='SELECT'))render();}}if(el.dataset.card&&draft){const c=draft.cards.find(x=>x.id===el.dataset.card);if(c){c[el.dataset.key]=el.type==='checkbox'?el.checked:['imgNum'].includes(el.dataset.key)?Number(el.value):el.value;if(el.dataset.key==='title'){const title=el.closest('.collapsible-plan-card')?.querySelector('.plan-task-title');if(title)title.textContent=el.value;}if(el.dataset.key==='description')c.role=el.value;if(el.dataset.key==='imgRatio'){c.size=resizedTaskSize(c.size,el.value);}markDirty();if(el.dataset.key==='imgRatio')render();}}});
document.addEventListener('change',e=>{if(!['upload','library-upload','sets-spec-upload'].includes(e.target.id))return;const input=e.target,files=[...input.files];input.value='';if(!files.length)return;upload(files,input.id!=='library-upload',input.id==='sets-spec-upload'?'spec':'product').catch(error=>{render();toast(error.message);});});
document.addEventListener('dragover',e=>{if(e.target.closest('#dropzone')){e.preventDefault();e.target.closest('#dropzone').classList.add('dragging');}});
document.addEventListener('dragleave',e=>e.target.closest('#dropzone')?.classList.remove('dragging'));
document.addEventListener('drop',e=>{if(e.target.closest('#dropzone')){e.preventDefault();upload([...e.dataTransfer.files]).catch(e=>toast(e.message));}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;try{
  if(a==='review-copy-conflict'){if(busy)return;await withBusy(()=>openCopyReview(b.dataset.id));return;}
  if(a==='confirm-copy-conflict'){if(busy)return;await withBusy(()=>submitCopyReview());return;}
  if(a==='view-server-content'){await viewServerContent();return;}
  if(a==='toggle-server-content'){const view=savedContentView(draft);view.expanded=!view.expanded;renderServerContentPanel();return;}
  if(conflictBlockedActions.has(a))requireResolvedConflict();
  if(a==='prepare-server-content'){await prepareServerContent();return;}
  if(a==='cancel-server-content'){cancelServerContent();return;}
  if(a==='confirm-server-content'){confirmServerContent();return;}
  if(preparingServerContent()&&!['open-sets-visual','close-sets-visual','analysis-monitor','visual-monitor'].includes(a))return;
  if(a==='open-sets-visual'||a==='close-sets-visual'){if(draft?.kind!=='sets')return;setsVisualOpen=a==='open-sets-visual';if(setsVisualOpen)planDrawerOpen=false;render();return;}
  else if(a==='generate-sets-strategy'||a==='choose-sets-strategy'){
    await runSetsStrategy(a==='generate-sets-strategy'?'strategy':'select-strategy',b.dataset.id);
  }
  else if(a==='apply-visual-review'){
    const j=state.jobs.find(x=>x.id===b.dataset.id),r=j?.visualReview;
    if(!j||r?.status!=='succeeded'||r.resultId!==j.resultId||!r.suggestedEdit||!(r.verdict==='needs_revision'||r.issues.length>0))throw Error('检查报告已过期，请重新检查当前图片。');
    openImageWorkspace(j.resultId);const form=document.querySelector('#workspace-image-edit');
    form.elements.instructions.value=r.suggestedEdit;form.elements.instructions.focus();
    form.querySelector('[role="status"]').textContent='已带入检查建议，可修改后生成。原图与商品参考图会共同用于编辑。';
  }
  else if(a==='visual-review'){const j=state.jobs.find(x=>x.id===b.dataset.id);if(j.visualReview?.status==='succeeded'){showVisualReview(j);return;}if(j.visualReview?.status==='running')return;b.disabled=true;b.textContent='检查中…';try{await api('/api/jobs/'+j.id+'/visual-review','POST',{});await refresh();render();showVisualReview(state.jobs.find(x=>x.id===j.id));}finally{b.disabled=false;}}
  else if(a==='review-marketing'){if(busy)return;await withBusy(async()=>{await save();const targetId=draft.id;const result=await api('/api/projects/'+targetId+'/review-marketing','POST',{cardId:b.dataset.id,updatedAt:draft.updatedAt});if(draft?.id===targetId&&hasSaveConflict()){render();return;}if(draft?.id===targetId&&dirty){draft.updatedAt=result.updatedAt;await save();render();toast('优化期间你修改了方案，已保留修改，请重新检查');return;}await refresh();if(draft?.id===targetId&&!hasSaveConflict()){draft=result;dirty=false;render();}const check=result.marketingReview?.checks?.find(c=>c.cardId===b.dataset.id);toast(check?.status==='rewrite'?'营销方案已重写，请检查后单独生成':'营销方案检查通过，原构图保留');});}else if(a==='rewrite-sku-task'){if(busy)return;await withBusy(async()=>{if(!state.settings.textReady)throw new Error('请先配置文本模型接口');const targetId=draft.id;await save();b.disabled=true;b.textContent='正在重写方案…';try{const result=await api('/api/projects/'+targetId+'/rewrite-sku-task','POST',{cardId:b.dataset.id});if(draft?.id===targetId&&hasSaveConflict()){render();return;}if(draft?.id===targetId&&dirty){draft.updatedAt=result.updatedAt;await save();render();toast('更新期间你修改了方案，已保留修改，请再次更新');return;}await refresh();if(draft?.id===targetId&&!hasSaveConflict()){draft=result;dirty=false;render();}toast('该图方案已按当前 SKU 完整更新，请检查后生成');}finally{b.disabled=false;b.textContent='✧ 更新该图方案';}});}else if(a==='recommend-skus'){if(busy)return;await withBusy(async()=>{if(!state.settings.textReady)throw new Error('请先配置文本模型接口');await save();const targetId=draft.id;b.disabled=true;b.textContent='正在推荐…';try{const result=await api('/api/projects/'+targetId+'/recommend-skus','POST',{});await refresh();if(draft?.id===targetId&&!hasSaveConflict()){draft=result;dirty=false;render();}toast('已推荐 SKU 分配并同步画面描述，可继续手动调整');}finally{b.disabled=false;b.textContent='✧ 智能推荐 SKU';}});}else if(a==='open-sku-drawer'){if(!draft?.multiSku)return;skuDrawerProjectId=draft.id;planDrawerOpen=false;render();}
  else if(a==='close-sku-drawer'){skuDrawerProjectId=null;render();document.querySelector('[data-action="open-sku-drawer"]')?.focus();}
  else if(a==='sku-add'){if(!draft?.multiSku)return;draft.skus||=[];if(draft.skus.length>=6)throw new Error('最多添加 6 个 SKU');draft.skus.push({id:crypto.randomUUID(),name:'规格 '+(draft.skus.length+1),assetIds:[],specs:'',material:'',temperatureRange:''});markDirty();render();}
  else if(a==='sku-remove'){draft.skus=draft.skus.filter(s=>s.id!==b.dataset.id);for(const c of draft.cards){if(!c.skuIds?.includes(b.dataset.id))continue;c.skuIds=c.skuIds.filter(id=>id!==b.dataset.id);syncTaskSkuText(c,draft,true);c.referenceAssetIds=skuReferences(draft,c.skuIds);}markDirty();render();}
  else if(a==='brief-tab'){setBriefTab(b.dataset.tab);document.querySelector('[role="tab"][data-tab="'+b.dataset.tab+'"]')?.focus();}
  else if(a==='open-plan-drawer'){setsVisualOpen=false;skuDrawerProjectId=null;planDrawerOpen=true;render();document.querySelector('[data-action="close-plan-drawer"]')?.focus();}
  else if(a==='toggle-plan-details'){const id=b.dataset.id;if(expandedPlanCards.has(id))expandedPlanCards.delete(id);else expandedPlanCards.add(id);const panel=document.getElementById(b.getAttribute('aria-controls'));const expanded=expandedPlanCards.has(id);if(panel)panel.hidden=!expanded;b.setAttribute('aria-expanded',String(expanded));b.innerHTML=(expanded?'收起详情':'展开详情')+' <span aria-hidden="true">'+(expanded?'⌃':'⌄')+'</span>';}
  else if(a==='close-plan-drawer'){planDrawerOpen=false;render();document.querySelector('.plan-drawer-tab')?.focus();}
  else if(a==='open-type-picker'){planDrawerOpen=false;render();openTypePicker();}
  else if(a==='close-type-picker')closeTypePicker();
  else if(a==='toggle-type-group'){const group=b.dataset.group,expanded=pickerExpandedGroups.has(group);if(expanded)pickerExpandedGroups.delete(group);else pickerExpandedGroups.add(group);renderTypePicker();const toggle=document.querySelector('[data-action="toggle-type-group"][data-group="'+group+'"]');if(expanded)toggle?.closest('.type-catalog-group')?.scrollIntoView({block:'nearest'});toggle?.focus({preventScroll:true});}
  else if(a==='toggle-output-type'){const i=pickerItems.findIndex(t=>t.typeId===b.dataset.id);if(i>=0)pickerItems.splice(i,1);else{if(pickerItems.reduce((n,t)=>n+t.count,0)>=25)throw new Error('最多选择 25 张图片');const t=state.config.outputTypes.find(t=>t.id===b.dataset.id);pickerItems.push({...t,id:crypto.randomUUID(),typeId:t.id,count:1});}renderTypePicker();}
  else if(a==='add-custom-type'){const name=document.querySelector('#custom-type-name').value.trim(),goal=document.querySelector('#custom-type-goal').value.trim(),outputKind=document.querySelector('#custom-type-kind').value;if(!name)throw new Error('请填写自定义方向标题');if(pickerItems.reduce((n,t)=>n+t.count,0)>=25)throw new Error('最多选择 25 张图片');pickerItems.push({id:crypto.randomUUID(),typeId:'custom',name,goal,outputKind,count:1});document.querySelector('#custom-type-name').value='';document.querySelector('#custom-type-goal').value='';renderTypePicker();}
  else if(a==='remove-picker-custom'){pickerItems=pickerItems.filter(t=>t.id!==b.dataset.id);renderTypePicker();}
  else if(a==='complete-type-picker'){draft.freeTypes=structuredClone(pickerItems);syncFreeTypes();markDirty();render();closeTypePicker();}
  else if(a==='free-count'||a==='free-remove'){draft.freeTypes??=existingFreeTypes(draft);const t=draft.freeTypes.find(t=>t.id===b.dataset.id);if(!t)return;if(a==='free-remove')draft.freeTypes=draft.freeTypes.filter(item=>item.id!==t.id);else{const total=draft.freeTypes.reduce((n,t)=>n+t.count,0),delta=Number(b.dataset.delta);if(t.count+delta<1||t.count+delta>10||total+delta>25)return;t.count+=delta;}syncFreeTypes();markDirty();render();}
  else if(a==='planning-tab'){if(pickerItems)closeTypePicker();draft.planningMode=b.dataset.value;if(draft.planningMode==='free'){draft.freeTypes??=[];syncFreeTypes();}else{if(draft.executionMode==='quick')draft.executionMode='confirm';applyPlanningCounts();}markDirty();render();}
  else if(a==='planning-count'){applyPlanningCounts();const key=b.dataset.key;const next=draft[key]+Number(b.dataset.delta);if(next>=(key==='detailCount'&&draft.kind!=='single'?3:0)&&draft.mainCount+draft.detailCount+Number(b.dataset.delta)<=25){draft[key]=next;draft.count=draft.mainCount+draft.detailCount;markDirty();render();}}
  else if(a==='new-sets')await newProject();
  else if(a==='sample')await newProject('sets',true);
  else if(a==='new-current')await newProject(route);
  else if(a==='open-tool'){if(['sets','clothing','aplus','replica','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting','single','video'].includes(b.dataset.kind))await newProject(b.dataset.kind);else location.hash=b.dataset.kind;}
  else if(a==='save'){await save();toast('企划已保存到本机');}
  else if(a==='use-sample'){if(!draft.assetIds.includes('sample-product')&&draft.assetIds.length<6)draft.assetIds.push('sample-product');if(!draft.product)draft.product='晨间随行杯';if(!draft.brief)draft.brief='绿色随行杯原创插画；容量、材质和性能待确认。';markDirty();render();}
  else if(a==='sets-upload-retry'||a==='sets-upload-dismiss'){if(busy||!setsUploadBatch?.failed||setsUploadBatch.projectId!==draft?.id)return;if(a==='sets-upload-retry')await runSetsUpload(draft,setsUploadBatch);else{clearSetsUploadBatch();render();}}
  else if(a==='remove-ref'){detachProductReference(draft,b.dataset.id);markDirty();render();}
  else if(a==='clear-visual-preference'){draft.style='';if(draft.kind==='sets'){draft.styleManual='';draft.selectedStyleDirection=null;}draft.selectedStyleDirectionId=null;markDirty();render();}
  else if(a==='choose-style'){if(draft.kind==='sets')updateManualStyle(draft,b.dataset.style);else{draft.style=b.dataset.style;draft.selectedStyleDirectionId='custom';}markDirty();render();}
  else if(a==='choose-direction'){const d=draft.styleDirections.find(d=>(draft.kind==='sets'?directionId(d):d.id)===b.dataset.id);if(!d)throw new Error('该方向已更新，请刷新');if(draft.kind==='sets'){draft.selectedStyleDirectionId=directionId(d);draft.selectedStyleDirection={...normalizeDirection(d),needsReview:false};}else{draft.selectedStyleDirectionId=d.id;draft.style=`${d.title}。${d.reason?'方向说明：'+d.reason+'。':''}${d.visualHook?'视觉钩子：'+d.visualHook+'。':''}配色：${d.palette}。光线参考：${d.lighting}。可探索场景：${d.scene}。构图示例：${d.composition}。以上为整套创意参考，各图按目的独立延展场景与版式。保持商品自身外观与颜色一致。`;}markDirty();render();}
  else if(a==='custom-direction'){if(!draft.style.trim())throw new Error('请先填写风格描述');draft.selectedStyleDirectionId='custom';markDirty();render();}
  else if(a==='toggle-all'){const selected=draft.cards.every(c=>c.selected);draft.cards.forEach(c=>c.selected=!selected);markDirty();render();}
  else if(a==='plan'||a==='explore-direction'){await withBusy(()=>startPlanning(a==='explore-direction'));}
  else if(a==='analysis-monitor'||a==='visual-monitor'){monitorKind=a==='visual-monitor'?'visual':'analyze';modal('<h2>AI帮写 · 耗时监控</h2><div id="analysis-monitor-content">'+monitorContent()+'</div>');}
  else if(a==='analyze'||a==='visual-analyze'){if(a==='visual-analyze'&&draft?.kind==='sets'){setsVisualOpen=true;planDrawerOpen=false;}await runProductAnalysis(a==='visual-analyze'?'visual':'analyze');}
  else if(a==='view-analysis'){const p=state.projects.find(p=>p.id===b.dataset.id);if(p){for(const r of analysisRuns.values())if(r.projectId===p.id&&r.status!=='running')r.seen=true;location.hash='#'+p.kind+'/'+p.id;}}
  else if(a==='dismiss-analysis'){const r=analysisRuns.get(b.dataset.key);if(r)r.seen=true;updateAnalysisNotice();}
  else if(a==='generate')await withBusy(()=>generate());
  else if(a==='generate-one'){const card=draft.cards.find(c=>c.id===b.dataset.id);card.selected=true;markDirty();await withBusy(()=>generate([b.dataset.id]));}
  else if(a==='retry-job'){const j=state.jobs.find(x=>x.id===b.dataset.id);if(j.status==='failed'){b.disabled=true;try{await save();await api('/api/jobs/'+j.id+'/retry','POST',{});await refresh();render();toast('已在原位置重新排队');}finally{b.disabled=false;}return;}if(j.textEdit){b.disabled=true;try{await api('/api/jobs/'+j.textEdit.sourceJobId+'/edit-text','POST',j.textEdit);await refresh();render();toast('文字修改已重新加入队列');}finally{b.disabled=false;}return;}await save();if(state.history)await refresh({workspace:true});const original=await editorProject(state.projects.find(p=>p.id===j.projectId));
    if(!original?.cards?.some(c=>c.id===j.cardId))throw new Error('原卡片已被重新策划替换，请从当前方案重新生成。');
    await loadWorkspace(original.kind);draft=structuredClone(original);route=draft.kind;historyReplace('#'+route+'/'+draft.id);const c=draft.cards.find(c=>c.id===j.cardId);c.selected=true;markDirty();await withBusy(()=>generate([c.id]));}
  else if(a==='copy-task'){if(draft.cards.length>=25)throw new Error('最多 25 个任务');const c=structuredClone(draft.cards.find(c=>c.id===b.dataset.id));c.id=crypto.randomUUID();c.title+=' · 副本';c.directionInstanceId=crypto.randomUUID();if(draft.kind==='sets')Object.assign(c,{copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''});draft.cards.push(c);markDirty();render();}
  else if(a==='delete-task'){draft.cards=draft.cards.filter(c=>c.id!==b.dataset.id);markDirty();render();}
  else if(a==='retry-batch'){await save();await api('/api/batches/'+b.dataset.id+'/retry','POST',{});await refresh();render();toast('仅失败项已重新排队，使用原批次快照');}
  else if(a==='toggle-batch-images'){const id=b.dataset.id,collapsed=!collapsedBatchImages.has(id);if(collapsed)collapsedBatchImages.add(id);else collapsedBatchImages.delete(id);const images=document.getElementById(b.getAttribute('aria-controls'));if(images)images.hidden=collapsed;b.setAttribute('aria-expanded',String(!collapsed));b.textContent=collapsed?'展开图片 ⌄':'收起图片 ⌃';if(collapsed)b.closest('.compact-batch')?.scrollIntoView({block:'nearest'});}
  else if(a==='batch-guidance'){const batch=state.batches.find(v=>v.id===b.dataset.id);if(batch)modal('<h2>本批策划指导</h2><p style="white-space:pre-wrap;line-height:1.8">'+esc(batch.globalVisualDirection||'暂无策划指导')+'</p>');}
  else if(a==='batch-add-project'){await save();const p=await editorProject(state.projects.find(p=>p.id===b.dataset.id));if(p){if(draft?.id!==p.id){await loadWorkspace(p.kind);await leaveWorkspace();draft=structuredClone(p);route=p.kind;dirty=false;historyReplace('#'+route+'/'+p.id);render();}openProjectSpaceDialog();}}
  else if(a==='restore-batch'){const batch=state.batches.find(x=>x.id===b.dataset.id);await loadWorkspace(batch?.kind||state.projects.find(x=>x.id===batch?.projectId)?.kind);await leaveWorkspace();const p=await api('/api/batches/'+b.dataset.id+'/restore','POST',{});if(p.kind==='sets'){p.restoredBatchId=b.dataset.id;try{sessionStorage.setItem('shelfie-restored-batch:'+p.id,b.dataset.id);}catch{}}await loadWorkspace(p.kind);draft=p;route=p.kind;dirty=false;await refresh({workspace:p.kind!=='sets'});historyReplace('#'+p.kind+'/'+p.id);render();toast('已从历史快照创建新企划');}
  else if(a==='export'){
await save();location.href=`/api/projects/${draft.id}/export`;}
  else if(a==='open-project')location.hash=`${state.projects.find(p=>p.id===b.dataset.id).kind}/${b.dataset.id}`;
  else if(a==='apply-template'){const t=state.config.templates.find(t=>t.id===b.dataset.id);await newProject('sets',false,t);toast('已回填模板风格和张数，请添加商品素材');}
  else if(a==='history-page'){
    const key=b.dataset.section;
    const page=historyPages[key];
    historyPages[key]+=Number(b.dataset.step);
    if(state.history){
      b.disabled=true;
      try{if(await refresh()===false)return;}
      catch(error){historyPages[key]=page;throw error;}
      finally{b.disabled=false;}
    }
    render();
    document.getElementById('history-'+key)?.scrollIntoView({block:'start'});
  }
  else if(a==='filter'){
    const previous=filter,page=historyPages.jobs;
    filter=b.dataset.value;historyPages.jobs=0;
    if(route==='history'&&state.history){
      try{if(await refresh()===false)return;}
      catch(error){filter=previous;historyPages.jobs=page;throw error;}
    }
    render();
  }
  else if(a==='upload-library')$('#library-upload').click();
  else if(a==='pick-assets'&&draft?.kind==='sets')await openSetsAssetLibrary();
  else if(a==='pick-assets')modal(`<div class="eyebrow">YOUR LIBRARY</div><h2>选择商品素材</h2><p class="muted">点击添加到当前企划，最多 6 张。</p><div class="picker-grid">${state.assets.map(x=>`<button data-action="pick-one" data-id="${x.id}" ${projectHasAsset(x)?'disabled':''}><img src="${x.url}" alt="${esc(x.name)}"><span>${esc(x.name)}</span></button>`).join('')}</div>`);
  else if(a==='pick-one'){if(projectHasAsset(asset(b.dataset.id)))throw new Error('这张图片已添加，不能重复选择');if(draft.assetIds.length>=6)throw new Error('最多选择 6 张图片');draft.assetIds.push(b.dataset.id);markDirty();$('#dialog').close();render();}
  else if(a==='generation-timing'){const j=state.jobs.find(j=>j.id===b.dataset.id);if(j)modal(generationTimingView(j));}
  else if(a==='edit-image-text'){openImageTextEditor(b.dataset.id);}
  else if(a==='preview'){openImageWorkspace(b.dataset.id);}
  else if(a==='rename-asset'){const x=asset(b.dataset.id);modal(`<h2>重命名素材</h2><label class="field"><span>素材名称</span><input id="asset-name" value="${esc(x.name)}" maxlength="150"></label>${btn('confirm-rename','保存名称','primary',`data-id="${x.id}"`)}`);}
  else if(a==='confirm-rename'){await api(`/api/assets/${b.dataset.id}`,'PATCH',{name:$('#asset-name').value});$('#dialog').close();await refresh();render();}
  else if(a==='close-dialog')$('#dialog').close();
}catch(e){toast(e.message);}});
window.addEventListener('hashchange',()=>{if(globalThis.ShelfieWorkspaceSwitching||workspaceSuspended)return;navigate().catch(e=>toast(e.message));});
window.addEventListener('beforeunload',e=>{if(hasUnsavedInput()){e.preventDefault();e.returnValue='';}});
function aplusDefaults(){return (state.config.aplusModules||[]).filter(m=>['aplus-hero','aplus-benefit','aplus-craft','aplus-scene','aplus-spec'].includes(m.id)).map(m=>({...m,id:crypto.randomUUID(),typeId:m.id,count:1}));}
let aplusDirectionsExpanded=false;
function aplusControls(p){
  const list=p.freeTypes||[],catalog=state.config.aplusModules||[],selected=new Set(list.map(t=>t.typeId));
  return `<section class="aplus-planning"><div class="aplus-direction-tools"><span>按详情页内容顺序逐项策划</span><div>${btn('aplus-all','全选','text-button')} / ${btn('aplus-clear','清空','text-button')}</div></div><div class="aplus-direction-grid" id="aplus-direction-options">${catalog.map((m,index)=>`<button ${!aplusDirectionsExpanded&&index>=6?'hidden':''} data-action="aplus-toggle" data-id="${esc(m.id)}" class="${selected.has(m.id)?'chosen':''}" aria-pressed="${selected.has(m.id)}"><strong>${esc(m.name)}</strong><small>${esc(m.goal)}</small><i>${selected.has(m.id)?'✓':'＋'}</i></button>`).join('')}</div>${catalog.length>6?`<button class="type-catalog-more" data-action="aplus-expand" aria-expanded="${aplusDirectionsExpanded}" aria-controls="aplus-direction-options">${aplusDirectionsExpanded?'收起 ⌃':'展开全部（'+catalog.length+'项）⌄'}</button>`:''}<div class="aplus-custom"><input id="aplus-custom-name" maxlength="120" placeholder="添加自定义方向" aria-label="自定义 A+ 模块名称">${btn('aplus-custom-add','＋ 添加','outline')}</div><div class="aplus-custom-items">${list.filter(t=>t.typeId==='custom').map(t=>`<div><span>${esc(t.name)}</span>${btn('aplus-custom-remove','移除','text-button',`data-id="${esc(t.id)}"`)}</div>`).join('')}</div><p class="aplus-module-note">全部模块以详情页图片生成，共享当前商品素材、模型设置和作品记录。认证、参数、对比与售后内容仅使用已确认资料。</p></section>`;
}
let aplusResultTab='results';
function resetLocalDay(){const date=new Date();return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');}
function retainedAplusSettings(p){return Object.fromEntries(['market','platform','language','globalImageModel','resolution','mainRatio','detailRatio','ratio','quality','executionMode','projectSpaceId'].filter(key=>p[key]!==undefined).map(key=>[key,p[key]]));}
async function applyAplusReset(){await withBusy(async()=>{try{const retained=retainedAplusSettings(draft);await newProject('aplus');Object.assign(draft,retained,{style:'',selectedStyleDirectionId:null,workspaceReset:true});aplusResultTab='results';markDirty();await save();render();toast('商品资料、视觉风格与策划内容已清空，市场、出图设置及历史作品已保留');}catch(e){toast('重置未完成：'+e.message);}});}
function resetAplusParameters(p){
 const market=Object.keys(state.config.markets).includes('中国大陆')?'中国大陆':Object.keys(state.config.markets)[0];
 Object.assign(p,{market,platform:state.config.markets[market][0],language:state.config.languages[0],style:'',selectedStyleDirectionId:null,globalImageModel:'',resolution:'1K',detailRatio:'1:1',quality:'auto',executionMode:'confirm',planningMode:'free',freeTypes:aplusDefaults(),aplusSupplement:'',mainCount:0,detailCount:5,count:5});
}
const aplusVisualStyles=['简约清新风','高级质感风','活泼吸睛风','复古怀旧风','场景写实风','科技未来风','国风古韵风'];
function aplusStyleDropdown(p){return `<div class="aplus-style-combo"><div class="aplus-style-input"><input data-field="style" value="${esc(p.style||'')}" maxlength="1500" placeholder="请选择或输入视觉风格" autocomplete="off" aria-label="视觉风格" role="combobox" aria-expanded="false" aria-controls="aplus-style-list" aria-autocomplete="none"><button type="button" data-style-expand aria-label="展开全部视觉风格" aria-expanded="false" aria-controls="aplus-style-list">▾</button></div><div id="aplus-style-list" class="aplus-style-list" role="listbox" aria-label="视觉风格选项" hidden>${aplusVisualStyles.map(style=>`<button type="button" role="option" aria-selected="${p.style===style}" data-style-option="${style}">${style}</button>`).join('')}</div></div>`;}
function setStyleDropdown(combo,open){const list=combo.querySelector('.aplus-style-list');list.hidden=!open;combo.querySelectorAll('[aria-expanded]').forEach(el=>el.setAttribute('aria-expanded',String(open)));}
document.addEventListener('click',e=>{const combo=e.target.closest('.aplus-style-combo');document.querySelectorAll('.aplus-style-combo').forEach(el=>{if(el!==combo)setStyleDropdown(el,false);});if(!combo)return;const option=e.target.closest('[data-style-option]');if(option){const input=combo.querySelector('input');input.value=option.dataset.styleOption;input.dispatchEvent(new Event('input',{bubbles:true}));combo.querySelectorAll('[role="option"]').forEach(el=>el.setAttribute('aria-selected',String(el===option)));setStyleDropdown(combo,false);input.focus();return;}if(e.target.closest('[data-style-expand]'))setStyleDropdown(combo,combo.querySelector('.aplus-style-list').hidden);else if(e.target.matches('input'))setStyleDropdown(combo,true);});
document.addEventListener('keydown',e=>{const combo=e.target.closest('.aplus-style-combo');if(!combo)return;const options=[...combo.querySelectorAll('[role="option"]')];if(e.key==='Escape'){setStyleDropdown(combo,false);combo.querySelector('input').focus();e.preventDefault();}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();setStyleDropdown(combo,true);const index=options.indexOf(e.target),next=index<0?(e.key==='ArrowDown'?0:options.length-1):(index+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next].focus();}else if(e.key==='Tab'&&!combo.contains(e.relatedTarget))setStyleDropdown(combo,false);});
function aplusWorkbench(){
 const p=draft,refs=p.assetIds.map(k=>asset(k)).filter(Boolean);
 const step=(n,title,body)=>`<section class="aplus-step"><h3 class="workflow-step-title"><b class="workflow-step-number">${n}</b>${title}${n===1?btn('aplus-reset','↺','parameter-reset','title="重置参数" aria-label="重置参数"'):''}</h3>${body}</section>`;
 const upload=`    <div class="field"><span>商品图片 <small>${refs.length} / 6</small></span><div class="upload-area sets-product-upload ${refs.length?'has-images':''}" id="dropzone"><div class="upload-preview-grid">${refs.map(a=>`<div class="upload-preview-item"><button class="upload-preview-open m-zoom" data-action="preview" data-id="${a.id}" aria-label="预览 ${esc(a.name)}"><img src="${esc(setsPreviewProjectId===p.id?setsPreviewUrls.get(a.id)||a.url:a.url)}" alt="${esc(a.name)}" title="${esc(a.name)}" width="160" height="160" decoding="async"></button><button class="upload-preview-remove" title="移除此图片" aria-label="移除 ${esc(a.name)}" data-action="remove-ref" data-id="${a.id}">×</button><select class="asset-purpose" data-purpose="${a.id}" aria-label="${esc(a.name)}的图片用途"><option value="product" ${p.assetPurposes?.[a.id]!=='spec'?'selected':''}>商品图</option><option value="spec" ${p.assetPurposes?.[a.id]==='spec'?'selected':''}>参数图</option></select></div>`).join('')}${setsUploadBatch?.projectId===p.id?setsUploadPreviews(p,setsUploadBatch):refs.length<6?setsUploadTile():''}</div>${refs.length===0?'<div class="sets-upload-help"><small>商品图 · 用于生成；参数图 · 仅提取资料</small><small>JPG / PNG / WebP · 单张 ≤ 10MB</small></div>':''}</div></div>`;
 const facts=`<div class="two-cols product-identity">${field('商品名称',`<input data-field="product" value="${esc(p.product)}" maxlength="120" placeholder="填写商品名称">`)}${materialField(p)}</div><div class="row spread"><span>核心卖点、适用人群、场景与参数</span>${btn('analyze','✧ AI智能帮写','text-button')}</div><textarea data-field="brief" rows="7" placeholder="填写已确认的商品特点、适用人群、使用场景和具体参数">${esc(p.brief)}</textarea><small>${esc(analysisLabel(p))}</small>`;
 const market=`<div class="two-cols">${field('目标市场',select('market',Object.keys(state.config.markets),p.market))}${field('销售平台',select('platform',state.config.markets[p.market],p.platform))}${field('文案语言',select('language',state.config.languages,p.language))}${field('视觉风格',`${aplusStyleDropdown(p)}`)}</div>`;
 const modules=aplusControls(p);
 return `<div class="sets-workspace aplus-workspace"><div class="workspace"><section class="form-panel" aria-label="A+详情页创作流程"><div class="aplus-form-scroll">${step(1,'上传产品图片',upload)}${step(2,'商品核心卖点描述',facts)}${step(3,'市场配置 · 选填',market)}<details class="aplus-params"><summary class="workflow-step-title"><b class="workflow-step-number">4</b>出图参数调节 <small>${esc(p.detailRatio||'1:1')} · ${esc(p.resolution||'1K')}</small></summary><div class="planning-grid">${aplusParameters(p)}</div></details>${step(5,'A+ 出图方向规划',modules)}<details class="aplus-supplement" ${p.aplusSupplement?'open':''}><summary class="workflow-step-title"><b class="workflow-step-number">6</b>补充描述 · 选填</summary><textarea data-field="aplusSupplement" maxlength="6000" rows="4" placeholder="补充整体排版、文案、禁用元素或各模块的特殊要求">${esc(p.aplusSupplement||'')}</textarea></details></div><div class="brief-submit"><label class="aplus-auto"><input type="checkbox" id="aplus-auto" ${p.executionMode==='auto'?'checked':''}>策划完毕后自动直接生成</label><small>已选 ${p.freeTypes?.length||0} 个模块 · ${p.detailCount||0} 张详情图</small>${modelConnectionStatus(p,false)}${btn('plan',p.executionMode==='auto'?'开始 AI 智能策划并生成':'开始 AI 智能策划','primary btn full large')}<p>${p.executionMode==='auto'?'策划完成后提交图片生成任务，将使用当前模型额度。':'先查看并编辑策划方案，确认后再生成图片。'}</p></div></section><section class="results-panel">${resultsHeader(p)}<div id="project-results">${projectResultsView()}</div></section></div></div>${planDrawer()}`;
}
function aplusParameters(p){const models=[...new Set([p.globalImageModel||state.settings.imageModel,...(state.config.imageModels||[])].filter(m=>m&&!['gpt-image-2.6','gpt-image-2.5'].includes(m)))];return `${field('图片模型',`<select data-field="globalImageModel"><option value="">跟随全局模型</option>${models.map(m=>`<option value="${esc(m)}" ${p.globalImageModel===m?'selected':''}>${esc(imageModelLabel(m))}</option>`).join('')}</select>`)}${field('输出比例',select('detailRatio',state.config.ratios,p.detailRatio||'1:1'))}${field('输出分辨率',select('resolution',['1K','2K','4K'],p.resolution||'1K'))}${!isSampleProject(p)&&state.settings.imageReady?field('生成质量',select('quality',state.config.qualities,p.quality)):''}`;}
function aplusGuide(){return `<div class="aplus-guide"><h2>从商品素材到 A+ 详情图</h2><p>各模块共享商品资料与视觉风格，每张图片都可以单独核对和重做。</p><ol><li><strong>上传素材与商品信息</strong><p>提供同一商品的多角度图片，填写卖点与已确认参数。</p></li><li><strong>选择模块，生成策划方案</strong><p>从 16 个方向中选择需要的内容，也可以添加自定义模块。</p></li><li><strong>核对方案，再生成图片</strong><p>在「策划方案」中编辑逐图提示词与统一视觉指导；勾选自动生成可连续执行。</p></li></ol>${btn('aplus-view-results','查看创作结果 →','outline btn')}</div>`;}
document.addEventListener('change',e=>{if(e.target.id!=='aplus-auto'||draft?.kind!=='aplus')return;draft.executionMode=e.target.checked?'auto':'confirm';markDirty();render();});

function singleSubnav(){return `<nav class="ecommerce-subnav single-subnav" aria-label="AI商品图二级目录"><button type="button" class="ecommerce-collapse single-collapse" data-action="toggle-single" title="${singleCollapsed?'展开导航':'收起导航'}" aria-label="${singleCollapsed?'展开导航':'收起导航'}" aria-expanded="${!singleCollapsed}"><span aria-hidden="true">${singleCollapsed?'›':'‹'}</span></button><a href="#smart" class="${route==='smart'?'active':''}" ${route==='smart'?'aria-current="page"':''}>智能创作</a><a href="#anyedit" class="${route==='anyedit'?'active':''}" ${route==='anyedit'?'aria-current="page"':''}>万能改图</a><a href="#aiediting" class="${route==='aiediting'?'active':''}" ${route==='aiediting'?'aria-current="page"':''}>AI图片编辑</a><a href="#retouch" class="${route==='retouch'?'active':''}" ${route==='retouch'?'aria-current="page"':''}>产品精修</a><a href="#whitebg" class="${route==='whitebg'?'active':''}" ${route==='whitebg'?'aria-current="page"':''}>一键白底图</a><a href="#closeup" class="${route==='closeup'?'active':''}" ${route==='closeup'?'aria-current="page"':''}>一键细节特写图</a><a href="#highlights" class="${route==='highlights'?'active':''}" ${route==='highlights'?'aria-current="page"':''}>一键卖点图</a></nav>`;}
function ecommerceSubnav(){return `<nav class="ecommerce-subnav" aria-label="电商模块二级目录"><button type="button" class="ecommerce-collapse" data-action="toggle-ecommerce" title="${ecommerceCollapsed?'展开导航':'收起导航'}" aria-label="${ecommerceCollapsed?'展开导航':'收起导航'}" aria-expanded="${!ecommerceCollapsed}"><span aria-hidden="true">${ecommerceCollapsed?'›':'‹'}</span></button><a href="#sets" class="${route==='sets'?'active':''}" ${route==='sets'?'aria-current="page"':''}>电商套图</a><a href="/#sets-lab">策略实验版</a><a href="#clothing" class="${route==='clothing'?'active':''}" ${route==='clothing'?'aria-current="page"':''}>服装套图</a><a href="#aplus" class="${route==='aplus'?'active':''}" ${route==='aplus'?'aria-current="page"':''}>A+详情页</a><a href="#replica" class="${route==='replica'?'active':''}" ${route==='replica'?'aria-current="page"':''}>图像复刻</a></nav>`;}
async function applySetsReset(){await withBusy(async()=>{try{await newProject('sets');Object.assign(draft,{freeTypes:[],directionCounts:{},style:'',selectedStyleDirectionId:null,workspaceReset:true});markDirty();await save();render();toast('上传图片、商品资料、视觉分析和策划内容已清空，历史作品已保留');}catch(e){toast('重置未完成：'+e.message);}});}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action^="aplus-"],[data-action="sets-reset"],[data-action="sets-reset-confirm"]');if(!b||!draft||!['aplus','sets'].includes(draft.kind))return;
  if(b.dataset.action==='sets-reset'){if(busy)return toast('请等待当前操作完成');let skip=false;try{skip=localStorage.getItem('shelfie-sets-full-reset-skip-day')===resetLocalDay();}catch{}if(skip){applySetsReset();return;}modal(`<section class="reset-confirm" data-project-id="${esc(draft.id)}" aria-labelledby="reset-confirm-title"><h2 id="reset-confirm-title">重置参数</h2><div class="reset-confirm-message"><span aria-hidden="true">!</span><div><p>确定要清空当前面板的商品资料和策划内容吗？</p><small>清空已上传的图片、商品名称、材质、卖点、视觉分析与策划方案，出图设置恢复默认。素材库、已生成图片和历史记录会保留。</small><label><input id="reset-skip-today" type="checkbox">今天不再提示</label></div></div><div class="reset-confirm-actions"><button class="outline" data-action="close-dialog">取消</button><button class="primary" data-action="sets-reset-confirm">重置</button></div></section>`);document.querySelector('.reset-confirm [data-action="close-dialog"]')?.focus();return;}
  if(b.dataset.action==='sets-reset-confirm'){if(busy)return toast('请等待当前操作完成');const panel=document.querySelector('.reset-confirm');if(!panel||panel.dataset.projectId!==draft.id||draft.kind!=='sets'){$('#dialog').close();return;}if(document.querySelector('#reset-skip-today')?.checked){try{localStorage.setItem('shelfie-sets-full-reset-skip-day',resetLocalDay());}catch{}}$('#dialog').close();applySetsReset();return;}
  if(b.dataset.action==='aplus-reset'){if(busy)return toast('请等待当前操作完成');let skip=false;try{skip=localStorage.getItem('shelfie-aplus-reset-skip-day')===resetLocalDay();}catch{}if(skip){applyAplusReset();return;}modal(`<section class="reset-confirm" data-project-id="${esc(draft.id)}" aria-labelledby="reset-confirm-title"><h2 id="reset-confirm-title">重置参数</h2><div class="reset-confirm-message"><span aria-hidden="true">!</span><div><p>确定要清空商品资料和策划内容吗？</p><small>清空当前上传图片、商品名称、材质、卖点、视觉风格、补充描述与策划方案，模块选择恢复默认。市场配置、模型及出图设置、素材库与历史作品保留。</small><label><input id="reset-skip-today" type="checkbox">今天不再提示</label></div></div><div class="reset-confirm-actions"><button class="outline" data-action="close-dialog">取消</button><button class="primary" data-action="aplus-reset-confirm">重置</button></div></section>`);document.querySelector('.reset-confirm [data-action="close-dialog"]')?.focus();return;}
  if(b.dataset.action==='aplus-reset-confirm'){if(busy)return toast('请等待当前操作完成');const panel=document.querySelector('.reset-confirm');if(!panel||panel.dataset.projectId!==draft.id){$('#dialog').close();return;}if(document.querySelector('#reset-skip-today')?.checked){try{localStorage.setItem('shelfie-aplus-reset-skip-day',resetLocalDay());}catch{}}$('#dialog').close();applyAplusReset();return;}
  if(b.dataset.action==='aplus-expand'){aplusDirectionsExpanded=!aplusDirectionsExpanded;document.querySelectorAll('#aplus-direction-options > button').forEach((el,index)=>el.hidden=!aplusDirectionsExpanded&&index>=6);b.setAttribute('aria-expanded',String(aplusDirectionsExpanded));b.textContent=aplusDirectionsExpanded?'收起 ⌃':'展开全部（'+(state.config.aplusModules||[]).length+'项）⌄';return;}
  if(b.dataset.action==='aplus-view-guide'||b.dataset.action==='aplus-view-results'){aplusResultTab=b.dataset.action==='aplus-view-guide'?'guide':'results';render();return;}
  if(busy)return toast('请等待当前任务完成');const catalog=state.config.aplusModules||[];draft.freeTypes??=[];
  const add=m=>({...m,id:crypto.randomUUID(),typeId:m.id,count:1,outputKind:'detail'});
  if(b.dataset.action==='aplus-toggle'){const selected=draft.freeTypes.some(t=>t.typeId===b.dataset.id);if(selected)draft.freeTypes=draft.freeTypes.filter(t=>t.typeId!==b.dataset.id);else {if(draft.freeTypes.length>=25)return toast('最多选择 25 个模块');const m=catalog.find(m=>m.id===b.dataset.id);if(m)draft.freeTypes.push(add(m));}}
  else if(b.dataset.action==='aplus-all'){const custom=draft.freeTypes.filter(t=>t.typeId==='custom');if(catalog.length+custom.length>25)return toast('最多选择 25 个模块');draft.freeTypes=[...catalog.map(add),...custom];}
  else if(b.dataset.action==='aplus-clear')draft.freeTypes=[];
  else if(b.dataset.action==='aplus-custom-add'){const name=$('#aplus-custom-name').value.trim();if(!name)return toast('请填写自定义方向');if(draft.freeTypes.some(t=>t.name===name))return toast('此方向已添加');if(draft.freeTypes.length>=25)return toast('最多选择 25 个模块');draft.freeTypes.push({id:crypto.randomUUID(),typeId:'custom',name,goal:name,outputKind:'detail',count:1});}
  else if(b.dataset.action==='aplus-custom-remove')draft.freeTypes=draft.freeTypes.filter(t=>t.id!==b.dataset.id);
  draft.freeTypes.sort((a,b)=>{const rank=t=>t.typeId==='custom'?catalog.length:catalog.findIndex(m=>m.id===t.typeId);return rank(a)-rank(b);});draft.planningMode='free';syncFreeTypes();markDirty();render();
});

function clothingContext(){return {get draft(){return draft},get state(){return state},esc,imageModelLabel,field,select,btn,newProject,materialField,styleExploration,analysisLabel,modelConnectionStatus,planDrawer,galleryToolbar,galleryContent,resultsHeader,markDirty,render,save,refresh,api,modal,toast,withBusy,generate,setGallerySource(value){gallerySource=value},setDraft(p){draft=p;dirty=false},setPlanOpen(v){planDrawerOpen=v},get busy(){return busy},requestPlanning,planningReviewPanel,isCurrent(id){return draft?.id===id},setPlanning(id,value){if(value)planningProjects.add(id);else planningProjects.delete(id)}};}
function loadWorkspace(kind){
 return globalThis.ShelfieLoadWorkspace?.(kind,clothingContext);
}
// Navigation fetches state; only the lab route needs a separate shared-state fetch.
if(location.hash.split('/')[0]==='#sets-lab')await refresh();if(!globalThis.ShelfieWorkspaceSwitching)await navigate({refreshCompleted:true});
let statePollPending=false;
const resultPollMarkup=new WeakMap();
// Polling can update a single image while the user is reading another batch.
// Parse off-document so unchanged thumbnails never leave the live tree.
function syncResultChildren(parent,next){
 let current=parent.firstChild;
 for(const incoming of Array.from(next.childNodes)){
  if(!current){parent.append(incoming);continue;}
  const following=current.nextSibling;
  if(!current.isEqualNode(incoming)){
   if(current.nodeType!==1||current.nodeName!==incoming.nodeName||
      current.className!==incoming.className||current.dataset.resultBatch!==incoming.dataset.resultBatch||
      current.matches('.batch-image-tile,.result-card')){
    current.replaceWith(incoming);
   }else{
    // The open state belongs to the user, not the server's batch snapshot.
    const keepOpen=current.tagName==='DETAILS'&&current.open;
    for(const name of current.getAttributeNames()){
     if(!incoming.hasAttribute(name)&&!(keepOpen&&name==='open'))current.removeAttribute(name);
    }
    for(const {name,value} of incoming.attributes){
     if(current.getAttribute(name)!==value)current.setAttribute(name,value);
    }
    syncResultChildren(current,incoming);
   }
  }
  current=following;
 }
 while(current){const following=current.nextSibling;current.remove();current=following;}
}
function updatePolledResults(el,markup){
 if(resultPollMarkup.get(el)===markup)return;
 if((draft?.kind==='sets'||draft?.kind==='aplus')&&el.firstElementChild){
  const template=document.createElement('template');
  template.innerHTML=markup;
  syncResultChildren(el,template.content);
 }else el.innerHTML=markup;
 resultPollMarkup.set(el,markup);
}
setInterval(async()=>{if(workspaceSuspended||preparingServerContent()||location.hash.split('/')[0]==='#sets-lab'||statePollPending||document.hidden)return;const pollDraft=draft,pollTicket=currentDraftTicket(),pollEditVersion=planningEditVersion(pollDraft),pollUnsaved=unconfirmedPlanningInput(pollDraft);statePollPending=true;try{const hadPlanning=draft?.planningStatus==='running';const active=hadPlanning||[...analysisRuns.values()].some(r=>r.status==='running')||state.projects.some(p=>p.analysisTiming?.status==='running'||p.visualTiming?.status==='running'||p.strategyTiming?.status==='running')||state.setsPage?.active||state.history?.active||state.projects.some(p=>p.planningStatus==='running')||[...state.jobs,...(state.talentJobs||[])].some(j=>['queued','running'].includes(j.status)||j.visualReview?.status==='running');if(!active)return;
  if(await refresh({poll:true})===false||!acceptsDraftReply(pollTicket))return;
  updateBadges();
  if(hadPlanning)reconcilePlanningPoll(pollDraft,pollTicket,pollEditVersion,pollUnsaved,state.projects.find(p=>p.id===pollDraft.id));globalThis.ShelfieTalents?.refresh(clothingContext());if(['sets','clothing','aplus','replica','smart','highlights','closeup','whitebg','retouch','anyedit','aiediting','single','video'].includes(route)){if(route==='aiediting')globalThis.ShelfieEditing.refresh();if(['whitebg','highlights','closeup'].includes(route))globalThis.ShelfieWhitebg.refresh();if(route==='retouch')globalThis.ShelfieRetouch.refresh();if(route==='anyedit')globalThis.ShelfieAnyedit.refresh();if(route==='smart')globalThis.ShelfieSmart.refresh();if(route==='replica')globalThis.ShelfieReplica.refresh();if(route==='clothing')refreshGallery();const el=$('#project-results');if(el&&(draft?.kind!=='aplus'||aplusResultTab==='results')){updatePolledResults(el,projectResultsView());}updateGenerationFeedback();}else if(['history','home','assets','my'].includes(route)&&!(route==='my'&&location.hash.split('/')[1]==='profile'))render();}catch{}finally{statePollPending=false;}},1500);







function setEcommerceCollapsed(collapsed){ecommerceCollapsed=collapsed;document.querySelector('#app')?.classList.toggle('ecommerce-collapsed',collapsed);const b=document.querySelector('.ecommerce-collapse');if(!b)return;b.title=collapsed?'展开导航':'收起导航';b.setAttribute('aria-label',b.title);b.setAttribute('aria-expanded',String(!collapsed));b.firstElementChild.textContent=collapsed?'›':'‹';}
document.addEventListener('click',e=>{if(e.target.closest('.ecommerce-parent'))setEcommerceCollapsed(false);else if(e.target.closest('[data-action="toggle-ecommerce"]'))setEcommerceCollapsed(!ecommerceCollapsed);});





// Follow the actual form edge rather than assuming any sidebar or form width.
function positionPlanningDock(){
 if(workspaceSuspended||location.hash.split('/')[0]==='#sets-lab')return;
 const app=document.querySelector('#app');if(!app)return;
 const enabled=['sets','clothing','aplus'].includes(route);
 app.classList.toggle('planning-dock',enabled);if(!enabled)return;
 const form=document.querySelector(route==='clothing'?'.cloth-form':'.workspace>.form-panel');
 if(!form)return;const rect=form.getBoundingClientRect();
 app.style.setProperty('--planning-dock-left',Math.round(rect.right+5)+'px');
 app.style.setProperty('--planning-dock-top',Math.max(64,Math.round(rect.top))+'px');
 app.style.setProperty('--planning-tab-top',Math.max(120,Math.round(rect.top+100))+'px');
}
if(typeof MutationObserver!=='undefined'&&typeof requestAnimationFrame!=='undefined'){
 let dockFrame;const scheduleDock=()=>{cancelAnimationFrame(dockFrame);dockFrame=requestAnimationFrame(positionPlanningDock);};
 new MutationObserver(scheduleDock).observe(document.querySelector('#app'),{childList:true,subtree:true});
 window.addEventListener('resize',scheduleDock);
 document.addEventListener('click',e=>{if(e.target.closest('.ecommerce-parent,[data-action="toggle-ecommerce"]'))scheduleDock();});
 scheduleDock();
}



function setSingleCollapsed(collapsed){singleCollapsed=collapsed;document.querySelector('#app')?.classList.toggle('single-collapsed',collapsed);const b=document.querySelector('.single-collapse');if(!b)return;b.title=collapsed?'展开导航':'收起导航';b.setAttribute('aria-label',b.title);b.setAttribute('aria-expanded',String(!collapsed));b.firstElementChild.textContent=collapsed?'›':'‹';}
document.addEventListener('click',e=>{if(e.target.closest('.single-parent'))setSingleCollapsed(false);else if(e.target.closest('[data-action="toggle-single"]'))setSingleCollapsed(!singleCollapsed);});

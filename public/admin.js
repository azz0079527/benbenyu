import {renderProvider} from '/provider-admin.js';
import {renderMembershipAdmin} from '/memberships-admin.js';
import {requireLogin} from '/auth.js';
import {renderPricing} from '/management.js?v=model-selector-20261216';
import {openShop} from '/shop.js';
import {renderCosts,numberedPagination} from '/costs.js';
await requireLogin();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n||0).toLocaleString('zh-CN'),money=n=>'¥'+(Number(n||0)/100).toFixed(2),date=s=>s?new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—';
async function api(path,body,signal){const r=await fetch(path,{signal,method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok)throw Error(v.error||'请求失败');return v;}
const account=(await api('/api/auth/session')).user;
document.title='Shelfie · 运营后台';
const root=document.querySelector('#app');root.className='';
if(account.role!=='admin'){root.innerHTML='<div class="admin-card"><h1>此入口仅供管理员使用</h1><p>你的账号可以使用用户创作端。</p><a href="/">返回创作空间 →</a><button class="mg-button" data-switch-admin>切换管理员账号</button></div>';root.querySelector('[data-switch-admin]').onclick=async()=>{await api('/api/auth/logout',{});location.reload();};}
else start();
function start(){
 const permission=key=>(account.permissions||[]).includes(({membershipPlans:'packages',memberships:'orders'})[key]||key);
 const roles={super:'超级管理员',operations:'运营',finance:'财务',support:'客服',user:'普通用户'};
 let tab='',page=1,filter={},version=0,users=[],overview;
 let taskPageSize=10;
 let taskTimer,taskLoading=false,taskController,taskEpoch=0;
 function scheduleTasks(){clearTimeout(taskTimer);if(tab==='tasks'&&!document.hidden)taskTimer=setTimeout(()=>void refreshTasks(),3000);}
 async function refreshTasks(){
  if(tab!=='tasks'||document.hidden||taskLoading)return;
  const revision=version,c=root.querySelector('[data-content]');taskLoading=true;
  try{await renderTaskList(c,revision,!!c.querySelector('.mg-table-wrap'));}catch{}finally{taskLoading=false;scheduleTasks();}
 }
 document.addEventListener('visibilitychange',()=>{taskEpoch++;taskController?.abort();clearTimeout(taskTimer);if(!document.hidden&&tab==='tasks')void refreshTasks();});
 window.addEventListener('pagehide',()=>{taskEpoch++;taskController?.abort();clearTimeout(taskTimer);});
 const navGroups=[['业务概览',['dashboard']],['用户与交易',['users','points','orders','packages','membershipPlans','memberships','ledger']],['模型与任务',['tasks','prices','costs','provider']],['系统管理',['activities','roles','reconcile']]];
 let openNavGroup=null,lastNavTab='';
 const initial=location.hash.slice(1);
 tab=permission(initial)?initial:(account.permissions||['users'])[0];
 if(permission('dashboard')&&!initial)tab='dashboard';
 const labels={dashboard:'经营概览',users:'用户管理',orders:'充值订单',packages:'积分套餐',membershipPlans:'会员套餐',memberships:'用户会员',tasks:'生成任务',prices:'模型与积分定价',activities:'操作记录',ledger:'积分明细',costs:'成本与利润',provider:'模型设置',roles:'管理员与权限',reconcile:'财务对账',...(!permission('users')?{points:'积分调整'}:{})};
 if(tab==='points'&&permission('users'))tab='users';
 const status=s=>`<span class="admin-status ${esc(s)}">${esc(({pending:'待付款',paid:'已到账',cancelled:'已取消',refunded:'已退款',active:'生效中',scheduled:'待生效',expired:'已到期',queued:'排队中',running:'生成中',succeeded:'已完成',failed:'失败',disabled:'已停用',active:'正常'})[s]||s)}</span>`;
 function table(head,rows){return `<div class="mg-table-wrap"><table class="mg-table"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${head.length}" class="mg-empty">暂无记录</td></tr>`}</tbody></table></div>`;}
 function name(id){const u=users.find(u=>u.id===id);return u?`${esc(u.name)}<small>${esc(u.username)}</small>`:'未知用户';}
 function notice(message,bad=false){const n=root.querySelector('[data-notice]');if(n){n.textContent=message;n.classList.toggle('bad',bad);}}
 function modal(title,content,onSubmit,button='保存'){
  const d=document.createElement('dialog');d.className='admin-modal';d.innerHTML=`<header><h2>${esc(title)}</h2><button type="button" aria-label="关闭">×</button></header><form>${content}<p class="mg-notice" role="status"></p><footer><button class="mg-button" type="button" data-cancel>取消</button><button class="mg-button mg-primary" type="submit">${esc(button)}</button></footer></form>`;document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('header button').onclick=d.querySelector('[data-cancel]').onclick=()=>d.close();d.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.target,b=form.querySelector('[type=submit]'),n=form.querySelector('[role=status]');b.disabled=true;b.textContent='正在保存…';try{await onSubmit(Object.fromEntries(new FormData(form)),form);d.close();await render();notice('操作已完成，记录已保存。');}catch(error){n.textContent=error.message;n.classList.add('bad');b.disabled=false;b.textContent=button;}};return d;
 }
 function shell(){if(lastNavTab!==tab){openNavGroup=navGroups.find(([,keys])=>keys.includes(tab))?.[0]||null;lastNavTab=tab;}root.innerHTML=`<div class="admin-layout" data-admin-view="${esc(tab)}"><aside class="admin-sidebar"><a class="admin-logo" href="${esc(location.pathname.replace(/\/$/,''))}"><img src="/brand-icon.svg" alt="" width="36" height="36">Shelfie</a><small>运营管理后台</small><button class="admin-menu-toggle" type="button" data-admin-menu aria-controls="admin-navigation" aria-expanded="false">展开导航</button><nav id="admin-navigation" aria-label="后台导航">${navGroups.map(([group,keys])=>{const visible=keys.filter(key=>labels[key]&&permission(key));return visible.length?'<details class="admin-nav-group" name="admin-modules" data-nav-group="'+group+'" '+(openNavGroup===group?'open':'')+'><summary class="admin-nav-heading">'+group+'<span class="admin-nav-chevron" aria-hidden="true">›</span></summary><div class="admin-nav-items">'+visible.map(key=>'<button data-tab="'+key+'" aria-current="'+(key===tab?'page':'false')+'"><span class="admin-nav-dot" aria-hidden="true"></span>'+labels[key]+'</button>').join('')+'</div></details>':'';}).join('')}</nav><div class="admin-links"><span>${esc(account.name)} · ${roles[account.adminRole||'super']}</span>${permission('roles')?'<a href="/">返回创作端 ↗</a>':''}<button data-logout>退出登录</button></div></aside><main class="admin-main"><header class="admin-top"><div><span class="mg-eyebrow">运营管理中心</span><h1>${labels[tab]}</h1><p>${tab==='costs'?'人民币金额以 ¥ 表示，服务商美元额度以 $ 表示。':'管理用户、积分与业务记录，所有金额以人民币计。'}</p></div><button class="mg-button" data-refresh>刷新数据 ↻</button></header><p class="mg-notice" data-notice role="status"></p><section data-content>正在加载…</section></main></div>`;
  root.querySelectorAll('[data-nav-group]').forEach(group=>group.ontoggle=()=>{if(group.isConnected)openNavGroup=root.querySelector('[data-nav-group][open]')?.dataset.navGroup||null;});
  root.querySelector('[data-admin-menu]').onclick=e=>{const open=root.querySelector('.admin-sidebar').classList.toggle('is-nav-open');e.currentTarget.setAttribute('aria-expanded',String(open));e.currentTarget.textContent=open?'收起导航':'展开导航';};
  root.querySelector('[data-logout]').onclick=async()=>{await api('/api/auth/logout',{});location.reload();};root.querySelector('[data-refresh]').onclick=()=>render();root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;history.replaceState(null,'','#'+tab);filter={};page=1;void render();});
 }
 function controls(content,states=[],extra=''){
  content.insertAdjacentHTML('afterbegin',`<form class="admin-controls" data-filters><label class="admin-search">搜索<input name="q" value="${esc(filter.q||'')}" placeholder="订单号、任务名或错误原因"></label><label>用户<select name="userId"><option value="">全部用户</option>${users.map(u=>`<option value="${esc(u.id)}" ${filter.userId===u.id?'selected':''}>${esc(u.name)} · ${esc(u.username)}</option>`).join('')}</select></label>${states.length?`<label>状态<select name="status"><option value="">全部状态</option>${states.map(s=>`<option value="${s}" ${filter.status===s?'selected':''}>${({pending:'待付款',paid:'已到账',cancelled:'已取消',refunded:'已退款',queued:'排队中',running:'生成中',succeeded:'已完成',failed:'失败',success:'成功'})[s]}</option>`).join('')}</select></label>`:''}<label>开始日期<input type="date" name="from" value="${esc(filter.from||'')}"></label><label>结束日期<input type="date" name="to" value="${esc(filter.to||'')}"></label><button class="mg-button" type="submit">查询</button>${extra}</form>`);
  content.querySelector('[data-filters]').onsubmit=e=>{e.preventDefault();filter=Object.fromEntries(new FormData(e.target));page=1;void render();};
 }
 function pagination(content,result){content.insertAdjacentHTML('beforeend',`<div class="admin-pagination"><span>共 ${num(result.total)} 条 · 第 ${result.page} 页</span><div><button data-prev ${page<=1?'disabled':''}>上一页</button><button data-next ${page*25>=result.total?'disabled':''}>下一页</button></div></div>`);content.querySelector('[data-prev]').onclick=()=>{page--;void render();};content.querySelector('[data-next]').onclick=()=>{page++;void render();};}
 async function render(){taskEpoch++;taskController?.abort();clearTimeout(taskTimer);const revision=++version;shell();const c=root.querySelector('[data-content]');try{
  overview=await api('/api/admin/overview');users=overview.users;if(revision!==version)return;
  if(tab==='costs'){await renderCosts(c,{api,table,controls,pagination,modal,filter,page,users,valid:()=>revision===version,notice});return;}
  if(['membershipPlans','memberships'].includes(tab)){await renderMembershipAdmin(c,{api,table,modal,valid:()=>revision===version,users,filter,page,controls,pagination},tab);return;}
  if(tab==='provider'){await renderProvider(c,{api,modal,valid:()=>revision===version,render,notice});return;}
  if(tab==='prices'){renderPricing(c,overview,notice);return;}
  if(['activities','ledger'].includes(tab)){const result=await api('/api/admin/'+tab+'?'+new URLSearchParams({...filter,page}));if(revision!==version)return;c.innerHTML=recordTable(tab,result.items);controls(c,tab==='activities'?['success','failed']:[]);pagination(c,result);return;}
  if(tab==='roles'){renderRoles(c);return;}
  if(tab==='reconcile'){await renderReconciliation(c,revision);return;}
  if(tab==='dashboard'){
   const v=await api('/api/admin/ops/dashboard?'+new URLSearchParams(filter));if(revision!==version)return;
   c.innerHTML=`<div class="mg-stats">${[['用户总数',num(v.users)],['已到账收入',money(v.revenueCents)],['累计消耗积分',num(v.consumed)],['待付款订单',num(v.pendingOrders)],['生成任务',num(v.tasks)],['进行中任务',num(v.active)],['失败任务',num(v.failed)],['已退款金额',money(v.refundedCents)]].map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div><section class="admin-card"><h2>模型消耗</h2>${table(['模型','调用 / 任务次数','已消耗积分','失败退回积分'],v.byModel.map(m=>`<tr><td>${esc(m.model)}</td><td>${num(m.calls)}</td><td>${num(m.consumed)}</td><td>${num(m.refunded)}</td></tr>`).join(''))}<p class="admin-muted">收入为当前已到账且未退款的订单金额。模型成本及充值口径参考结余可在「成本与利润」查看；积分不直接折算人民币。日期筛选按记录创建时间，时间显示为北京时间。</p></section><section class="admin-card"><h2>收款与上线准备</h2><p class="admin-muted">当前支持人工收款核对：用户下单 → 线下付款 → 管理员核对交易号 → 发放积分。在线支付尚未接入商户。退款操作只扣回积分并记录处理结果，请先完成线下退款。</p><div class="admin-actions"><button data-packages>管理积分套餐 →</button><button data-orders>查看充值订单 →</button><button data-shop>预览用户充值页 →</button></div></section>`;
   controls(c);c.querySelector('[data-packages]').hidden=!permission('packages');c.querySelector('[data-orders]').hidden=!permission('orders');c.querySelector('[data-shop]').hidden=!permission('roles');c.querySelector('[data-packages]').onclick=()=>{tab='packages';void render();};c.querySelector('[data-orders]').onclick=()=>{tab='orders';void render();};c.querySelector('[data-shop]').onclick=()=>openShop();return;
  }
  if(tab==='users'||tab==='points'){
   c.innerHTML=`<div class="admin-controls"><label class="admin-search">查找用户<input data-user-search placeholder="显示名称或账号"></label>${permission('users')?'<button class="mg-button mg-primary" data-create-user>创建用户 ＋</button>':''}</div>${table(['用户','角色 / 状态','生图并发','可用积分','预扣积分','累计消耗','最近登录','管理'],users.map(u=>`<tr data-user="${esc((u.name+' '+u.username).toLowerCase())}"><td>${name(u.id)}</td><td>${roles[u.adminRole||'user']}<small>${status(u.disabled?'disabled':'active')}</small></td><td>${u.imageConcurrency||1} 张</td><td>${num(u.wallet.balance)}<small>会员 ${num(u.wallet.membershipBalance)} · 永久 ${num(u.wallet.permanentBalance)}</small></td><td>${num(u.wallet.reserved)}</td><td>${num(u.wallet.totalSpent)}</td><td>${date(u.lastLoginAt)}</td><td><div class="admin-actions"><button data-detail="${u.id}">用户详情</button>${permission('users')&&(u.role!=='admin'||permission('roles'))?`<button data-profile="${u.id}">编辑资料</button><button data-concurrency="${u.id}">生图并发</button>`:''}${permission('points')?`<button data-points="${u.id}">调整积分</button>`:''}${permission('users')&&u.id!==account.id&&(u.role!=='admin'||permission('roles'))?`<button data-status="${u.id}">${u.disabled?'启用':'停用'}</button><button data-password="${u.id}">重置密码</button><button data-sessions="${u.id}">强制退出</button>`:''}</div></td></tr>`).join(''))}<p class="admin-muted">普通用户只能查看和修改自己的素材、企划与作品。管理员可管理全部业务记录。旧版无归属数据已归入首位管理员。</p>`;
   c.querySelector('[data-user-search]').oninput=e=>c.querySelectorAll('[data-user]').forEach(r=>r.hidden=!r.dataset.user.includes(e.target.value.toLowerCase()));
   c.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>showUser(b.dataset.detail));
   c.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>{const u=users.find(v=>v.id===b.dataset.profile);modal('编辑用户资料',`<label>显示名称<input name="name" maxlength="40" required value="${esc(u.name)}"></label><label>客服备注<textarea name="note" maxlength="500">${esc(u.note||'')}</textarea></label>`,v=>api('/api/auth/users/'+u.id+'/profile',v));});
   c.querySelectorAll('[data-concurrency]').forEach(b=>b.onclick=()=>{const u=users.find(v=>v.id===b.dataset.concurrency);modal('生图并发 · '+u.name,`<label>最多同时生成<select name="imageConcurrency">${[1,2,3,4,5,6].map(n=>`<option value="${n}" ${(u.imageConcurrency||1)===n?'selected':''}>${n} 张</option>`).join('')}</select></label><p class="admin-muted">该账号所有生图模块共用此额度。默认 1 张，建议先试 2 张。保存后对排队任务生效；调低不会中断已开始的任务。全站最多同时处理 6 张，满额时仍需排队。</p>`,v=>api('/api/auth/users/'+u.id+'/concurrency',{imageConcurrency:Number(v.imageConcurrency)}));});
   c.querySelectorAll('[data-sessions]').forEach(b=>b.onclick=()=>modal('强制退出登录','<p>该账号的所有登录会话将失效，用户可以重新登录。</p>',()=>api('/api/auth/users/'+b.dataset.sessions+'/sessions',{}),'确认退出'));
   const createUserButton=c.querySelector('[data-create-user]');if(createUserButton)createUserButton.onclick=()=>modal('创建用户','<label>显示名称<input name="name" required maxlength="40" autocomplete="off"></label><label>账号<input name="username" required minlength="3" maxlength="32" autocomplete="off"></label><label>初始密码<input type="password" name="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>',v=>api('/api/auth/users',v),'创建用户');
   c.querySelectorAll('[data-points]').forEach(b=>b.onclick=()=>{const u=users.find(u=>u.id===b.dataset.points),requestId=crypto.randomUUID();modal('调整积分 · '+u.name,`<p class="admin-muted">当前可用 ${num(u.wallet.balance)} 积分</p><label>调整方式<select name="direction"><option value="1">增加积分</option><option value="-1">扣减积分</option></select></label><label>积分数量<input name="amount" type="number" min="1" max="1000000000" step="1" required></label><label>调整原因<input name="reason" maxlength="150" required></label>`,v=>api('/api/admin/users/'+u.id+'/points',{amount:Number(v.amount)*Number(v.direction),reason:v.reason,requestId}),'确认调整');});
   c.querySelectorAll('[data-status]').forEach(b=>b.onclick=()=>{const u=users.find(u=>u.id===b.dataset.status);modal(u.disabled?'启用账号':'停用账号',`<p class="admin-muted">${esc(u.name)}（${esc(u.username)}）${u.disabled?'将恢复登录。':'将无法登录，现有登录会话会失效。已提交的任务仍按原规则结算。'}</p>`,()=>api('/api/auth/users/'+u.id+'/status',{disabled:!u.disabled}),'确认');});
   c.querySelectorAll('[data-password]').forEach(b=>b.onclick=()=>modal('重置用户密码','<p class="admin-muted">重置后该用户需要重新登录。请通过已核实的联系方式交付新密码。</p><label>新密码<input name="password" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>',v=>api('/api/auth/users/'+b.dataset.password+'/password',v),'确认重置'));return;
  }
  if(tab==='packages'){
   const result=await api('/api/admin/ops/packages');if(revision!==version)return;
   c.innerHTML=`<div class="admin-actions"><button class="mg-button mg-primary" data-new-package>创建积分套餐 ＋</button></div>${table(['套餐','售价','积分','状态','管理'],result.packages.map(p=>`<tr><td>${esc(p.name)}</td><td>${money(p.amountCents)}</td><td>${num(p.points)}</td><td>${p.enabled?'上架中':'已下架'}</td><td><button class="mg-link" data-edit-package="${p.id}">编辑</button></td></tr>`).join(''))}<section class="admin-card"><h2>人工收款说明</h2><p class="admin-muted">用户创建订单后显示此说明。请填写客服联系方式、实际收款方式和订单备注要求。</p><form data-shop-settings><label>说明<textarea name="instructions" maxlength="2000" rows="4">${esc(result.instructions)}</textarea></label><p class="mg-notice" role="status"></p><button class="mg-button mg-primary">保存收款说明</button></form></section>`;
   const edit=(p={})=>modal(p.id?'编辑积分套餐':'创建积分套餐',`<label>套餐名称<input name="name" maxlength="60" value="${esc(p.name||'')}" required></label><label>售价（元）<input type="number" name="amount" min="0.01" max="1000000" step="0.01" value="${p.amountCents?p.amountCents/100:''}" required></label><label>发放积分<input type="number" name="points" min="1" max="1000000000" step="1" value="${p.points||''}" required></label><label class="check"><input type="checkbox" name="enabled" ${p.enabled?'checked':''}>上架，允许用户购买</label>`,(v,form)=>api('/api/admin/ops/packages',{id:p.id,name:v.name,amountCents:Math.round(Number(v.amount)*100),points:Number(v.points),enabled:form.elements.enabled.checked}));
   c.querySelector('[data-new-package]').onclick=()=>edit();c.querySelectorAll('[data-edit-package]').forEach(b=>b.onclick=()=>edit(result.packages.find(p=>p.id===b.dataset.editPackage)));
   c.querySelector('[data-shop-settings]').onsubmit=async e=>{e.preventDefault();const form=e.target,b=form.querySelector('button'),n=form.querySelector('[role=status]');b.disabled=true;try{await api('/api/admin/ops/shop',Object.fromEntries(new FormData(form)));n.textContent='✓ 收款说明已保存';n.classList.remove('bad');}catch(error){n.textContent=error.message;n.classList.add('bad');}finally{b.disabled=false;}};return;
  }
  if(tab==='orders'){
   const result=await api('/api/admin/ops/orders?'+new URLSearchParams({...filter,page}));if(revision!==version)return;
   c.innerHTML=table(['订单 / 时间','用户','套餐 / 金额','积分','状态','收款交易号','操作'],result.items.map(o=>`<tr><td>${esc(o.id)}<small>${date(o.createdAt)}</small></td><td>${name(o.userId)}</td><td>${esc(o.packageName)}<small>${money(o.amountCents)}</small></td><td>${o.kind==='membership'?`每月 ${num(o.monthlyPoints)}<small>${o.cycle==='annual'?'年付':'月付'} · 永久赠分 ${num(o.bonusPoints)}<br>会员 ${o.membershipMonths} 个月 · 每期积分有效 ${o.creditValidityMonths} 个月</small>`:num(o.points)}</td><td>${status(o.status)}</td><td>${esc(o.paymentReference||'—')}<small>${esc(o.refundReason||o.reason||'')}</small></td><td><div class="admin-actions">${o.status==='pending'?`<button data-pay="${o.id}">确认到账</button><button data-cancel-order="${o.id}">取消订单</button>`:o.status==='paid'?`<button data-refund="${o.id}">记录退款并扣回积分</button>`:'—'}</div></td></tr>`).join(''));
   controls(c,['pending','paid','cancelled','refunded']);pagination(c,result);
   c.querySelectorAll('[data-pay]').forEach(b=>b.onclick=()=>{const o=result.items.find(o=>o.id===b.dataset.pay);modal('确认实际到账',`<p class="admin-muted">订单 ${esc(o.id)}<br>应收 ${money(o.amountCents)}。${o.kind==='membership'?`开通 ${o.membershipMonths} 个月会员，每月 ${num(o.monthlyPoints)} 积分，永久赠分 ${num(o.bonusPoints)}；同套餐续费按顺延起点发放首月积分。`:`发放 ${num(o.points)} 积分。`}请先核对实际到账金额。</p><label>实际收款交易号<input name="paymentReference" maxlength="150" required></label><label>核对说明<input name="reason" maxlength="150" required></label>`,v=>api('/api/admin/ops/orders/'+o.id+'/pay',v),'已核实，确认到账');});
   c.querySelectorAll('[data-refund]').forEach(b=>b.onclick=async()=>{const o=result.items.find(o=>o.id===b.dataset.refund);let preview;try{preview=await api('/api/admin/ops/orders/'+o.id+'/refund-preview');}catch(error){notice(error.message,true);return;}if(!preview.eligible){notice(preview.reason,true);return;}modal('记录已完成的线下退款',`<p class="admin-muted">此操作不会向支付渠道转账。请先在线下退回 ${money(o.amountCents)}，再记录退款并扣回 ${num(preview.points)} 积分。${o.kind==='membership'?'仅支持未消费、未预扣且未发生积分过期的会员全额退款；已有续费需先退最后一笔。':'用户可用积分不足时无法操作。'}</p><label>实际退款交易号<input name="refundReference" maxlength="150" required></label><label>退款原因<input name="reason" maxlength="150" required></label>`,v=>api('/api/admin/ops/orders/'+o.id+'/refund',v),'已线下退款，扣回积分');});
   c.querySelectorAll('[data-cancel-order]').forEach(b=>b.onclick=()=>modal('取消待付款订单','<p class="admin-muted">取消后此订单不能再确认到账。请确认没有待核对的收款。</p>',()=>api('/api/admin/ops/orders/'+b.dataset.cancelOrder+'/cancel',{}),'确认取消'));return;
  }
  if(tab==='tasks'){await renderTaskList(c,revision);scheduleTasks();}


 }catch(error){if(revision===version){c.textContent='加载失败，请刷新重试。';notice(error.message,true);}}}

 async function renderTaskList(c,revision,automatic=false){
   const epoch=taskEpoch;taskController?.abort();taskController=new AbortController();
   const result=await api('/api/admin/ops/tasks?'+new URLSearchParams({...filter,page,pageSize:taskPageSize}),undefined,taskController.signal);if(epoch!==taskEpoch||revision!==version||tab!=='tasks'||(automatic&&document.hidden))return;
   page=result.page;
   const markup=table(['任务 / 时间','耗时','类型','用户','模型','状态','积分状态','失败原因 / 处理'],result.items.map(t=>`<tr><td>${esc(t.title)}<small data-task-attribution>${esc(t.moduleLabel||'模块未记录')} · ${esc(t.functionLabel||'功能未记录')}</small><small>${esc(t.id)}<br>${date(t.createdAt)}</small></td><td>${t.duration?`<button type="button" class="mg-link" data-task-duration="${esc(t.kind+':'+t.id)}">${taskDuration(t.duration.totalMs)}</button>${t.duration.active?'<small>截至刷新时</small>':''}`:'未记录'}</td><td>${t.taskType==='text'?'AI 文本':'生图'}</td><td>${name(t.userId)}</td><td>${esc(t.model||'—')}</td><td>${status(t.status)}</td><td>${billing(t.billingStatus)}<small>${num(t.points)} 积分</small></td><td class="admin-error">${esc(t.error||'—')}${t.status==='failed'&&t.billingStatus==='reserved'&&t.taskType!=='text'?`<button class="mg-button" data-release="${esc(t.kind)}:${esc(t.id)}">补退预扣积分</button>`:''}</td></tr>`).join(''))+'<p class="admin-muted">包含生图与 AI 帮写、策划、润色等文本调用，每次模型调用单独记录。失败调用的预扣按积分有效期规则返还。异常筛选包含失败任务、超过 30 分钟未更新且仍有预扣的任务。生图补退仅支持已失败任务，重复处理不会重复退分。</p>';
   if(automatic){
    const shell=document.createElement('div');shell.innerHTML=markup;
    c.querySelector('.mg-table-wrap').replaceWith(shell.querySelector('.mg-table-wrap'));
   }else c.innerHTML=markup;
   if(!automatic){
   controls(c,['queued','running','succeeded','failed'],`<label>任务类型<select name="taskType"><option value="">全部类型</option><option value="image" ${filter.taskType==='image'?'selected':''}>生图</option><option value="text" ${filter.taskType==='text'?'selected':''}>AI 帮写 / 文本</option></select></label><label>范围<select name="exceptions"><option value="">全部任务</option><option value="1" ${filter.exceptions==='1'?'selected':''}>异常任务</option></select></label>`);
   c.insertAdjacentHTML('beforeend','<div data-task-pagination>'+numberedPagination(result,'task')+'</div>');
   }else if(!c.querySelector('[data-task-pagination]').contains(document.activeElement))c.querySelector('[data-task-pagination]').innerHTML=numberedPagination(result,'task');
   c.querySelectorAll('[data-task-page]').forEach(button=>button.onclick=()=>{
    page=Number(button.dataset.taskPage);
    void render();
   });
   c.querySelector('[data-task-page-size]').onchange=event=>{
    taskPageSize=Number(event.target.value);
    page=1;
    void render();
   };
   const tasksById=new Map(result.items.map(task=>[task.kind+':'+task.id,task]));
   c.querySelectorAll('[data-task-duration]').forEach(button=>button.onclick=()=>showTaskTiming(tasksById.get(button.dataset.taskDuration)));
   c.querySelectorAll('[data-release]').forEach(b=>b.onclick=()=>{const [kind,id]=b.dataset.release.split(':');modal('补退失败任务预扣积分','<label>处理原因<input name="reason" required maxlength="150"></label>',v=>api('/api/admin/ops/tasks/'+kind+'/'+id+'/release',v),'确认补退');});
  }

 function taskDuration(ms){
  if(ms==null)return '未记录';
  if(ms<1000)return ms+' 毫秒';
  const seconds=(ms%60000/1000).toFixed(2)+' 秒';
  return ms<60000?seconds:Math.floor(ms/60000)+' 分 '+seconds;
 }
 function showTaskTiming(task){
  const timing=task.duration;
  const dialog=document.createElement('dialog');
  dialog.className='admin-modal admin-detail';
  dialog.setAttribute('aria-label','任务耗时详情');
  dialog.innerHTML=`<header><h2>任务耗时详情</h2><button type="button" aria-label="关闭">×</button></header><p>${esc(task.title)}</p><p><strong>${timing.active?'截至刷新时':'总耗时'} · ${taskDuration(timing.totalMs)}</strong></p>${table(['阶段','耗时'],timing.parts.map(part=>`<tr><td>${esc(part.label)}</td><td>${taskDuration(part.ms)}</td></tr>`).join(''))}<p class="admin-muted">${esc(timing.note)}</p>`;
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
 }
 function billing(value){return ({not_charged:'未扣费',reserved:'预扣中',consumed:'已结算',refunded:'已退回',untracked:'未记录计费'})[value]||value;}
 function recordTable(kind,items){
  if(kind==='ledger')return table(['时间','用户','类型','变动 / 结算','可用余额','原因 / 关联记录','操作人'],items.map(v=>`<tr><td>${date(v.createdAt)}</td><td>${name(v.userId)}</td><td>${({adjust:'积分调整',reserve:'任务预扣',consume:'任务结算',refund:'失败退回'})[v.type]||esc(v.type)}</td><td>${v.type==='consume'?'消耗 '+num(v.cost):(v.amount>0?'+':'')+num(v.amount)}</td><td>${num(v.balanceAfter)}</td><td>${esc(v.reason)}<small>${esc(v.orderId||v.reference||'')}</small></td><td>${v.operatorId?name(v.operatorId):'系统'}</td></tr>`).join(''));
  return table(['时间','用户','操作','关联内容','结果'],items.map(v=>`<tr><td>${date(v.createdAt)}</td><td>${name(v.userId)}</td><td>${esc(v.action)}</td><td>${esc(v.resourceName||'—')}<small>${esc(v.resourceId||'')}</small></td><td>${v.status==='success'?'成功':v.status==='failed'?'失败':esc(v.status||'—')}</td></tr>`).join(''));
 }
 function showUser(id){
  const u=users.find(v=>v.id===id),d=document.createElement('dialog');d.className='admin-modal admin-detail';d.setAttribute('aria-label','用户详情');
  const sections=[['activities','操作记录'],['ledger','积分明细'],['tasks','生成任务'],['orders','充值订单']].filter(([key])=>permission(key));
  d.innerHTML=`<header><div><h2>${esc(u.name)}</h2><p>${esc(u.username)} · ${roles[u.adminRole||'user']}</p></div><button type="button" aria-label="关闭详情">×</button></header><div class="admin-card"><p>注册：${date(u.createdAt)}　最近登录：${date(u.lastLoginAt)}</p><p>可用积分 ${num(u.wallet.balance)}（会员 ${num(u.wallet.membershipBalance)} · 永久 ${num(u.wallet.permanentBalance)}） · 预扣 ${num(u.wallet.reserved)} · 累计消耗 ${num(u.wallet.totalSpent)}</p><p>客服备注：${esc(u.note||'暂无备注')}</p></div><nav class="admin-actions">${sections.map(([key,label])=>`<button class="mg-button" data-detail-tab="${key}">${label}</button>`).join('')}</nav><p role="status"></p><div data-detail-records></div>`;
  document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('header button').onclick=()=>d.close();let generation=0;
  async function load(key,p=1){const revision=++generation,host=d.querySelector('[data-detail-records]');host.textContent='正在加载…';d.querySelectorAll('[data-detail-tab]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.detailTab===key)));try{
   const path=['tasks','orders'].includes(key)?'/api/admin/ops/'+key:'/api/admin/'+key;
   const result=await api(path+'?'+new URLSearchParams({userId:id,page:p}));if(!d.open||revision!==generation)return;
   host.innerHTML=key==='tasks'?table(['时间','任务','状态','积分状态'],result.items.map(t=>`<tr><td>${date(t.createdAt)}</td><td>${esc(t.title)}<small>${esc(t.id)}</small></td><td>${status(t.status)}</td><td>${billing(t.billingStatus)} · ${num(t.points)}</td></tr>`).join('')):key==='orders'?table(['订单','金额','状态','交易号'],result.items.map(o=>`<tr><td>${esc(o.id)}</td><td>${money(o.amountCents)}</td><td>${status(o.status)}</td><td>${esc(o.paymentReference||'—')}</td></tr>`).join('')):recordTable(key,result.items);
   host.insertAdjacentHTML('beforeend',`<div class="admin-pagination"><span>共 ${num(result.total)} 条 · 第 ${p} 页</span><div><button data-prev ${p<=1?'disabled':''}>上一页</button><button data-next ${p*result.pageSize>=result.total?'disabled':''}>下一页</button></div></div>`);host.querySelector('[data-prev]').onclick=()=>load(key,p-1);host.querySelector('[data-next]').onclick=()=>load(key,p+1);
  }catch(e){if(revision===generation)host.textContent=e.message;}}
  d.querySelectorAll('[data-detail-tab]').forEach(b=>b.onclick=()=>load(b.dataset.detailTab));if(sections.length)void load(sections[0][0]);
 }
 function renderRoles(c){
  const grants={super:['全部管理权限','模型接口与创作端管理','分配后台角色'],operations:['用户资料与账号管理','套餐与定价','任务查询与失败预扣补退','操作记录'],finance:['充值到账与退款','积分调整','流水查询与财务对账','模型成本与单价配置','经营概览'],support:['用户资料与账号管理','任务查询与失败预扣补退','操作记录']};
  c.innerHTML=`<div class="admin-card"><h2>角色权限</h2>${table(['角色','允许操作'],Object.entries(grants).map(([key,items])=>`<tr><td>${roles[key]}</td><td>${items.join('、')}</td></tr>`).join(''))}<p class="admin-muted">普通用户只能使用自己的创作空间。所有后台权限均由服务端校验；角色变更会使该用户的现有会话失效。不能修改自己的权限，系统必须保留至少一位可用超级管理员。</p></div>${table(['账号','当前角色','状态','分配权限'],users.map(u=>`<tr><td>${name(u.id)}</td><td>${roles[u.adminRole||'user']}</td><td>${status(u.disabled?'disabled':'active')}</td><td>${u.id===account.id?'当前账号':`<button class="mg-button" data-role="${esc(u.id)}">修改角色</button>`}</td></tr>`).join(''))}`;
  c.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{const u=users.find(v=>v.id===b.dataset.role);modal('修改角色 · '+u.name,`<p class="admin-muted">保存后该账号需要重新登录。</p><label>角色<select name="adminRole">${Object.entries(roles).map(([key,label])=>`<option value="${key}" ${key===(u.adminRole||'user')?'selected':''}>${label}</option>`).join('')}</select></label>`,v=>api('/api/auth/users/'+u.id+'/role',v),'保存角色');});
 }
 async function renderReconciliation(c,revision){
  const result=await api('/api/admin/ops/reconcile?'+new URLSearchParams({...filter,page}));if(revision!==version)return;
  c.innerHTML=`<div class="mg-stats">${[['订单总数',num(result.summary.orders)],['待核对异常',num(result.summary.exceptions)],['已到账净额',money(result.summary.paidCents)],['已记录退款',money(result.summary.refundCents)]].map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div><p class="admin-muted">核对订单状态、交易号和积分流水。汇总为全部订单；下表支持筛选。退款凭证仅记录已在线下完成的退款，不会向支付渠道转账。备注不会消除仍然存在的账目差异。</p>${table(['订单 / 用户','金额 / 积分','状态','流水核对','收款 / 退款交易号','核对备注','处理'],result.items.map(o=>`<tr><td>${esc(o.id)}<small>${name(o.userId)}<br>${date(o.createdAt)}</small></td><td>${money(o.amountCents)}<small>${num(o.points)} 积分</small></td><td>${status(o.status)}</td><td class="${o.issues.length?'admin-error':''}">${o.issues.length?o.issues.map(esc).join('<br>'):'一致'}<small>入账 ${num(o.credited)} / 扣回 ${num(o.reclaimed)}</small></td><td>${esc(o.paymentReference||'—')}<small>退款：${esc(o.refundReference||'—')}</small></td><td>${esc(o.reconciliationNote||'—')}<small>${date(o.reviewedAt)}${o.reviewedBy?'<br>'+name(o.reviewedBy):''}</small></td><td><button class="mg-button" data-review="${esc(o.id)}">核对 / 补充凭证</button></td></tr>`).join(''))}`;
  controls(c,['pending','paid','cancelled','refunded'],`<label>核对结果<select name="exceptions"><option value="">全部订单</option><option value="1" ${filter.exceptions==='1'?'selected':''}>仅异常</option></select></label>`);pagination(c,result);
  c.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>{const o=result.items.find(v=>v.id===b.dataset.review);modal('核对充值订单',`<p class="admin-muted">订单 ${esc(o.id)} · ${money(o.amountCents)}</p><label>退款交易号<input name="refundReference" maxlength="150" value="${esc(o.refundReference||'')}" ${o.status!=='refunded'?'readonly':''}></label><label>核对备注<textarea name="note" maxlength="500" required>${esc(o.reconciliationNote||'')}</textarea></label>`,v=>api('/api/admin/ops/reconcile/'+o.id,v),'保存核对记录');});
 }

 void render();
}

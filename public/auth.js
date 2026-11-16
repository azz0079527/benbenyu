// Existing generation jobs may finish before the server reloads the new routes.
const {connectManagement,openManagement,updateWallet}=await import('/management.js?v=model-matrix-20261112').catch(()=>({connectManagement(){},openManagement(){const toast=document.querySelector('#toast');if(toast){toast.textContent='用户管理更新中，当前图片任务完成后即可使用。';toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),3500);}},updateWallet(){}}));
const css=document.createElement('link');css.rel='stylesheet';css.href='/auth.css';document.head.append(css);
let account;
const isAdminPage=()=>document.body.classList.contains('admin-page');
export const currentAccount=()=>account;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function request(path,body){
  const res=await fetch('/api/auth/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const data=await res.json();if(!res.ok)throw Error(data.error||'请求失败，请稍后重试。');return data;
}
function fields(create=false){return `${create?'<label>显示名称<input name="name" autocomplete="name" maxlength="40" placeholder="如何称呼你"></label>':''}<label>账号<input name="username" autocomplete="username" required minlength="3" maxlength="32" pattern="[a-zA-Z0-9][a-zA-Z0-9_.\\-]{2,31}" placeholder="请输入账号" autocapitalize="none" spellcheck="false"></label><label>密码<span class="auth-password"><input name="password" type="password" autocomplete="${create?'new-password':'current-password'}" required ${create?'minlength="8"':''} maxlength="128" placeholder="${create?'设置至少 8 位密码':'请输入密码'}"><button type="button" data-password aria-label="显示密码">显示</button></span></label>${create?'<label>确认密码<input name="confirm" type="password" autocomplete="new-password" required minlength="8" maxlength="128" placeholder="再次输入密码"></label>':''}`;}
function bindPassword(root){root.querySelectorAll('[data-password]').forEach(b=>b.onclick=()=>{const input=b.previousElementSibling;const show=input.type==='password';input.type=show?'text':'password';b.textContent=show?'隐藏':'显示';b.setAttribute('aria-label',show?'隐藏密码':'显示密码');});}
export async function requireLogin(){
  let session;
  try{session=await request('session');}catch{document.querySelector('#app').innerHTML='<div class="loading">连接本地服务失败，请刷新重试。</div>';return new Promise(()=>{});}
  if(session.user){account=session.user;if(account.role==='admin'&&account.adminRole&&account.adminRole!=='super'&&!isAdminPage()){location.assign(account.adminEntry);return new Promise(()=>{});}return;}
  const setup=session.needsSetup;
  document.title=(isAdminPage()?'管理员登录':setup?'创建管理员':'登录')+' · Shelfie';
  document.querySelector('#app').className='auth-root';
  document.querySelector('#app').innerHTML=`<main class="auth-page"><header class="auth-nav"><a class="auth-brand" href="#home" aria-label="Shelfie 首页"><img src="/brand-icon.svg" alt=""><span>Shelfie <em>AI 商品图工坊</em></span></a><nav aria-label="创作功能"><a href="#clothing">智能摄影棚</a><a class="active" href="#sets">商品图生成</a><a href="#aplus">详情图</a><a href="#history">套图记录</a></nav><a class="auth-nav-login" href="#auth-login">登录 <span aria-hidden="true">↗</span></a></header><div class="auth-stage"><section class="auth-story" aria-label="AI 商品摄影棚展示"><img class="auth-studio-image" src="/auth-product.svg" alt="商品摄影棚与商品图创作界面，展示背景切换、调光影、生成详情图和导出套图"></section><section class="auth-panel"><div class="auth-form-wrap"><h1>${setup?'开启你的创作空间':'进入 AI 智能摄影棚'}</h1><p class="auth-subtitle">${setup?'创建管理员账号，开启商品视觉创作':'上传商品，创作你的商品图片资产'}</p><form class="auth-form" id="auth-login" method="post">${fields(setup)}${setup?'<p class="auth-hint">管理员登录后，可在账号中创建其他用户。</p>':'<div class="auth-options"><label><input name="remember" type="checkbox">7 天内保持登录</label><button type="button" id="auth-help">忘记密码？</button></div>'}<p class="auth-error" role="alert" aria-live="polite"></p><button class="auth-submit" type="submit">${setup?'创建管理员并进入':'进入工作台'}<span aria-hidden="true">↗</span></button></form>${setup?'':'<p class="auth-register">还没有账号？<span>联系管理员创建</span></p>'}<div class="auth-card-note">商品套图<span>·</span>A+ 详情图<span>·</span>服装商拍</div></div></section><footer class="auth-footer"><span>© ${new Date().getFullYear()} Shelfie</span><span>让商品，被看见。</span></footer></div></main>`;
  const form=document.querySelector('#auth-login');bindPassword(form);if(isAdminPage()){document.querySelector('.auth-form-wrap h1,.auth-form-wrap h2').textContent=setup?'创建后台管理员':'管理员登录';document.querySelector('.auth-subtitle').textContent='登录 Shelfie 运营管理后台。';}
  document.querySelector('#auth-help')?.addEventListener('click',()=>{form.querySelector('[role="alert"]').textContent='请联系本机系统管理员协助恢复账号。';});
  let registering=false;
  const registerLink=document.querySelector('.auth-register');
  if(!setup&&registerLink&&!isAdminPage()){
    const toggle=()=>{registerLink.innerHTML=registering?'已有账号？<button type="button" data-auth-toggle>立即登录</button>':'还没有账号？<button type="button" data-auth-toggle>注册账号</button>';registerLink.querySelector('button').onclick=()=>{
      const username=form.elements.username?.value||'';registering=!registering;
      form.innerHTML=fields(registering)+(registering?'<p class="auth-hint">注册即创建普通用户账号，初始积分为 0。</p>':'<div class="auth-options"><label><input name="remember" type="checkbox">7 天内保持登录</label><button type="button" id="auth-help">忘记密码？</button></div>')+'<p class="auth-error" role="alert" aria-live="polite"></p><button class="auth-submit" type="submit">'+(registering?'注册并进入':'进入工作台')+'<span aria-hidden="true">↗</span></button>';
      form.elements.username.value=username;bindPassword(form);
      document.querySelector('.auth-form-wrap h1,.auth-form-wrap h2').textContent=registering?'创建你的账号':'进入 AI 智能摄影棚';
      document.querySelector('.auth-subtitle').textContent=registering?'注册后即可开始创作，积分可在账号中充值。':'上传商品，创作你的商品图片资产';
      document.title=(registering?'注册账号':'登录')+' · Shelfie';
      form.querySelector('#auth-help')?.addEventListener('click',()=>{form.querySelector('[role=alert]').textContent='请联系管理员协助恢复账号。';});
      toggle();form.elements[registering?'name':'username'].focus();
    };};toggle();
  }
  return new Promise(resolve=>{form.onsubmit=async e=>{
    e.preventDefault();const data=Object.fromEntries(new FormData(form));data.remember=form.elements.remember?.checked===true;
    const error=form.querySelector('[role="alert"]'),submit=form.querySelector('[type="submit"]');error.textContent='';
    if((setup||registering)&&data.password!==data.confirm){error.textContent='两次输入的密码不一致。';return;}
    submit.disabled=true;submit.textContent=setup?'正在创建…':registering?'正在注册…':'正在登录…';
    const toggle=registerLink?.querySelector('button');if(toggle)toggle.disabled=true;
    try{account=(await request(setup?'setup':registering?'register':'login',data)).user;document.title='Shelfie · 让商品被看见';if(account.role==='admin'&&account.adminRole&&account.adminRole!=='super'&&!isAdminPage()){location.assign(account.adminEntry);return;}resolve();}
    catch(e){error.textContent=e.message;submit.disabled=false;submit.textContent=setup?'创建管理员并进入 ↗':registering?'注册并进入 ↗':'进入工作台 ↗';if(toggle)toggle.disabled=false;}
  };});
}
export function connectAccount(){
  globalThis.ShelfieServices?.update({account:{name:account.name}});
  connectManagement(account);
  // Keep the account action separate from the existing service integrations.
  document.addEventListener('click',e=>{if(!e.target.closest('[data-service-action="account"]'))return;e.preventDefault();e.stopImmediatePropagation();openAccount();},true);
  const nativeFetch=window.fetch.bind(window);let redirecting=false;
  window.fetch=async(...args)=>{const response=await nativeFetch(...args);if(response.status===401&&!redirecting){redirecting=true;location.reload();}if(String(args[0]).startsWith('/api/state')||['POST','PUT','DELETE'].includes(args[1]?.method))void updateWallet();return response;};
}
async function openAccount(){
  const dialog=document.createElement('dialog');dialog.className='auth-account';
  dialog.innerHTML=`<button class="auth-close" aria-label="关闭账号面板">×</button><span class="auth-eyebrow">我的账号</span><h2>${esc(account.name)}</h2><p class="auth-subtitle">${esc(account.username)} · ${account.role==='admin'?'管理员':'用户'}</p><p class="auth-hint">素材与作品按账号隔离，模型服务由管理员统一配置。</p>${account.role==='admin'?`<a class="auth-submit" href="${esc(account.adminEntry)}">打开独立运营后台 →</a><div class="auth-user-heading"><h3>创建用户</h3><span>由管理员分配账号</span></div><form class="auth-form" id="auth-create-user">${fields(true)}<p class="auth-error" role="alert" aria-live="polite"></p><button class="auth-submit" type="submit">创建用户 <span>＋</span></button></form><div class="auth-user-list" aria-label="用户列表"></div>`:''}<button type="button" class="auth-logout">退出登录</button>`;
  document.body.append(dialog);dialog.querySelector('.auth-close').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();bindPassword(dialog);
  dialog.querySelector('.auth-logout').onclick=async()=>{try{await request('logout',{});location.reload();}catch(e){dialog.querySelector('.auth-subtitle').textContent=e.message;}};
  if(account.role!=='admin')return;
  const manage=document.createElement('button');manage.type='button';manage.className='auth-submit';manage.style.cssText='width:100%;margin-top:20px';manage.textContent='用户管理 · 操作与积分 →';manage.onclick=()=>{dialog.close();void openManagement();};dialog.querySelector('.auth-hint').after(manage);
  const list=dialog.querySelector('.auth-user-list');
  async function refreshUsers(){const {users}=await request('users');list.innerHTML=`<h3>已有用户 <small>${users.length}</small></h3>`+users.map(u=>`<div><span>${esc(u.name)}<small>${esc(u.username)}</small></span><span>${u.role==='admin'?'管理员':'用户'}</span></div>`).join('');}
  try{await refreshUsers();}catch(e){list.textContent=e.message;}
  const form=dialog.querySelector('form');form.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form)),error=form.querySelector('[role="alert"]'),submit=form.querySelector('[type="submit"]');error.textContent='';if(data.password!==data.confirm){error.textContent='两次输入的密码不一致。';return;}submit.disabled=true;try{await request('users',data);form.reset();await refreshUsers();error.style.color='#365d39';error.textContent='用户已创建，可使用新账号登录。';}catch(e){error.style.color='';error.textContent=e.message;}finally{submit.disabled=false;}};
}

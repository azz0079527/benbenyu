import { requireLogin, connectAccount, currentAccount } from '/auth.js';
import {setPageRefreshPreparation} from '/page-update.js';
function startupFailed(error){
 console.error('拾光工作区启动失败',error);
 delete globalThis.ShelfieInitialSets;
 const loading=document.querySelector('#app > .loading');
 if(!loading)return;
 loading.textContent='工作区加载失败，请刷新重试。若仍未恢复，请检查本地服务是否已更新。';
 const retry=document.createElement('button');
 retry.type='button';
 retry.textContent='重新加载';
 retry.addEventListener('click',()=>location.reload());
 loading.append(' ',retry);
}

async function start(){
await requireLogin();
document.body.dataset.accountRole=currentAccount().role;
// Keep literal imports so the server can version each dependency.
const loaders=new Map([
 ['replica',()=>import('/replica.js')],
 ['clothing',()=>Promise.all([import('/talent.js'),import('/clothing.js')])],
 ['smart',()=>import('/smart.js')],
 ['anyedit',()=>import('/anyedit.js')],
 ['retouch',()=>import('/retouch.js')],
 ['whitebg',()=>import('/whitebg.js')],
 ['aiediting',()=>import('/aiediting.js')]
]);
const pendingModules=new Map();
globalThis.ShelfieLoadWorkspace=(kind,context)=>{
 const key=['highlights','closeup'].includes(kind)?'whitebg':kind;
 const load=loaders.get(key);
 if(!load)return;
 if(!pendingModules.has(key)){
  const pending=load().then(()=>{
   if(key==='clothing')globalThis.ShelfieClothing.bind(context());
   if(key==='replica')globalThis.ShelfieReplica.bind(context());
  }).catch(error=>{
   pendingModules.delete(key);
   throw new Error('工作区加载失败，请保存当前内容后刷新重试。',{cause:error});
  });
  pendingModules.set(key,pending);
 }
 return pendingModules.get(key);
};
const shop=import('/shop.js');
// Only overlap a read after authentication. Consume it once on the same route.
const initialHash=location.hash;
if(/^#sets(?:\/[a-zA-Z0-9_-]{1,100})?$/.test(initialHash)){
 const url='/api/state?setsPage=1&setsSpace=&setsExamples=0';
 const id=initialHash.split('/')[1];
 const headers={'X-State-View':'workspace','X-Project-View':'summary'};
 if(id)headers['X-Active-Project']=id;
 const pending=fetch(url,{headers}).catch(()=>null);
 globalThis.ShelfieInitialSets=(path,actual)=>{
  if(location.hash!==initialHash||path!==url||actual['X-State-Revision']||
    actual['X-State-View']!=='workspace'||actual['X-Project-View']!=='summary'||
    actual['X-Active-Project']!==id||actual['X-Workspace-Kind'])return null;
  return pending;
 };
}
const {connectShop}=await shop;
const labRoute=()=>location.hash.split('/')[0]==='#sets-lab';
// A module switch only mounts a workspace; it never saves the departing draft.
let appModule,labModule,showingLab=labRoute(),switchQueue=Promise.resolve(),pendingSwitches=0;
setPageRefreshPreparation(async()=>{
 await switchQueue;
 if(showingLab)await labModule?.saveBeforePageRefresh();
 else await appModule?.saveBeforePageRefresh();
});
async function switchWorkspace(){
 const nextLab=labRoute();
 if(nextLab===showingLab&&!nextLab)return;
 if(nextLab){appModule?.suspendWorkspace();labModule??=await import('/sets-lab.js');await labModule.mountWorkspace();}
 else {labModule?.suspendWorkspace();if(!appModule)appModule=await import('/app.js');await appModule.resumeWorkspace();}
 showingLab=nextLab;
}
window.addEventListener('hashchange',()=>{
 if(labRoute()===showingLab&&!showingLab&&!globalThis.ShelfieWorkspaceSwitching)return;
 pendingSwitches++;globalThis.ShelfieWorkspaceSwitching=true;
 switchQueue=switchQueue.then(switchWorkspace).catch(error=>console.error('工作区切换失败',error)).finally(()=>{globalThis.ShelfieWorkspaceSwitching=--pendingSwitches>0;});
});
// Initialize the shared shell/services once even for a direct lab URL.
appModule=await import('/app.js');
delete globalThis.ShelfieInitialSets;
if(showingLab){appModule.suspendWorkspace();labModule=await import('/sets-lab.js');await labModule.mountWorkspace();}
connectAccount();
connectShop();
const {connectPlanCosts}=await import('/plan-cost.js');
const planCostCss=document.createElement('link');planCostCss.rel='stylesheet';planCostCss.href='/plan-cost.css';document.head.append(planCostCss);
connectPlanCosts(()=>globalThis.ShelfiePlanDraft?.());

}

await start().catch(startupFailed);

function mountBackToTop() {
 const app = document.querySelector('#app');
 const page = document.scrollingElement;
 const button = document.createElement('button');
 button.type = 'button';
 button.className = 'workspace-back-to-top';
 button.hidden = true;
 button.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4m-6 6 6-6 6 6"/></svg><span>回到顶部</span>';
 document.body.append(button);

 const previousTop = new WeakMap();
 let pane = null;

 function target() {
  if (pane?.isConnected && pane.getClientRects().length && pane.scrollTop > 0) return pane;
  return page;
 }

 function syncButton() {
  button.hidden = target().scrollTop < 160;
  if (button.hidden) return;

  // Measure the fixed position before translation, so scrolling back restores it.
  const top = button.offsetTop;
  let lift = 0;
  for (const controls of app.querySelectorAll('#project-results .sets-pager > div')) {
   const rect = controls.getBoundingClientRect();
   if (rect.right <= button.offsetLeft || rect.bottom <= top) continue;
   lift = Math.max(lift, top + button.offsetHeight + 12 - rect.top);
  }
  button.style.translate = lift ? `0 -${lift}px` : '';
 }

 document.addEventListener('scroll', event => {
  const el = event.target;
  if (el === document) {
   if (page.scrollTop !== (previousTop.get(page) ?? 0)) pane = null;
   previousTop.set(page, page.scrollTop);
  } else if (el instanceof HTMLElement && el.closest('#app main, #app > .main') && !el.closest('dialog, textarea, select, nav, [role="menu"], .plan-drawer')) {
   const top = el.scrollTop;
   if (top === (previousTop.get(el) ?? 0)) return;
   previousTop.set(el, top);
   if (top > 0 && /^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)) pane = el;
  } else return;
  syncButton();
 }, { capture: true, passive: true });

 button.addEventListener('click', event => {
  const scroller = target();
  if (event.detail === 0) {
   const focusTarget = scroller === page ? app.querySelector('main') : scroller;
   if (focusTarget) {
    if (!focusTarget.hasAttribute('tabindex')) focusTarget.tabIndex = -1;
    focusTarget.focus({ preventScroll: true });
   }
  }
  scroller.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
 });

 window.addEventListener('hashchange', () => { pane = null; syncButton(); });
 window.addEventListener('resize', syncButton);
 new MutationObserver(syncButton).observe(app, { childList: true });
 syncButton();
}

mountBackToTop();

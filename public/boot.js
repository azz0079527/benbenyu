import { requireLogin, connectAccount, currentAccount } from '/auth.js';
import {setPageRefreshPreparation} from '/page-update.js';
await requireLogin();
document.body.dataset.accountRole=currentAccount().role;
// Register independent workspaces concurrently before the first render.
await Promise.all([
 import('/replica.js').catch(() => { console.info('图像复刻模块将在服务更新后可用。'); }),
 import('/talent.js'), import('/clothing.js'), import('/smart.js'),
 import('/anyedit.js'), import('/retouch.js'), import('/whitebg.js'),
 import('/aiediting.js').catch(() => { console.info('AI 编辑模块尚未就绪，其余页面可正常使用。'); }),
 import('/shop.js')
]);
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
if(showingLab){appModule.suspendWorkspace();labModule=await import('/sets-lab.js');await labModule.mountWorkspace();}
connectAccount();
const {connectShop}=await import('/shop.js');connectShop();
const {connectPlanCosts}=await import('/plan-cost.js');
const planCostCss=document.createElement('link');planCostCss.rel='stylesheet';planCostCss.href='/plan-cost.css';document.head.append(planCostCss);
connectPlanCosts(()=>globalThis.ShelfiePlanDraft?.());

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

import { requireLogin, connectAccount, currentAccount } from '/auth.js';
await requireLogin();
document.body.dataset.accountRole=currentAccount().role;
// Older running servers can finish their current jobs before a backend restart.
try { await import('/replica.js'); } catch (error) { console.info('图像复刻模块将在服务更新后可用。'); }
import "/talent.js";
import "/clothing.js";
await import("/smart.js");
await import("/anyedit.js");
await import("/retouch.js");
await import("/whitebg.js");
try { await import("/aiediting.js"); } catch (error) { console.info("AI 编辑模块尚未就绪，其余页面可正常使用。"); }
await import("/shop.js");
const labRoute=()=>location.hash.split('/')[0]==='#sets-lab';
// A module switch only mounts a workspace; it never saves the departing draft.
let appModule,labModule,showingLab=labRoute(),switchQueue=Promise.resolve(),pendingSwitches=0;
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

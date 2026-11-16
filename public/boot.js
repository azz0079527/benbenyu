import { requireLogin, connectAccount, currentAccount } from '/auth.js';
await requireLogin();
document.body.dataset.accountRole=currentAccount().role;
// Older running servers can finish their current jobs before a backend restart.
try { await import('/replica.js'); } catch (error) { console.info('图像复刻模块将在服务更新后可用。'); }
import "/talent.js";
import "/clothing.js";
await import("/smart.js");
await import("/anyedit.js");
await import("/shop.js");
const labRoute=()=>location.hash.startsWith('#sets-lab');
const openedLab=labRoute();
window.addEventListener('hashchange',()=>{if(labRoute()!==openedLab)location.reload();});
if(openedLab)await import('/sets-lab.js');else await import('/app.js');
connectAccount();
const {connectShop}=await import('/shop.js');connectShop();
const {connectPlanCosts}=await import('/plan-cost.js');
const planCostCss=document.createElement('link');planCostCss.rel='stylesheet';planCostCss.href='/plan-cost.css';document.head.append(planCostCss);
connectPlanCosts(()=>globalThis.ShelfiePlanDraft?.());

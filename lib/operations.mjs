import {randomUUID} from 'node:crypto';
import {createMemberships} from './memberships.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const now=()=>new Date().toISOString();
export function createOperations(store,management){
 const memberships=createMemberships(store,management);management.setMemberships(memberships);
 const timer=setInterval(()=>{try{memberships.sync();for(const u of store.list('users'))management.wallet(u.id);}catch(error){console.error('会员定期发分检查失败：',error.message);}},60000);timer.unref();
 const validInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const packages=()=>store.list('creditPackages').sort((a,b)=>a.amountCents-b.amountCents);
 const safeTask=(j,kind)=>{const r=j.billingReservationId?store.get('pointReservations',j.billingReservationId):null;return {id:j.id,kind,userId:j.userId,title:j.title||j.name||'未命名任务',status:j.status,error:[j.error,j.failure?.code?'错误码：'+j.failure.code:'',j.failure?.requestId?'请求编号：'+j.failure.requestId:''].filter(Boolean).join(' · '),failure:j.failure||null,createdAt:j.createdAt,model:j.model||'',projectId:j.projectId,points:r?.cost||0,billingStatus:r?.status||'untracked',reservedPoints:r?.status==='reserved'?r.cost:0,updatedAt:j.updatedAt||j.createdAt};};
 const tasks=()=>['jobs','talentJobs'].flatMap(kind=>store.list(kind).map(j=>({...safeTask(j,kind),taskType:'image'}))).concat(management.textTasks());
 function reconciliation(url){
  const rows=store.list('orders').map(o=>{
   const credits=store.list('pointLedger').filter(e=>e.orderId===o.id&&e.type==='adjust');
   const credited=credits.filter(e=>e.amount>0).reduce((n,e)=>n+e.amount,0),reclaimed=-credits.filter(e=>e.amount<0).reduce((n,e)=>n+e.amount,0);
   const issues=[];
   const expected=o.kind==='membership'?o.bonusPoints+store.list('membershipGrants').filter(g=>g.orderId===o.id&&g.status==='granted').reduce((s,g)=>s+g.points,0):o.points;
   if(['paid','refunded'].includes(o.status)&&credited!==expected)issues.push('到账积分不一致');
   if(o.status==='refunded'&&reclaimed!==(o.reclaimedPoints??o.points))issues.push('退款扣回不一致');
   if(o.status==='paid'&&reclaimed!==0)issues.push('存在异常扣回');
   if(['pending','cancelled'].includes(o.status)&&(credited||reclaimed))issues.push('未到账订单存在积分流水');
   if(['paid','refunded'].includes(o.status)&&!o.paymentReference)issues.push('缺少收款交易号');
   if(o.paymentReference&&store.list('orders').some(v=>v.id!==o.id&&v.paymentReference===o.paymentReference))issues.push('收款交易号重复');
   if(o.status==='refunded'&&!o.refundReference)issues.push('待补退款凭证');
   return {...o,credited,reclaimed,issues,checkStatus:issues.length?'异常':'一致'};
  });
  return {...list(rows.filter(v=>url.searchParams.get('exceptions')!=='1'||v.issues.length),url),summary:{orders:rows.length,exceptions:rows.filter(v=>v.issues.length).length,paidCents:rows.filter(v=>v.status==='paid').reduce((n,v)=>n+v.amountCents,0),refundCents:rows.filter(v=>v.status==='refunded').reduce((n,v)=>n+v.amountCents,0)}};
 }
 function financial(url){
  const from=url.searchParams.get('from')||'',to=url.searchParams.get('to')||'',userId=url.searchParams.get('userId');
  const start=from?new Date(from+'T00:00:00+08:00').toISOString():'',end=to?new Date(to+'T23:59:59.999+08:00').toISOString():'';
  const within=v=>(!start||v.createdAt>=start)&&(!end||v.createdAt<=end)&&(!userId||v.userId===userId);
  const orders=store.list('orders').filter(within),reservations=store.list('pointReservations').filter(within),tasks=[...store.list('jobs'),...store.list('talentJobs'),...management.textTasks()].filter(within);
  const byModel=new Map();for(const r of reservations){const key=r.pricing?.model||'未记录';if(!byModel.has(key))byModel.set(key,{model:key,calls:0,consumed:0,refunded:0});const row=byModel.get(key);row.calls++;if(r.status==='consumed')row.consumed+=r.cost;if(r.status==='refunded')row.refunded+=r.cost;}
  return {users:store.list('users').length,disabled:store.list('users').filter(u=>u.disabled).length,revenueCents:orders.filter(o=>o.status==='paid').reduce((n,o)=>n+o.amountCents,0),refundedCents:orders.filter(o=>o.status==='refunded').reduce((n,o)=>n+o.amountCents,0),pendingOrders:orders.filter(o=>o.status==='pending').length,consumed:reservations.filter(r=>r.status==='consumed').reduce((n,r)=>n+r.cost,0),refundedPoints:reservations.filter(r=>r.status==='refunded').reduce((n,r)=>n+r.cost,0),tasks:tasks.length,failed:tasks.filter(j=>j.status==='failed').length,active:tasks.filter(j=>['queued','running'].includes(j.status)).length,byModel:[...byModel.values()],costAvailable:false};
 }
 function list(items,url){const userId=url.searchParams.get('userId'),status=url.searchParams.get('status'),q=(url.searchParams.get('q')||'').toLowerCase(),from=url.searchParams.get('from'),to=url.searchParams.get('to');const filtered=items.filter(v=>(!userId||v.userId===userId)&&(!status||v.status===status)&&(!q||[v.id,v.title,v.error,v.packageName,v.planName,v.paymentReference].join(' ').toLowerCase().includes(q))&&(!from||v.createdAt>=from)&&(!to||v.createdAt<=to+'T23:59:59.999Z')).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));const page=Math.max(1,Number(url.searchParams.get('page'))||1);return {items:filtered.slice((page-1)*25,page*25),total:filtered.length,page,pageSize:25};}
 return {async handle(req,res,body,json){
  const url=new URL(req.url,'http://localhost'),p=url.pathname;
  if(!/^\/api\/(admin\/ops|account\/(shop|orders|membership))/.test(p))return false;
  const user=req.actor;if(!user)fail(401,'请先登录。');const admin=p.startsWith('/api/admin/');if(admin&&user.role!=='admin')fail(403,'只有管理员可以访问运营后台。');
  if(admin&&await management.costs.handle(req,res,body,json))return true;
  if(req.method==='GET'&&p==='/api/account/shop'){json(res,200,{packages:packages().filter(v=>v.enabled),membershipPlans:memberships.plans().filter(v=>v.enabled),paymentMode:'manual',paymentInstructions:store.get('operationSettings','shop')?.instructions||'请联系管理员完成付款，付款时注明订单号。管理员核实到账后发放积分。'});return true;}
  if(req.method==='GET'&&p==='/api/account/membership'){json(res,200,memberships.summary(user.id));return true;}
  if(req.method==='GET'&&p==='/api/admin/ops/membership-plans'){json(res,200,{membershipPlans:memberships.plans()});return true;}
  if(req.method==='POST'&&p==='/api/admin/ops/membership-plans'){json(res,200,memberships.savePlan(await body(req),user.id));return true;}
  if(req.method==='GET'&&p==='/api/admin/ops/memberships'){
   memberships.sync();json(res,200,list(store.list('memberships').map(s=>({...s,createdAt:s.createdAt,status:s.status==='refunded'?'refunded':s.expiresAt<=now()?'expired':s.startsAt>now()?'scheduled':'active'})),url));return true;
  }
  if(req.method==='GET'&&p==='/api/admin/ops/dashboard'){json(res,200,financial(url));return true;}
  if(req.method==='GET'&&p==='/api/admin/ops/tasks'){json(res,200,list(tasks().filter(t=>(!url.searchParams.get('taskType')||t.taskType===url.searchParams.get('taskType'))&&(url.searchParams.get('exceptions')!=='1'||t.status==='failed'||t.billingStatus==='reserved'&&Date.now()-Date.parse(t.updatedAt)>30*60000)),url));return true;}
  if(req.method==='GET'&&p==='/api/admin/ops/reconcile'){json(res,200,reconciliation(url));return true;}
  const recover=p.match(/^\/api\/admin\/ops\/tasks\/(jobs|talentJobs)\/([^/]+)\/release$/);
  if(req.method==='POST'&&recover){
   const b=await body(req);if(typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>150)fail(400,'请填写处理原因，最多 150 字。');
   management.atomic(()=>{const j=store.get(recover[1],recover[2]);if(!j)fail(404,'任务不存在。');if(j.status!=='failed')fail(409,'只有已失败任务可以补退预扣积分，执行中的任务不能手动结算。');const r=j.billingReservationId?store.get('pointReservations',j.billingReservationId):null;if(!r)fail(409,'此任务未记录积分预扣，无需补退。');if(r.userId!==j.userId||!r.reference?.startsWith(recover[1]+':'+j.id+':'))fail(409,'任务与积分流水不匹配，请先核对。');if(r.status==='consumed')fail(409,'该笔积分已结算，无法补退预扣。');management.settle(r.id,false);management.audit(user.id,'补退失败任务预扣积分',{status:'success',resourceId:j.id,resourceName:b.reason.trim()});});json(res,200,{ok:true});return true;
  }
  const review=p.match(/^\/api\/admin\/ops\/reconcile\/([^/]+)$/);
  if(req.method==='POST'&&review){const b=await body(req);if(typeof b.note!=='string'||!b.note.trim()||b.note.length>500||typeof b.refundReference!=='string'||b.refundReference.length>150)fail(400,'请填写核对备注（最多 500 字），凭证号最多 150 字。');management.atomic(()=>{const o=store.get('orders',review[1]);if(!o)fail(404,'订单不存在。');if(b.refundReference&&o.status!=='refunded')fail(409,'仅已退款订单可以补充退款凭证。');if(b.refundReference&&store.list('orders').some(v=>v.id!==o.id&&v.refundReference===b.refundReference.trim()))fail(409,'退款凭证号已用于其他订单。');store.put('orders',{...o,reconciliationNote:b.note.trim(),reviewedAt:now(),reviewedBy:user.id,...(b.refundReference?{refundReference:b.refundReference.trim()}:{}),updatedAt:now()});management.audit(user.id,'核对充值订单',{status:'success',resourceId:o.id,resourceName:b.note.trim()});});json(res,200,{ok:true});return true;}
  if(req.method==='GET'&&p==='/api/admin/ops/packages'){json(res,200,{packages:packages(),instructions:store.get('operationSettings','shop')?.instructions||''});return true;}
  if(req.method==='POST'&&p==='/api/admin/ops/packages'){
   const b=await body(req);if(!String(b.name||'').trim()||String(b.name).length>60||!validInt(b.amountCents,1,100000000)||!validInt(b.points,1,1000000000)||typeof b.enabled!=='boolean')fail(400,'请输入套餐名称、有效金额与积分。');
   if(b.id&&!store.get('creditPackages',b.id))fail(404,'套餐不存在。');if(!b.id&&packages().length>=100)fail(400,'最多保存 100 个套餐。');
   const value={id:b.id||randomUUID(),name:b.name.trim(),amountCents:b.amountCents,points:b.points,enabled:b.enabled,updatedAt:now()};store.put('creditPackages',value);management.audit(user.id,'保存积分套餐',{status:'success',resourceName:value.name});json(res,200,value);return true;
  }
  if(req.method==='POST'&&p==='/api/admin/ops/shop'){
   const b=await body(req);if(typeof b.instructions!=='string'||b.instructions.length>2000)fail(400,'收款说明最多 2000 字。');store.put('operationSettings',{id:'shop',instructions:b.instructions.trim()});management.audit(user.id,'修改收款说明',{status:'success'});json(res,200,{ok:true});return true;
  }
  if(req.method==='GET'&&(p==='/api/admin/ops/orders'||p==='/api/account/orders')){json(res,200,list(store.list('orders').filter(o=>admin||o.userId===user.id),url));return true;}
  const refundPreview=p.match(/^\/api\/admin\/ops\/orders\/([^/]+)\/refund-preview$/);
  if(req.method==='GET'&&refundPreview){const order=store.get('orders',refundPreview[1]);if(!order)fail(404,'订单不存在。');try{
   if(order.status!=='paid')fail(409,'只有已到账订单可以退款。');
   const points=order.kind==='membership'?memberships.refundPreview(order).points:order.points;
   if(management.wallet(order.userId).balance<points)fail(409,'用户积分不足，请先人工核对。');
   json(res,200,{eligible:true,amountCents:order.amountCents,points});
  }catch(error){if(error.status!==409)throw error;json(res,200,{eligible:false,reason:error.message});}return true;}
  if(req.method==='POST'&&p==='/api/account/orders'){
   const b=await body(req);if(typeof b.requestId!=='string'||!/^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'订单请求无效。');
   const order=management.atomic(()=>{
    if(b.packageId&&b.membershipPlanId)fail(400,'请只选择一种套餐。');
    const old=store.list('orders').find(o=>o.userId===user.id&&o.requestId===b.requestId);if(old){if((old.kind||'points')!==(b.membershipPlanId?'membership':'points')||old.packageId!==(b.membershipPlanId||b.packageId)||old.kind==='membership'&&old.cycle!==b.cycle)fail(409,'重复订单参数不一致。');return old;}
    let details;
    if(b.membershipPlanId)details=memberships.orderDetails(user.id,b);
    else {const pack=store.get('creditPackages',b.packageId);if(!pack?.enabled)fail(400,'套餐已下架，请刷新。');
     if(b.expectedAmountCents!==undefined&&b.expectedAmountCents!==pack.amountCents||b.expectedPoints!==undefined&&b.expectedPoints!==pack.points)fail(409,'套餐金额或积分已更新，请关闭弹窗后重新选择套餐。');
     details={kind:'points',packageId:pack.id,packageName:pack.name,amountCents:pack.amountCents,points:pack.points};
    }
    if(store.list('orders').filter(o=>o.userId===user.id&&o.status==='pending').length>=5)fail(400,'最多保留 5 个待付款订单，请先取消不需要的订单。');
    return store.put('orders',{id:randomUUID(),userId:user.id,requestId:b.requestId,...details,status:'pending',channel:'manual',createdAt:now()});
   });json(res,201,order);return true;
  }
  const action=p.match(/^\/api\/(admin\/ops|account)\/orders\/([^/]+)\/(pay|refund|cancel)$/);
  if(req.method==='POST'&&action){
   const b=await body(req),reason=String(b.reason||'').trim();
   const order=management.atomic(()=>{
    const old=store.get('orders',action[2]);if(!old||!admin&&old.userId!==user.id)fail(404,'订单不存在。');
    const verb=action[3];if(verb!=='cancel'&&!admin)fail(403,'只有管理员可以确认到账和退款。');
    if(verb==='cancel'){if(old.status==='cancelled')return old;if(old.status!=='pending')fail(409,'只能取消待付款订单。');return store.put('orders',{...old,status:'cancelled',updatedAt:now()});}
    if(!reason||reason.length>150)fail(400,'请填写 1–150 字的核对说明。');
    if(verb==='pay'){
     const reference=String(b.paymentReference||'').trim();if(!reference||reference.length>150)fail(400,'请填写实际收款交易号。');
     if(old.status==='paid'){if(old.paymentReference!==reference)fail(409,'订单已确认，请核对原交易号。');return old;}
     if(old.status!=='pending')fail(409,'订单状态不允许确认到账。');
     if(store.list('orders').some(o=>o.paymentReference===reference))fail(409,'该收款交易号已用于其他订单。');
     let activated={},entry;
     if(old.kind==='membership'){const sub=memberships.activate(old,user.id);activated={membershipId:sub.id,startsAt:sub.startsAt,expiresAt:sub.expiresAt};}
     else entry=management.ledger(old.userId,'adjust',old.points,0,'充值到账 · '+old.packageName,{operatorId:user.id,orderId:old.id});
     return store.put('orders',{...old,...activated,status:'paid',paymentReference:reference,paidAt:now(),operatorId:user.id,reason,ledgerId:entry?.id||null,updatedAt:now()});
    }
    if(old.status==='refunded')return old;if(old.status!=='paid')fail(409,'只能退回已到账订单。');
    let reclaimedPoints=old.points;
    if(old.kind==='membership')reclaimedPoints=memberships.refund(old,user.id);
    else management.ledger(old.userId,'adjust',-old.points,0,'充值退款扣回 · '+old.packageName,{operatorId:user.id,orderId:old.id});
    const refundReference=String(b.refundReference||'').trim();if(refundReference.length>150)fail(400,'退款交易号最多 150 字。');if(refundReference&&store.list('orders').some(o=>o.id!==old.id&&o.refundReference===refundReference))fail(409,'该退款交易号已用于其他订单。');
    return store.put('orders',{...old,status:'refunded',reclaimedPoints,refundedAt:now(),refundReason:reason,refundReference,refundOperatorId:user.id,updatedAt:now()});
   });management.audit(user.id,'处理充值订单',{status:'success',resourceId:order.id,resourceName:reason||'取消订单'});json(res,200,order);return true;
  }
  fail(404,'运营接口不存在。');
 }};
}

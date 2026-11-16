import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const integer=(n,min=0,max=1e9)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
// Monthly anniversaries use Beijing time, clamping Jan 31 to the last day in February.
export function addMembershipMonths(value,months){
 const source=new Date(Date.parse(value)+8*3600000),day=source.getUTCDate();
 source.setUTCDate(1);source.setUTCMonth(source.getUTCMonth()+months);
 const last=new Date(Date.UTC(source.getUTCFullYear(),source.getUTCMonth()+1,0)).getUTCDate();source.setUTCDate(Math.min(day,last));
 return new Date(source.getTime()-8*3600000).toISOString();
}
export function createMemberships(raw,management,clock=()=>new Date()){
 const now=()=>clock().toISOString();let syncing=false;
 const plans=()=>raw.list('membershipPlans').sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name));
 function savePlan(b,operatorId){return management.atomic(()=>{
  if(typeof b.name!=='string'||!b.name.trim()||b.name.length>60||typeof b.tag!=='string'||b.tag.length>20||typeof b.enabled!=='boolean'||typeof b.recommended!=='boolean'||!integer(b.sortOrder,0,10000)||!b.cycles||typeof b.cycles!=='object'||Array.isArray(b.cycles))fail(400,'请填写有效套餐名称、标签、排序和周期。');
  const old=b.id?raw.get('membershipPlans',b.id):null;if(b.id&&!old)fail(404,'会员套餐不存在。');if(b.revision!==(old?.revision||0))fail(409,'套餐已修改，请刷新后重试。');if(!old&&plans().length>=100)fail(400,'最多保存 100 个会员套餐。');
  const cycles={};for(const [key,c] of Object.entries(b.cycles)){
   if(!['monthly','annual'].includes(key)||!c||!integer(c.amountCents,1,1e8)||!integer(c.originalAmountCents,c.amountCents,1e8)||!integer(c.monthlyPoints,1)||!integer(c.bonusPoints)||![1,2].includes(c.creditValidityMonths))fail(400,'请检查周期售价、原价、每月积分、永久赠分和积分有效期。');
   cycles[key]={amountCents:c.amountCents,originalAmountCents:c.originalAmountCents,monthlyPoints:c.monthlyPoints,bonusPoints:c.bonusPoints,creditValidityMonths:c.creditValidityMonths,membershipMonths:key==='annual'?12:1,benefits:[`每月发放 ${c.monthlyPoints.toLocaleString('zh-CN')} 积分`,c.creditValidityMonths===2?'每期积分可结转一个月':'每期积分在下个月周年日到期',...(c.bonusPoints?[`额外赠送 ${c.bonusPoints.toLocaleString('zh-CN')} 永久积分`]:[])]};
  }
  if(!Object.keys(cycles).length)fail(400,'请至少启用一种购买周期。');
  const value={id:old?.id||randomUUID(),name:b.name.trim(),tag:b.tag.trim(),recommended:b.recommended,enabled:b.enabled,sortOrder:b.sortOrder,cycles,revision:(old?.revision||0)+1,updatedAt:now(),operatorId};raw.put('membershipPlans',value);management.audit(operatorId,'保存会员套餐',{status:'success',resourceId:value.id,resourceName:value.name});return value;
 });}
 function sync(userId){if(syncing)return;syncing=true;try{management.atomic(()=>{
  for(const sub of raw.list('memberships').filter(s=>(!userId||s.userId===userId)&&s.status==='paid')){
   for(let index=0;index<sub.membershipMonths;index++){
    const grantAt=addMembershipMonths(sub.startsAt,index);if(grantAt>now())break;
    const id=sub.id+':'+index;if(raw.get('membershipGrants',id))continue;
    const expiresAt=addMembershipMonths(sub.startsAt,index+sub.creditValidityMonths);
    const grant={id,subscriptionId:sub.id,orderId:sub.orderId,userId:sub.userId,index,points:sub.monthlyPoints,grantAt,expiresAt,createdAt:now()};
    if(expiresAt<=now())raw.put('membershipGrants',{...grant,status:'expired-unclaimed'});
    else {const entry=management.ledger(sub.userId,'adjust',sub.monthlyPoints,0,'会员每月积分 · '+sub.planName,{bucket:'membership',expiresAt,orderId:sub.orderId,subscriptionId:sub.id,grantId:id});raw.put('membershipGrants',{...grant,status:'granted',ledgerId:entry.id});}
   }
  }
 });}finally{syncing=false;}}
 function summary(userId){sync(userId);const all=raw.list('memberships').filter(s=>s.userId===userId&&s.status==='paid'&&s.expiresAt>now()).sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
  const current=all.find(s=>s.startsAt<=now())||all[0];if(!current)return {status:'inactive',planId:null,planName:null,cycle:null,startsAt:null,expiresAt:null,nextGrantAt:null,monthlyPoints:0,bonusPoints:0,creditValidityMonths:null,scheduled:[]};
  let nextGrantAt=null;for(let index=0;index<current.membershipMonths;index++){const at=addMembershipMonths(current.startsAt,index);if(at>now()){nextGrantAt=at;break;}}
  const scheduled=all.filter(s=>s.startsAt>now()).map(s=>({id:s.id,planId:s.planId,planName:s.planName,cycle:s.cycle,startsAt:s.startsAt,expiresAt:s.expiresAt}));
  if(!nextGrantAt&&scheduled.length)nextGrantAt=scheduled[0].startsAt;
  return {status:current.startsAt<=now()?'active':'scheduled',id:current.id,planId:current.planId,planName:current.planName,cycle:current.cycle,startsAt:current.startsAt,expiresAt:current.expiresAt,renewedUntil:all.at(-1).expiresAt,nextGrantAt,monthlyPoints:current.monthlyPoints,bonusPoints:current.bonusPoints,creditValidityMonths:current.creditValidityMonths,scheduled};
 }
 function orderDetails(userId,b){
  if(typeof b.membershipPlanId!=='string'||!['monthly','annual'].includes(b.cycle))fail(400,'请选择有效会员套餐和购买周期。');
  const plan=raw.get('membershipPlans',b.membershipPlanId),cycle=plan?.cycles?.[b.cycle];if(!plan?.enabled||!cycle)fail(400,'会员套餐或购买周期已下架，请刷新。');
  if(b.expectedAmountCents!==cycle.amountCents||b.expectedPoints!==cycle.monthlyPoints||b.expectedRevision!==plan.revision)fail(409,'会员套餐已更新，请重新选择并确认。');
  if(raw.list('memberships').some(s=>s.userId===userId&&s.status==='paid'&&s.expiresAt>now()&&s.planId!==plan.id))fail(409,'当前已有其他会员套餐，暂不支持跨套餐升级，请到期后购买。');
  return {kind:'membership',membershipPlanId:plan.id,packageId:plan.id,packageName:plan.name,planName:plan.name,cycle:b.cycle,...cycle,points:cycle.monthlyPoints+cycle.bonusPoints,planSnapshot:structuredClone(plan)};
 }
 function activate(order,operatorId){
  const existing=raw.get('memberships',order.id);if(existing)return existing;
  const all=raw.list('memberships').filter(s=>s.userId===order.userId&&s.status==='paid'&&s.expiresAt>now()).sort((a,b)=>a.expiresAt.localeCompare(b.expiresAt));
  if(all.some(s=>s.planId!==order.membershipPlanId))fail(409,'用户已有其他有效会员套餐，请先核对。');
  const startsAt=all.length?all.at(-1).expiresAt:now(),expiresAt=addMembershipMonths(startsAt,order.membershipMonths);
  const sub={id:order.id,orderId:order.id,userId:order.userId,planId:order.membershipPlanId,planName:order.planName,cycle:order.cycle,monthlyPoints:order.monthlyPoints,bonusPoints:order.bonusPoints,creditValidityMonths:order.creditValidityMonths,membershipMonths:order.membershipMonths,startsAt,expiresAt,status:'paid',createdAt:now()};raw.put('memberships',sub);
  if(order.bonusPoints)management.ledger(order.userId,'adjust',order.bonusPoints,0,'会员永久赠分 · '+order.planName,{bucket:'permanent',orderId:order.id,operatorId});
  sync(order.userId);return sub;
 }
 function refundPreview(order){sync(order.userId);management.wallet(order.userId);const sub=raw.get('memberships',order.id);if(!sub||sub.status!=='paid')fail(409,'会员状态异常，请先核对。');
  if(sub.expiresAt<=now())fail(409,'会员已到期，不支持全额自动退款。');
  if(raw.list('memberships').some(s=>s.userId===order.userId&&s.status==='paid'&&s.startsAt>=sub.expiresAt))fail(409,'存在后续续费，请从最后一笔续费开始退款。');
  const lots=management.buckets.lots(order.userId).filter(l=>l.orderId===order.id);
  if(lots.some(l=>l.spent||l.reserved||l.expired))fail(409,'该会员已有消费、预扣或过期积分，需要人工核对，不能全额自动退款。');
  return {points:lots.reduce((s,l)=>s+l.remaining,0),sub};
 }
 function refund(order,operatorId){const {points,sub}=refundPreview(order);if(points)management.ledger(order.userId,'adjust',-points,0,'会员退款扣回 · '+order.planName,{orderId:order.id,onlyOrderId:order.id,operatorId});
  raw.put('memberships',{...sub,status:'refunded',refundedAt:now()});return points;
 }
 return {plans,savePlan,sync,summary,orderDetails,activate,refund,refundPreview};
}

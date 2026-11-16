import {randomUUID} from 'node:crypto';
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
// Every grant retains its origin and expiry, including while a task holds points.
export function createPointBuckets(raw,clock=()=>new Date()){
 const timestamp=()=>clock().toISOString();
 const wallet=id=>raw.get('wallets',id)||{id,balance:0,reserved:0,totalSpent:0,totalGranted:0};
 const lots=id=>raw.list('pointLots').filter(l=>l.userId===id);
 function migrate(id){
  if(raw.get('pointBucketMigrations',id))return;
  const w=wallet(id);
  if(w.balance||w.reserved)raw.put('pointLots',{id:'legacy:'+id,userId:id,bucket:'permanent',remaining:w.balance,reserved:w.reserved,spent:0,expired:0,granted:w.balance+w.reserved,expiresAt:null,createdAt:timestamp()});
  raw.put('pointBucketMigrations',{id,createdAt:timestamp()});
 }
 function expire(id){
  migrate(id);let expired=0;
  for(const l of lots(id))if(l.remaining&&l.expiresAt&&l.expiresAt<=timestamp()){
   expired+=l.remaining;raw.put('pointLots',{...l,expired:(l.expired||0)+l.remaining,remaining:0});
  }
  if(expired){const w=wallet(id),next={...w,balance:w.balance-expired,totalExpired:(w.totalExpired||0)+expired};raw.put('wallets',next);raw.put('pointLedger',{id:randomUUID(),userId:id,type:'expire',amount:-expired,cost:0,reason:'会员积分到期',balanceAfter:next.balance,createdAt:timestamp()});}
 }
 function view(id){const w=wallet(id),all=lots(id);return {...w,membershipBalance:all.filter(l=>l.bucket==='membership').reduce((s,l)=>s+l.remaining,0),permanentBalance:all.filter(l=>l.bucket==='permanent').reduce((s,l)=>s+l.remaining,0),totalExpired:w.totalExpired||0};}
 function apply(id,type,amount,cost,extra={}){
  expire(id);const w=wallet(id),next={...w};let allocations=extra.allocations||[];
  if(type==='adjust'&&amount>0){
   if(extra.expiresAt&&extra.expiresAt<=timestamp())fail('积分发放有效期已结束。');
   raw.put('pointLots',{id:extra.lotId||randomUUID(),userId:id,bucket:extra.bucket||'permanent',remaining:amount,reserved:0,spent:0,expired:0,granted:amount,expiresAt:extra.expiresAt||null,orderId:extra.orderId||null,createdAt:timestamp()});next.balance+=amount;next.totalGranted+=amount;
  }
  if(type==='reserve'||type==='adjust'&&amount<0){
   const required=type==='reserve'?cost:-amount;if(w.balance<required)throw Object.assign(new Error(type==='reserve'?`积分不足：本次需要 ${required} 积分，可用 ${w.balance} 积分。`:'扣减数量不能超过用户可用积分。'),{status:type==='reserve'?402:400});
   let left=required;allocations=[];
   const ordered=lots(id).filter(l=>!extra.onlyOrderId||l.orderId===extra.onlyOrderId).sort((a,b)=>(a.expiresAt||'9999').localeCompare(b.expiresAt||'9999')||a.createdAt.localeCompare(b.createdAt));
   if(ordered.reduce((s,l)=>s+l.remaining,0)<required)fail('该订单可扣回积分不足，请先核对消费记录。');
   for(const l of ordered){const n=Math.min(left,l.remaining);if(!n)continue;raw.put('pointLots',{...l,remaining:l.remaining-n,reserved:l.reserved+(type==='reserve'?n:0),spent:l.spent+(type==='reserve'?0:n)});allocations.push({lotId:l.id,amount:n});left-=n;if(!left)break;}
   next.balance-=required;if(type==='reserve')next.reserved+=cost;
  }
  if(type==='consume'||type==='refund'){
   if(!allocations.length&&cost)allocations=[{lotId:'legacy:'+id,amount:cost}];
   if(allocations.reduce((s,a)=>s+a.amount,0)!==cost)fail('预扣积分分账不一致。');
   let returned=0,expired=0;
   for(const a of allocations){const l=raw.get('pointLots',a.lotId);if(!l||l.userId!==id||l.reserved<a.amount)fail('预扣积分来源不一致。');
    const invalid=l.expiresAt&&l.expiresAt<=timestamp();
    raw.put('pointLots',{...l,reserved:l.reserved-a.amount,remaining:l.remaining+(type==='refund'&&!invalid?a.amount:0),spent:l.spent+(type==='consume'?a.amount:0),expired:(l.expired||0)+(type==='refund'&&invalid?a.amount:0)});
    if(type==='refund'){if(invalid)expired+=a.amount;else returned+=a.amount;}
   }
   next.reserved-=cost;if(type==='consume')next.totalSpent+=cost;else {next.balance+=returned;next.totalExpired=(w.totalExpired||0)+expired;amount=returned;}
  }
  if(!Object.values(next).filter(v=>typeof v==='number').every(v=>Number.isSafeInteger(v)&&v>=0))fail('积分数量超出范围。');
  raw.put('wallets',next);return {next,allocations,amount};
 }
 return {expire,view,apply,lots};
}

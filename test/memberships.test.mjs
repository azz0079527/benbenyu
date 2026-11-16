import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
import {createMemberships,addMembershipMonths} from '../lib/memberships.mjs';
const basePlan={name:'专业版',tag:'推荐',enabled:true,recommended:true,sortOrder:0,revision:0,cycles:{monthly:{amountCents:3900,originalAmountCents:4900,monthlyPoints:100,bonusPoints:10,creditValidityMonths:1},annual:{amountCents:39900,originalAmountCents:49900,monthlyPoints:100,bonusPoints:20,creditValidityMonths:2}}};
async function fixture(fn){const dir=await mkdtemp(path.join(tmpdir(),'shelfie-membership-')),raw=openStore(dir);let at='2026-01-31T04:00:00.000Z';const clock=()=>new Date(at),m=createManagement(raw,new AsyncLocalStorage(),()=>({}),{clock}),s=createMemberships(raw,m,clock);m.setMemberships(s);const plan=s.savePlan(structuredClone(basePlan),'admin');const order=(id,cycle='annual',userId='u')=>({id,userId,...s.orderDetails(userId,{membershipPlanId:plan.id,cycle,expectedAmountCents:plan.cycles[cycle].amountCents,expectedPoints:100,expectedRevision:1})});try{await fn({raw,m,s,plan,order,setAt:v=>at=v});}finally{raw.close();await rm(dir,{recursive:true,force:true});}}
test('北京月周年边界、年付按月发放、离线补发、到期与单价快照',()=>fixture(async({raw,m,s,order,setAt})=>{
 assert.equal(addMembershipMonths('2026-01-30T17:00:00.000Z',1),'2026-02-27T17:00:00.000Z');
 assert.equal(addMembershipMonths('2024-01-31T04:00:00.000Z',1),'2024-02-29T04:00:00.000Z');
 const o=order('year');m.atomic(()=>s.activate(o,'admin'));assert.equal(m.wallet('u').balance,120);assert.equal(m.wallet('u').membershipBalance,100);assert.equal(m.wallet('u').permanentBalance,20);assert.equal(s.summary('u').nextGrantAt,'2026-02-28T04:00:00.000Z');
 s.sync('u');assert.equal(raw.list('membershipGrants').length,1);
 setAt('2026-05-01T04:00:00.000Z');let w=m.wallet('u');assert.equal(w.balance,220);assert.equal(w.membershipBalance,200);assert.equal(raw.list('membershipGrants').length,4);assert.equal(raw.list('membershipGrants').filter(g=>g.status==='expired-unclaimed').length,1);
 s.sync('u');assert.equal(m.wallet('u').balance,220);
 setAt('2027-03-01T04:00:00.000Z');w=m.wallet('u');assert.equal(w.balance,20);assert.equal(s.summary('u').status,'inactive');assert.equal(w.reserved,0);
}));
test('快到期积分优先预扣，过期后失败退回不复活，旧余额与预扣安全迁移',()=>fixture(async({raw,m,s,order,setAt})=>{
 raw.put('wallets',{id:'u',balance:50,reserved:0,totalSpent:0,totalGranted:50});
 m.atomic(()=>s.activate(order('month','monthly'),'admin'));
 raw.put('billingSettings',{id:'prices',values:{image_smart:80}});
 const r=m.reserve('u','image_smart','task');assert.equal(m.wallet('u').balance,80);assert.equal(m.wallet('u').membershipBalance,20);assert.equal(m.wallet('u').permanentBalance,60);
 setAt('2026-02-28T04:00:00.000Z');m.settle(r.id,false);let w=m.wallet('u');assert.equal(w.balance,60);assert.equal(w.reserved,0);assert.equal(w.totalExpired,100);m.settle(r.id,false);assert.equal(m.wallet('u').balance,60);
 raw.put('wallets',{id:'old',balance:20,reserved:10,totalSpent:0,totalGranted:30});raw.put('pointReservations',{id:'old-reservation',userId:'old',cost:10,status:'reserved',feature:'image_smart'});m.settle('old-reservation',false);assert.equal(m.wallet('old').balance,30);
}));
test('会员续费顺延、跨档拦截、退款撤销后续发放、已消费不允许全额退款',()=>fixture(async({raw,m,s,plan,order,setAt})=>{
 const first=order('first','monthly'),renewal=order('renewal','annual');m.atomic(()=>s.activate(first,'admin'));m.atomic(()=>s.activate(renewal,'admin'));assert.equal(s.summary('u').scheduled.length,1);assert.equal(raw.list('membershipGrants').length,1);assert.equal(m.wallet('u').balance,130);
 assert.throws(()=>m.atomic(()=>s.refund(first,'admin')),/后续续费/);
 m.atomic(()=>s.refund(renewal,'admin'));assert.equal(m.wallet('u').balance,110);m.atomic(()=>s.refund(first,'admin'));assert.equal(m.wallet('u').balance,0);
 setAt('2026-04-01T04:00:00.000Z');s.sync('u');assert.equal(m.wallet('u').balance,0);
 m.atomic(()=>s.activate(order('used','monthly'),'admin'));raw.put('billingSettings',{id:'prices',values:{image_smart:10}});const r=m.reserve('u','image_smart','used-task');m.settle(r.id,true);assert.throws(()=>m.atomic(()=>s.refund(order('used','monthly'),'admin')),/已有消费/);
 const second=s.savePlan({...structuredClone(basePlan),name:'其他套餐'},'admin');assert.throws(()=>s.orderDetails('u',{membershipPlanId:second.id,cycle:'monthly',expectedAmountCents:3900,expectedPoints:100,expectedRevision:1}),/其他会员/);
 assert.throws(()=>s.savePlan({...plan,name:'改价',revision:0},'admin'),/已修改/);
}));

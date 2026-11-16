import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
test('积分预扣事务回滚、演示免费、在途价格快照、故障恢复与结算幂等',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-points-recovery-'));let raw=openStore(dir);const context=new AsyncLocalStorage();
 try{
  raw.put('wallets',{id:'u',balance:10,reserved:0,totalSpent:0,totalGranted:10});raw.put('billingSettings',{id:'prices',values:{image_smart:7,text_plan:3}});raw.put('projects',{id:'p',kind:'smart'});
  let management=createManagement(raw,context),store=management.store;
  const asUser=fn=>context.run({req:{actor:{id:'u'},path:'/api/projects/p/plan',requestId:'text-request'}},fn);
  asUser(()=>{assert.throws(()=>store.transaction(()=>{store.put('jobs',{id:'a',projectId:'p',mode:'live',status:'queued'});store.put('jobs',{id:'b',projectId:'p',mode:'live',status:'queued'});}),/积分不足/);});
  assert.equal(raw.list('pointLedger').length,0);assert.equal(raw.list('pointReservations').length,0);assert.equal(raw.list('jobs').length,0);assert.equal(management.wallet('u').balance,10);
  asUser(()=>{store.put('jobs',{id:'live',projectId:'p',mode:'live',status:'queued'});store.put('jobs',{id:'demo',projectId:'p',mode:'demo',status:'queued'});});
  assert.equal(management.wallet('u').balance,3);assert.equal(management.wallet('u').reserved,7);assert.equal(raw.get('jobs','demo').billingReservationId,undefined);
  // Existing work keeps its submitted price after an administrator changes pricing.
  raw.put('billingSettings',{id:'prices',values:{image_smart:70,text_plan:3}});
  store.put('jobs',{...raw.get('jobs','live'),status:'running'});
  asUser(()=>management.reserve('u','text_plan','interrupted-text-request'));
  assert.equal(management.wallet('u').balance,0);assert.equal(management.wallet('u').reserved,10);
  raw.close();raw=openStore(dir);management=createManagement(raw,context);store=management.store;
  assert.equal(management.wallet('u').balance,3);assert.equal(management.wallet('u').reserved,7);
  store.put('jobs',{...raw.get('jobs','live'),status:'failed'});
  assert.equal(management.wallet('u').balance,10);assert.equal(management.wallet('u').reserved,0);assert.equal(management.wallet('u').totalSpent,0);
  const r=management.reserve('u','text_plan','new-request');management.settle(r.id,true);management.settle(r.id,true);management.settle(r.id,false);
  assert.equal(management.wallet('u').balance,7);assert.equal(management.wallet('u').totalSpent,3);assert.equal(management.wallet('u').reserved,0);
 }finally{raw.close();assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));await rm(dir,{recursive:true,force:true});}
});

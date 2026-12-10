import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {EventEmitter} from 'node:events';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
import {createSetsPlanningSteps} from '../lib/sets-planning-steps.mjs';
import {researchKey} from '../lib/web-research.mjs';

async function fixture(){
 const raw=openStore(await mkdtemp(path.join(tmpdir(),'sets-graft-'))),context=new AsyncLocalStorage();
 const cfg=()=>({textModel:'local-mock',baseUrl:'no-network'}),management=createManagement(raw,context,cfg),store=management.store;
 management.ledger('fixture','adjust',100,0,'local-test');raw.put('billingSettings',{id:'prices',values:{text_plan:3}});
 const p={id:'original-fixture',kind:'sets',product:'杯',market:'中国大陆',platform:'抖音电商',setsConfirmation:'材质钠钙玻璃',assetIds:[],researchEnabled:true};store.put('projects',p);
 let calls=0,failWrite=false,failSettle=false,wait;
 const put=store.put;store.put=(kind,value)=>{if(failWrite&&value.planningSteps)throw Error('fixture write');return put(kind,value);};
 const settle=management.settle;management.settle=(id,ok)=>{if(ok&&failSettle)throw Error('fixture settle');return settle(id,ok);};
 const steps=createSetsPlanningSteps({store,management,context,cfg,find:(k,id)=>store.get(k,id),rawTextPlan:async()=>{calls++;if(wait)await wait;return {direction:'建议',value:'mock'};}});
 const req={actor:{id:'fixture'},url:'/api/projects/original-fixture/plan',method:'POST'},res=new EventEmitter();res.statusCode=200;
 const ctx={req,textReservations:[]};
 const run=fn=>context.run(ctx,fn);
 const research=async(project,{textCall})=>{await textCall(cfg(),'read actual fixture image',[]);return {status:'succeeded',key:researchKey(project),scope:'commerce-images',checkedAt:new Date().toISOString(),sources:[{url:'https://detail.1688.com/offer/123.html',title:'外部参考',imageFile:'fixture.png',analysis:{relevant:true,observation:'建议留白'}}]};};
 return {raw,store,management,steps,p,req,res,ctx,run,research,get calls(){return calls;},set failWrite(v){failWrite=v;},set failSettle(v){failSettle=v;},set wait(v){wait=v;}};
}
test('原模块调研与策划步骤落盘消费，后续失败不退已完成步骤且重试不重复消费',async()=>{
 const h=await fixture();try{await h.run(async()=>{
 const before=h.management.wallet('fixture').totalSpent;
 const r=await h.steps.research(h.req,h.p,h.research);assert.equal(r.status,'succeeded');
 await h.steps.text(h.req,h.p,'cards','same prompt',[],out=>out);
 await assert.rejects(h.steps.text(h.req,h.p,'marketing','later',[],()=>{throw Error('later failure');}),/later failure/);
 const saved=h.store.get('projects',h.p.id),paid=h.management.wallet('fixture').totalSpent;assert.equal(paid-before,6);assert.equal(saved.planningSteps.marketing,undefined);assert.equal(saved.setsConfirmation,h.p.setsConfirmation);
 const calls=h.calls;assert.deepEqual(await h.steps.research(h.req,h.p,h.research),r);await h.steps.text(h.req,h.p,'cards','same prompt',[]);assert.equal(h.calls,calls);assert.equal(h.management.wallet('fixture').totalSpent,paid);
 assert.equal(h.management.wallet('fixture').reserved,0);
 });}finally{h.raw.close();}
});
for(const failure of ['failWrite','failSettle'])test('原模块 '+failure+' 事务回滚，无成功缓存、不消费',async()=>{
 const h=await fixture();try{await h.run(async()=>{const before=h.management.wallet('fixture').totalSpent;h[failure]=true;
 await assert.rejects(h.steps.research(h.req,h.p,h.research),/fixture/);assert.equal(h.store.get('projects',h.p.id).planningSteps,undefined);assert.equal(h.management.wallet('fixture').totalSpent,before);
 h[failure]=false;await h.steps.research(h.req,h.p,h.research);assert.equal(h.calls,2);assert.equal(h.management.wallet('fixture').totalSpent,before+3);
 });}finally{h.raw.close();}
});
test('退款/失败缓存不命中，关闭研究不消费且不把历史结果当本轮事实',async()=>{
 const h=await fixture();try{await h.run(async()=>{
 await h.steps.research(h.req,h.p,h.research);let p=h.store.get('projects',h.p.id),r=h.raw.get('pointReservations',p.planningSteps.research.reservationId);h.raw.put('pointReservations',{...r,status:'refunded'});
 await h.steps.research(h.req,h.p,h.research);assert.equal(h.calls,2);
 p=h.store.get('projects',h.p.id);h.store.put('projects',{...p,planningSteps:{...p.planningSteps,cards:{status:'failed',fingerprint:'bad',result:'rejected'}}});await h.steps.text(h.req,h.p,'cards','same prompt',[]);assert.equal(h.calls,3);
 const before=h.calls;assert.equal((await h.steps.research(h.req,{...h.p,researchEnabled:false},()=>{throw Error('must not research');})).status,'disabled');assert.equal(h.calls,before);
 });}finally{h.raw.close();}
});
test('浏览器断开不使进行中的付费子步骤退款；真实完成后落盘结算',async()=>{
 const h=await fixture();try{await h.run(async()=>{
 h.management.observe(h.req,h.res);let release;h.wait=new Promise(r=>release=r);
 const pending=h.steps.text(h.req,h.p,'cards','slow mock',[]);await new Promise(r=>setImmediate(r));
 const reservation=h.ctx.textReservations[0];assert.equal(h.raw.get('pointReservations',reservation).status,'reserved');h.res.emit('close');assert.equal(h.raw.get('pointReservations',reservation).status,'reserved');
 release();await pending;assert.equal(h.raw.get('pointReservations',reservation).status,'consumed');assert.equal(h.store.get('projects',h.p.id).planningSteps.cards.status,'succeeded');
 });}finally{h.raw.close();}
});
test('原模块调用分步结算，实验版专属门禁未搬，展示开合没有保存',async()=>{
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8'),app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(server,/setsPlanning\.research\(/);
 assert.doesNotMatch(app,/checksControls|view-research|指定电商参考链接/);
 assert.match(server,/setsPlanning.text\(req,project,'cards'/);assert.match(server,/planningSteps:find\('projects',project.id\).planningSteps/);
 const branch=app.slice(app.indexOf("if(a==='open-sets-visual'"),app.indexOf("else if(a==='generate-sets-strategy'"));assert.doesNotMatch(branch,/save\(|markDirty|api\(/);
 const guidance=app.slice(app.indexOf('function setsGuidance('),app.indexOf('function setsVisualDrawer('));assert.doesNotMatch(guidance,/textarea|data-field/);assert.match(guidance,/查看完整风格与整套指导/);
});

test('原模块旧文本入口也不按浏览器断线退款，按处理结果收尾',async()=>{
 const h=await fixture();try{await h.run(async()=>{
 h.req.setsDurableText=true;h.management.observe(h.req,h.res);let release;const wait=new Promise(r=>release=r);
 const invoke=h.management.billText(async()=>{await wait;return {result:'mock'};});const pending=invoke({textModel:'local-mock'},'fixture',[]);
 await new Promise(r=>setImmediate(r));const id=h.ctx.textReservations[0];h.res.emit('close');assert.equal(h.raw.get('pointReservations',id).status,'reserved');release();await pending;
 // Same finish path used by server finally, after validation/persistence fails.
 for(const key of h.ctx.durableTextReservations)h.management.settle(key,false);assert.equal(h.raw.get('pointReservations',id).status,'refunded');
 });}finally{h.raw.close();}
 const source=await readFile(new URL('../server.mjs',import.meta.url),'utf8');assert.match(source,/finally\{for\(const reservationId of requestContext.getStore\(\)\?\.durableTextReservations/);
});

test('显式重新生成策略跳过旧结果，每次建立独立消费；失败保留上次成功结果',async()=>{
 const h=await fixture();try{await h.run(async()=>{
  const before=h.management.wallet('fixture').totalSpent;
  await h.steps.text(h.req,h.p,'strategy','same prompt',[]);
  const first=h.store.get('projects',h.p.id).planningSteps.strategy;
  await h.steps.text(h.req,h.p,'strategy','same prompt',[],out=>out,{force:true});
  const second=h.store.get('projects',h.p.id).planningSteps.strategy;
  assert.equal(h.calls,2);assert.notEqual(second.reservationId,first.reservationId);
  assert.equal(h.raw.get('pointReservations',first.reservationId).status,'consumed');
  assert.equal(h.raw.get('pointReservations',second.reservationId).status,'consumed');
  assert.equal(h.management.wallet('fixture').totalSpent,before+6);
  await assert.rejects(h.steps.text(h.req,h.p,'strategy','same prompt',[],()=>{throw Error('invalid new strategy');},{force:true}),/invalid new strategy/);
  assert.equal(h.calls,3);assert.deepEqual(h.store.get('projects',h.p.id).planningSteps.strategy,second);
  assert.equal(h.management.wallet('fixture').totalSpent,before+6);
  assert.equal(h.management.wallet('fixture').reserved,0);
 });}finally{h.raw.close();}
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 assert.ok(server.includes('out=>normalizeSetsPurchaseStrategy(out?.creativeStrategy,strategyProject,strategyInput),{force:true})'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {galleryPrompt,structuredPlan} from '../lib/gallery.mjs';
import {createSetsPlanningSteps} from '../lib/sets-planning-steps.mjs';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
function fixture(){
 const tasks=Array.from({length:5},(_,i)=>({id:`fixed-task-${i+1}`,purpose:`商品展示目的${i+1}`,outputKind:i<2?'main':'detail',cateName:i<2?'独立主图':'独立详情页图',typeId:'',referenceAssetIds:[],skuIds:[],scene:'简洁场景',props:[],lighting:'侧光',camera:'平视',visibleParts:'完整商品'}));
 const p={id:'task-id-fixture',kind:'sets',product:'透明杯',material:'玻璃',brief:'透明杯身',assetIds:[],planningMode:'smart',mainCount:2,detailCount:3,mainRatio:'1:1',detailRatio:'1:1',resolution:'1K',ratio:'1:1',market:'中国大陆',platform:'淘宝',language:'无文案',setsCopyWorkflow:true,cards:[],setsPhotography:{version:2,principles:{purpose:'展示商品'},tasks},planningSteps:{photographyPrinciples:{status:'succeeded',reservationId:'principles'},photographyTasks:{status:'succeeded',reservationId:'tasks'}}};
 const out={globalVisualDirection:'透明杯商品展示',items:tasks.map((t,i)=>({taskId:t.id,name:`专属方案${i+1}`,cateName:t.cateName,role:t.purpose,goal:t.purpose,prompt:`完整商品，方案内容编号${i+1}`,description:`构图编号${i+1}`,referenceImageNumbers:[],lockedCopy:{headline:'',subheadline:'',paramText:''}}))};
 return {p,out};
}
test('five real IDs appear in output skeleton, without taskId placeholders',()=>{
 const {p}=fixture(),prompt=galleryPrompt(p);
 const skeleton=JSON.parse(prompt.split('只返回JSON：')[1].split('。以上为本次')[0]);
 assert.deepEqual(skeleton.items.map(x=>x.taskId),p.setsPhotography.tasks.map(t=>t.id));
 assert.ok(skeleton.items.every((x,i)=>x.role===p.setsPhotography.tasks[i].purpose));
 assert.doesNotMatch(prompt,/"taskId":"原样沿用固定任务id"/);
});
test('shuffled output is associated by ID with its content, copy and fixed purpose intact',()=>{
 const {p,out}=fixture(),original=structuredClone(out);
 out.items=[out.items[4],out.items[1],out.items[3],out.items[0],out.items[2]];
 const before=structuredClone(out),projectBefore=structuredClone(p);
 const plan=structuredPlan(out,p,config);
 assert.deepEqual(plan.cards.map(c=>c.id),p.setsPhotography.tasks.map(t=>t.id));
 for(let i=0;i<5;i++){
  assert.equal(plan.cards[i].title,original.items[i].name);
  assert.ok(plan.cards[i].prompt.includes(`方案内容编号${i+1}`));
  assert.equal(plan.cards[i].goal,p.setsPhotography.tasks[i].purpose);
  assert.deepEqual(plan.cards[i].lockedCopy,original.items[i].lockedCopy);
 }
 assert.deepEqual(out,before);assert.deepEqual(p,projectBefore);
});
for(const mode of ['missing','duplicate','unknown','count'])test(`${mode}: rejects whole batch and durably preserves raw response, parsed output and diagnostics`,async()=>{
 const {p,out}=fixture();
 if(mode==='missing')delete out.items[2].taskId;
 if(mode==='duplicate')out.items[2].taskId=out.items[0].taskId;
 if(mode==='unknown')out.items[2].taskId='unrecognized-task';
 if(mode==='count')out.items.pop();
 const rawResponse='  '+JSON.stringify({id:'mock-provider',choices:[{message:{content:JSON.stringify(out)}}]},null,2)+'\n';
 const dir=await mkdtemp(join(tmpdir(),'plan-id-evidence-')),raw=openStore(dir),context=new AsyncLocalStorage();
 const cfg=()=>({textModel:'local-mock',baseUrl:'no-network'}),management=createManagement(raw,context,cfg),store=management.store;
 management.ledger('fixture','adjust',100,0,'local-test');raw.put('billingSettings',{id:'prices',values:{text_plan:3}});
 store.put('projects',p);
 for(const id of ['principles','tasks'])raw.put('pointReservations',{id,userId:'fixture',status:'consumed',cost:0});
 const prior=p.setsPhotography,priorSteps=p.planningSteps;let calls=0;
 const steps=createSetsPlanningSteps({store,management,context,cfg,find:(k,id)=>store.get(k,id),rawTextPlan:async(_c,_prompt,_assets,_n,options)=>{
  calls++;assert.equal(options.stage,'cards');options.onRawResponse(rawResponse);return structuredClone(out);
 }});
 try{
  await context.run({req:{actor:{id:'fixture'}},textReservations:[]},async()=>{
   await assert.rejects(steps.text({actor:{id:'fixture'}},p,'cards','fixture prompt',[],value=>structuredPlan(value,p,config)),error=>{
    assert.equal(error.code,'PLAN_TASK_ID_'+mode.toUpperCase());
    assert.equal(error.validation.reason,mode);assert.deepEqual(error.validation.expectedIds,p.setsPhotography.tasks.map(t=>t.id));
    if(mode!=='count'){assert.equal(error.validation.itemIndex,3);assert.match(error.message,/第3项/);}
    return true;
   });
  });
  const evidence=store.list('planningRejections');assert.equal(evidence.length,1);
  assert.equal(evidence[0].rawResponse,rawResponse);assert.deepEqual(evidence[0].parsedResponse,out);
  assert.equal(evidence[0].validation.reason,mode);assert.equal(evidence[0].responseUnavailable,false);
  assert.equal(raw.get('pointReservations',evidence[0].reservationId).status,'refunded');
  assert.deepEqual(store.get('projects',p.id).setsPhotography,prior);
  assert.deepEqual(store.get('projects',p.id).planningSteps,priorSteps);
  assert.deepEqual(store.get('projects',p.id).cards,[]);assert.equal(calls,1);
  assert.equal(store.list('photographyRejections').length,0);
 }finally{raw.close();assert.equal(join(dir,'..'),tmpdir());await rm(dir,{recursive:true,force:true});}
});

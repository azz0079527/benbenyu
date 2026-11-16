import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement,FEATURES} from '../lib/management.mjs';
test('模型快速版/高级版、1K/2K/4K、帮写模型、价格快照与失败退款',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-model-pricing-')),raw=openStore(dir),context=new AsyncLocalStorage();
 const model='test-image',rules=[];
 for(const [variant,base]of [['flare',2],['sunburst',5]])for(const [index,resolution]of ['1K','2K','4K'].entries())rules.push({feature:'*',model:model+'-'+variant,resolution,cost:base*(index+1)});
 rules.push({feature:'text_help',model:'help-model',resolution:'text',cost:3},{feature:'image_anyedit',model:'test-image-flare',resolution:'2K',cost:17});
 raw.put('billingSettings',{id:'prices',values:{image_sets:1,image_smart:1,text_help:2},rules});raw.put('wallets',{id:'u',balance:200,reserved:0,totalSpent:0,totalGranted:200});raw.put('projects',{id:'p',kind:'smart'});
 const m=createManagement(raw,context,()=>({imageModel:'test-image-flare',sizes:{'2:3':'1024x1536','2:3-2K':'2048x3072','2:3-4K':'4096x6144'}}));
 try{
  for(const r of rules.slice(0,6))assert.equal(m.quote('image_sets',{model:r.model,resolution:r.resolution}).cost,r.cost);
  assert.equal(m.quote('image_anyedit',{model:'test-image-flare',resolution:'2K'}).cost,17);
  assert.equal(m.quote('image_sets',{model:'unknown',resolution:'4K'}).cost,1);
  assert.equal(m.quote('text_help',{model:'help-model',resolution:'text'}).cost,3);
  for(const [size,resolution]of [['1024x1536','1K'],['2048x3072','2K'],['4096x6144','4K']])assert.equal(m.imageDetails({size,model},{}).resolution,resolution);
  assert.equal(m.imageDetails({size:'1024x3072',task:{resolution:'4K',sizeMode:'custom'}},{}).resolution,'4K');
  assert.equal(m.imageDetails({size:'2048x2048',task:{resolution:'1K',sizeMode:'source'}},{}).resolution,'2K');
  assert.equal(m.imageDetails({size:'1200x1200',task:{resolution:'4K',sizeMode:'custom'}},{}).resolution,'1K');
  let job=context.run({req:{actor:{id:'u'}}},()=>m.store.put('jobs',{id:'j',projectId:'p',model:'test-image-sunburst',size:'2048x2048',task:{resolution:'2K',sizeMode:'ratio'},mode:'live',status:'queued'}));
  const r=raw.get('pointReservations',job.billingReservationId);assert.equal(r.cost,10);assert.deepEqual(r.pricing,{model:'test-image-sunburst',resolution:'2K',size:'2048x2048'});
  raw.put('billingSettings',{id:'prices',values:{text_help:2},rules:rules.map(v=>({...v,cost:99}))});
  m.store.put('jobs',{...job,status:'succeeded'});assert.equal(m.wallet('u').totalSpent,10);assert.equal(m.wallet('u').balance,190);
  raw.put('billingSettings',{id:'prices',values:{text_help:2},rules});
  const ctx={req:{actor:{id:'u'},path:'/api/projects/p/analyze',url:'/api/projects/p/analyze',requestId:'help-1'}};
  await context.run(ctx,()=>m.billText(async()=>({brief:'AI 帮写结果'}))({textModel:'help-model'}));
  assert.equal(raw.get('pointReservations',ctx.textReservations[0]).cost,3);m.settle(ctx.textReservations[0],true);assert.equal(m.wallet('u').totalSpent,13);
  const visual={req:{actor:{id:'u'},path:'/api/projects/p/visual',url:'/api/projects/p/visual',requestId:'help-2'}};
  await assert.rejects(context.run(visual,()=>m.billText(async()=>{throw Error('模型失败');})({textModel:'help-model'})),/模型失败/);
  assert.equal(m.wallet('u').balance,187);assert.equal(m.wallet('u').reserved,0);
  const consumed=raw.list('pointLedger').find(v=>v.type==='consume'&&v.feature==='text_help');assert.equal(consumed.pricing.model,'help-model');
  // Configuration must reject ambiguous duplicate or invalid tiers.
  const req={url:'/api/admin/prices',method:'POST',actor:{id:'u',role:'admin'}},prices=Object.fromEntries(FEATURES.map(f=>[f.key,0]));
  await assert.rejects(m.handle(req,{},async()=>({prices,rules:[rules[0],rules[0]]}),()=>{}),/不能重复/);
  await assert.rejects(m.handle(req,{},async()=>({prices,rules:[{...rules[0],cost:-1}]}),()=>{}),/有效功能/);
  await assert.rejects(m.handle(req,{},async()=>({prices,rules:[{feature:'text_help',model:'help-model',resolution:'4K',cost:1}]}),()=>{}),/不匹配/);
 }finally{raw.close();assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));await rm(dir,{recursive:true,force:true});}
});

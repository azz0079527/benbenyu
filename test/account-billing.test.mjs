import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement,FEATURES} from '../lib/management.mjs';

test('普通用户扣费表遵循功能及模型规格优先级、实时配置、只读且不泄露成本',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-billing-')),raw=openStore(dir);
 try{
  let catalog={imageModels:['image-a','image-a','image-b'],textModels:['text-a'],apiKey:'private-catalog-key'};
  const management=createManagement(raw,new AsyncLocalStorage(),()=>catalog);
  raw.put('billingSettings',{id:'prices',values:Object.fromEntries(FEATURES.map((f,i)=>[f.key,i+1])),rules:[
   {feature:'*',model:'*',resolution:'*',cost:50},
   {feature:'*',model:'image-a',resolution:'2K',cost:40},
   {feature:'image_smart',model:'*',resolution:'*',cost:30},
   {feature:'image_smart',model:'image-a',resolution:'2K',cost:0},
   {feature:'text_plan',model:'text-a',resolution:'text',cost:11}
  ]});
  raw.put('modelCostSettings',{id:'secret',apiKey:'private-provider-key',price:0.05});
  const before=raw.list('billingSettings');
  async function request(actor,method='GET'){
   let result,status;
   await management.handle({url:'/api/account/billing',method,actor},{},()=>{throw Error('read only');},(_res,s,data)=>{status=s;result=data;});
   assert.equal(status,200);return result;
  }
  await assert.rejects(request(),{status:401});
  const payload=await request({id:'member',role:'member'}),rows=payload.rows;
  assert.equal(rows.length,FEATURES.filter(f=>f.key.startsWith('image_')).length*6+FEATURES.filter(f=>f.key.startsWith('text_')).length);
  for(const row of rows){
   assert.deepEqual(Object.keys(row).sort(),['feature','featureLabel','unit','model','resolution','cost'].sort());
   assert.equal(row.cost,management.quote(row.feature,row).cost);
  }
  const cost=(feature,model,resolution)=>rows.find(r=>r.feature===feature&&r.model===model&&r.resolution===resolution)?.cost;
  assert.equal(cost('image_smart','image-a','2K'),0);
  assert.equal(cost('image_smart','image-b','4K'),30);
  assert.equal(cost('image_sets','image-a','2K'),40);
  assert.equal(cost('text_plan','text-a','text'),11);
  assert.deepEqual(raw.list('billingSettings'),before);
  assert.equal(raw.list('pointLedger').length,0);
  assert.ok(!JSON.stringify(payload).includes('private-'));
  assert.deepEqual(await request({id:'admin',role:'admin'}),payload);
  await assert.rejects(request({id:'member',role:'member'},'POST'),{status:404});
  raw.put('billingSettings',{id:'prices',values:{image_smart:17,text_analyze:9},rules:[]});
  const updated=await request({id:'member',role:'member'});
  assert.equal(updated.rows.find(r=>r.feature==='image_smart').cost,17);
  assert.equal(updated.rows.find(r=>r.feature==='text_help').cost,9);
  catalog={imageModels:[],textModels:[]};
  assert.deepEqual(await request({id:'member',role:'member'}),{rows:[]});
 }finally{raw.close();await rm(dir,{recursive:true,force:true});}
});

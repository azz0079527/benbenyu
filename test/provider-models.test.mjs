import test from 'node:test';
import assert from 'node:assert/strict';
import {settings,publicSettings,generateTalent} from '../lib/provider.mjs';
import {modelEntries,selectModel,saveModel,safeModels} from '../lib/provider-models.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
test('模型独立管理、停用切换、全停关闭及密钥隔离',async()=>{
 let models=modelEntries({}, {textModel:'text-a',imageModel:'image-a'},['image-a','image-b']);
 assert.equal(models.length,3);
 models=saveModel(models,{type:'text',model:'text-b',name:'备用识图',enabled:true,baseUrl:'https://text.example/v1',apiKey:'secret-b'});
 models=saveModel(models,{id:'legacy-text',enabled:false});
 const c=settings({baseUrl:'https://shared.example/v1',apiKey:'secret-shared',textModel:'text-a',models});
 assert.equal(c.textModel,'text-b');assert.equal(c.baseUrl,'https://text.example/v1');assert.equal(c.apiKey,'secret-b');
 assert.ok(!JSON.stringify(publicSettings(c)).includes('secret-'));assert.ok(!JSON.stringify(safeModels(models)).includes('secret-'));
 assert.equal(selectModel(models,'image','disabled-image').model,'image-a');
 models=saveModel(models,{id:models.find(m=>m.model==='text-b').id,enabled:false});
 assert.equal(settings({textModel:'text-a',models}).textModel,'');
 models=saveModel(models,{id:'legacy-image-0',enabled:false});
 assert.equal(settings({imageModel:'image-a',models}).imageModel,'image-b');
 await assert.rejects(generateTalent(settings({models}),{model:'image-a'}),/已停用/);
 assert.throws(()=>saveModel(models,{type:'text',model:'text-b',enabled:true}),/已存在/);
 assert.throws(()=>saveModel(models,{id:'missing',enabled:false}),/不存在/);
 assert.throws(()=>saveModel(models,{type:'text',model:'x',enabled:true,baseUrl:'https://user:pass@example.com'}),/地址/);
 const keyModel=models.find(m=>m.model==='text-b');
 assert.equal(saveModel(models,{id:keyModel.id,name:'renamed'}) .find(m=>m.id===keyModel.id).apiKey,'secret-b');
 assert.equal(saveModel(models,{id:keyModel.id,clearKey:true}).find(m=>m.id===keyModel.id).apiKey,'');
});
test('停用图片模型在新任务预扣前切换，积分按实际启用模型计算',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-model-switch-')),raw=openStore(dir),context=new AsyncLocalStorage();
 let active=['backup-image'];
 try{
  const management=createManagement(raw,context,()=>({modelsManaged:true,imageModels:active,imageModel:active[0]||''}));
  raw.put('projects',{id:'p',kind:'smart'});
  raw.put('billingSettings',{id:'prices',values:{image_smart:1},rules:[{feature:'image_smart',model:'backup-image',resolution:'1K',cost:7}]});
  management.ledger('u','adjust',20,0,'测试');
  assert.equal(management.quote('image_smart',{model:'disabled-image',resolution:'1K'}).cost,7);
  const saved=context.run({req:{actor:{id:'u'}}},()=>management.store.put('jobs',{id:'j',projectId:'p',model:'disabled-image',status:'queued',mode:'live',size:'1024x1024'}));
  assert.equal(saved.model,'backup-image');
  const reservation=raw.get('pointReservations',saved.billingReservationId);
  assert.equal(reservation.pricing.model,'backup-image');assert.equal(reservation.cost,7);
  active=[];
  assert.throws(()=>context.run({req:{actor:{id:'u'}}},()=>management.store.put('jobs',{id:'j2',projectId:'p',model:'disabled-image',status:'queued',mode:'live'})),/全部停用/);
  assert.equal(raw.get('jobs','j2'),null);
 }finally{raw.close();await rm(dir,{recursive:true,force:true});}
});

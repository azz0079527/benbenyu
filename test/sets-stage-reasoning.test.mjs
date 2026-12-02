import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
import {createSetsPlanningSteps} from '../lib/sets-planning-steps.mjs';
import {settings,textPlan} from '../lib/provider.mjs';
import {toolSettings} from '../lib/tool-models.mjs';
import {researchKey} from '../lib/web-research.mjs';

test('独立模拟接口验证同名模型、阶段参数、用量、部分失败重试和缓存变更',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'sets-model-alignment-'));
 const calls=[];let fail=false,unknown=false;
 const servers=['a','b'].map(label=>createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);calls.push({label,body,authorization:req.headers.authorization});
  res.setHeader('Content-Type','application/json');
  if(fail&&label==='b'){res.writeHead(400);res.end(JSON.stringify({error:{message:'api_key=fixture-secret failed'}}));return;}
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({value:label})}}],...(!unknown?{usage:{prompt_tokens:11,completion_tokens:7}}:{})}));
 }));
 let store;
 try{
  await Promise.all(servers.map(s=>new Promise(r=>s.listen(0,'127.0.0.1',r))));
  const diskPath=path.join(dir,'product.png');await writeFile(diskPath,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=','base64'));
  const assets=[{id:'photo',diskPath,mime:'image/png'}];
  const model='doubao-seed-2-1-pro-260915';
  const saved={textServiceEnabled:true,imageServiceEnabled:true,models:servers.map((s,i)=>({id:i?'b':'a',model,type:'text',enabled:true,baseUrl:`http://127.0.0.1:${s.address().port}/v1`,apiKey:i?'key-b':'key-a',reasoningEffort:i?'high':'low'})),toolModels:{strategy:{modelId:'a',model,maxOutputTokens:41},plan:{modelId:'b',model,maxOutputTokens:83},research:{modelId:'a',model,maxOutputTokens:51}}};
  const cfg=tool=>toolSettings(settings(saved),tool);
  store=openStore(dir);const context=new AsyncLocalStorage(),management=createManagement(store,context,()=>({}));store=management.store;
  management.ledger('u','adjust',100,0,'fixture');store.put('billingSettings',{id:'prices',values:{text_plan:3}});
  const p={id:'p',kind:'sets',product:'杯',market:'中国大陆',platform:'抖音电商',assetIds:[],researchEnabled:true};store.put('projects',p);
  const steps=createSetsPlanningSteps({store,management,context,cfg,rawTextPlan:textPlan,find:(k,id)=>store.get(k,id)});
  const req={actor:{id:'u'}};
  // No URL context: statistics must still retain the actual stage and project.
  await context.run({},async()=>{
   assert.deepEqual(await steps.text(req,p,'strategy','strategy',assets),{value:'a'});
   fail=true;await assert.rejects(steps.text(req,p,'cards','cards',assets));
   const failed=store.list('pointReservations').find(r=>r.status==='refunded');
   assert.ok(failed.failure);assert.doesNotMatch(failed.failure.message,/fixture-secret/);
   assert.equal(management.wallet('u').totalSpent,3);
   fail=false;const before=calls.length;await steps.text(req,p,'strategy','strategy',assets);assert.equal(calls.length,before);
   await steps.text(req,p,'cards','cards',assets);assert.equal(management.wallet('u').totalSpent,6);
   assert.equal(calls[0].label,'a');assert.equal(calls[0].authorization,'Bearer key-a');
   assert.equal(calls[0].body.max_tokens,41);assert.equal(calls[0].body.reasoning_effort,'low');
   assert.equal(calls.at(-1).label,'b');assert.equal(calls.at(-1).authorization,'Bearer key-b');
   assert.equal(calls.at(-1).body.max_tokens,83);assert.equal(calls.at(-1).body.reasoning_effort,'high');
   for(const r of store.list('modelCosts')){assert.equal(r.module,'sets');assert.equal(r.projectId,'p');assert.ok(['strategy','plan'].includes(r.tool));}
   assert.deepEqual(store.list('modelCosts').find(r=>r.tool==='strategy').usage,{inputTokens:11,outputTokens:7,cachedTokens:0});
   saved.models[1].reasoningEffort='medium';await steps.text(req,p,'cards','cards',assets);assert.equal(calls.at(-1).body.reasoning_effort,'medium');
   saved.toolModels.plan.maxOutputTokens=84;await steps.text(req,p,'cards','cards',assets);assert.equal(calls.at(-1).body.max_tokens,84);
   saved.toolModels.plan.modelId='a';await steps.text(req,p,'cards','cards',assets);assert.equal(calls.at(-1).label,'a');
   unknown=true;await steps.text(req,p,'cards','unknown usage',assets);assert.equal(store.list('modelCosts').find(r=>r.usage===null&&r.outcome==='returned').usage,null);
   saved.models[0].reasoningEffort='code';await steps.text(req,p,'cards','code',assets);assert.equal(calls.at(-1).body.reasoning_effort,undefined);
   saved.textServiceEnabled=false;const count=calls.length;await assert.rejects(steps.text(req,p,'cards','closed',assets),/关闭/);assert.equal(calls.length,count);saved.textServiceEnabled=true;
   saved.models[1].enabled=false;saved.toolModels.plan.modelId='b';assert.equal(cfg('plan').textModelId,'a');assert.equal(cfg('plan').reasoningEffort,'code');
   saved.models=saved.models.filter(m=>m.id!=='b');assert.equal(cfg('plan').textModelId,'a');
   saved.models[0].reasoningEffort='high';
   saved.models[0].setsReasoning={strategy:'minimal',cards:'medium',marketing:'low'};
   for(const [key,effort] of Object.entries(saved.models[0].setsReasoning)){
    await steps.text(req,p,key,'stage override '+key,assets);
    assert.equal(calls.at(-1).body.reasoning_effort,effort);
   }
   const stageCount=calls.length;
   saved.models[0].setsReasoning.cards='minimal';
   await steps.text(req,p,'cards','stage override cards',assets);
   assert.equal(calls.length,stageCount+1);assert.equal(calls.at(-1).body.reasoning_effort,'minimal');
   saved.models[0].setsReasoning.cards='code';await steps.text(req,p,'cards','code override',assets);assert.equal(calls.at(-1).body.reasoning_effort,undefined);
   saved.models[0].setsReasoning.cards='inherit';await steps.text(req,p,'cards','inherit override',assets);assert.equal(calls.at(-1).body.reasoning_effort,'high');
   const run=async(project,{textCall})=>{await textCall(cfg('plan'),'research',assets);return {status:'succeeded',key:researchKey(project),scope:'commerce-images',checkedAt:new Date().toISOString(),sources:[{url:'https://detail.1688.com/offer/123.html',imageFile:'mock.png',analysis:{relevant:true}}]};};
   await steps.research(req,p,run);const researched=calls.length;await steps.research(req,p,run);assert.equal(calls.length,researched);
   saved.toolModels.research.maxOutputTokens=52;await steps.research(req,p,run);assert.equal(calls.length,researched+1);assert.equal(calls.at(-1).body.max_tokens,52);
   saved.models[0].reasoningEffort='medium';await steps.research(req,p,run);assert.equal(calls.length,researched+2);
   const rejected=async(project,{textCall})=>{await textCall(cfg('plan'),'rejected',assets);return {status:'failed',error:'no relevant cases'};};
   await steps.research(req,p,rejected,{force:true});assert.ok(store.list('pointReservations').some(r=>r.failure?.message==='no relevant cases'&&r.status==='refunded'));
   assert.equal(management.wallet('u').reserved,0);
  });
 }finally{
  store?.close();for(const s of servers){s.closeAllConnections();await new Promise(r=>s.close(r));}
  assert.equal(path.dirname(dir),tmpdir());await rm(dir,{recursive:true,force:true});
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {openStore} from '../lib/store.mjs';
import {createModelCosts,observeModelRequest} from '../lib/model-costs.mjs';
import {smartTextPlan,generateTalent} from '../lib/provider.mjs';
import {guardAdminRequest} from '../lib/admin-permissions.mjs';
async function fixture(fn){const dir=await mkdtemp(path.join(tmpdir(),'shelfie-model-costs-')),raw=openStore(dir);try{await fn(raw);}finally{raw.close();await rm(dir,{recursive:true,force:true});}}
const actor={id:'admin',role:'admin'},detail={userId:'u',model:'gpt-6.1-sol',resolution:'text',reference:'r'};
const rules=[{model:'gpt-6.1-sol',resolution:'text',inputMicros:600000,outputMicros:3000000,cachedInputMicros:30000,longContext:{threshold:272000,inputMicros:1200000,outputMicros:4500000,cachedInputMicros:60000}},{model:'image',resolution:'*',unitMicros:50000},{model:'image',resolution:'4K',unitMicros:80000}];
const report=(costs,params='')=>costs.report(new URL('http://localhost/?'+params));
const handle=async(costs,route,body,role=actor)=>{let response;await costs.handle({url:'/api/admin/ops/costs'+route,method:'POST',actor:role},{},async()=>body,(r,s,data)=>response={status:s,data});return response.data;};
test('图片按张、Token缓存与长上下文、调用时价格快照和小数精度',()=>fixture(async raw=>{
 const costs=createModelCosts(raw);await handle(costs,'/config',{revision:0,rules,cnyPerCredit:1});
 await costs.run(detail,()=>observeModelRequest(async()=>({usage:{prompt_tokens:10000,completion_tokens:1000,prompt_tokens_details:{cached_tokens:8000}}})));
 assert.equal(report(costs).summary.costMicros,4440);
 await costs.run({...detail,reference:'long'},()=>observeModelRequest(async()=>({usage:{input_tokens:300000,output_tokens:1000,input_tokens_details:{cached_tokens:100000}}})));
 assert.equal(raw.list('modelCosts').find(v=>v.reference==='long').amountMicros,250500);
 await costs.run({...detail,reference:'image',model:'image',resolution:'4K'},()=>observeModelRequest(async()=>({data:[{b64_json:'AA=='}]})));
 assert.equal(raw.list('modelCosts').find(v=>v.reference==='image').amountMicros,80000);
 const oldCost=report(costs).summary.costMicros;
 await handle(costs,'/config',{revision:1,rules:rules.map(v=>({...v,unitMicros:v.unitMicros===undefined?undefined:90000})),cnyPerCredit:1});
 assert.equal(report(costs).summary.costMicros,oldCost);
 await costs.run({...detail,reference:'tiny'},()=>observeModelRequest(async()=>({usage:{input_tokens:1,output_tokens:0}})));
 assert.equal(raw.list('modelCosts').find(v=>v.reference==='tiny').amountMicros,1);
 await assert.rejects(handle(costs,'/config',{revision:1,rules,cnyPerCredit:1}),/其他页面/);
 await assert.rejects(handle(costs,'/config',{revision:2,rules:[rules[0],rules[0]],cnyPerCredit:1}),/重复/);
 await costs.run({...detail,reference:'no-text-rule',model:'image',resolution:'text'},()=>observeModelRequest(async()=>({usage:{input_tokens:10,output_tokens:1}})));
 assert.equal(raw.list('modelCosts').find(v=>v.reference==='no-text-rule').amountMicros,null);
}));
test('失败、缺失用量、未配置成本和进程中断不算零；本地校验没有服务商成本',()=>fixture(async raw=>{
 const costs=createModelCosts(raw);await handle(costs,'/config',{revision:0,rules,cnyPerCredit:1});
 await assert.rejects(costs.run(detail,()=>observeModelRequest(async()=>{throw Error('网络中断');})),/网络中断/);
 await costs.run({...detail,reference:'missing'},()=>observeModelRequest(async()=>({choices:[]})));
 await costs.run({...detail,reference:'unpriced',model:'unknown'},()=>observeModelRequest(async()=>({usage:{input_tokens:10,output_tokens:10}})));
 await assert.rejects(costs.run({...detail,reference:'local'},async()=>{throw Error('本地校验');}),/本地校验/);
 assert.equal(raw.list('modelCosts').find(v=>v.reference==='local').amountMicros,0);assert.equal(report(costs).summary.unknown,3);assert.equal(report(costs).summary.cashSurplusMicros,null);
 raw.put('modelCosts',{id:'pending',...detail,source:'pending',amountMicros:null,createdAt:new Date().toISOString()});createModelCosts(raw);assert.equal(raw.get('modelCosts','pending').source,'unknown');
 const entry=raw.list('modelCosts').find(v=>v.reference==='missing');
 await handle(costs,'/'+entry.id+'/confirm',{amountMicros:5000,reason:'核对实际扣费',reference:'vendor-request-1',revision:0});
 await assert.rejects(handle(costs,'/'+entry.id+'/confirm',{amountMicros:5000,reason:'重复提交',reference:'vendor-request-1',revision:0}),/已被核对/);
 assert.equal(raw.list('costAdjustments').length,1);assert.equal(raw.get('modelCosts',entry.id).amountMicros,5000);
}));
test('历史补录去重、到账退款发生时间、北京时间、按用户/模型和不完整利润口径',()=>fixture(async raw=>{
 const costs=createModelCosts(raw);await handle(costs,'/config',{revision:0,rules,cnyPerCredit:1});
 raw.put('orders',{id:'o',userId:'u',status:'refunded',createdAt:'2026-11-01T00:00:00Z',paidAt:'2026-11-11T16:00:00Z',refundedAt:'2026-11-12T16:00:00Z',amountCents:1000});
 raw.put('modelCosts',{id:'new',userId:'u',model:'image',resolution:'1K',source:'estimated',amountMicros:50000,createdAt:'2026-11-12T00:00:00Z',completedAt:'2026-11-12T00:01:00Z'});
 let s=report(costs,'from=2026-11-12&to=2026-11-12').summary;assert.equal(s.receivedMicros,10000000);assert.equal(s.refundMicros,0);assert.equal(s.cashSurplusMicros,9950000);
 s=report(costs,'from=2026-11-13&to=2026-11-13').summary;assert.equal(s.netReceivedMicros,-10000000);
 assert.equal(report(costs,'model=image').summary.cashSurplusMicros,null);
 assert.equal(report(costs,'userId=someone-else').summary.calls,0);
 assert.throws(()=>report(costs,'from=2026-02-30'),/有效日期/);assert.throws(()=>report(costs,'from=2026-11-13&to=2026-11-12'),/晚于/);
 raw.put('jobs',{id:'old',userId:'u',model:'image',status:'succeeded',createdAt:'2026-11-12T00:00:00Z'});
 const legacy=report(costs).items.find(v=>v.source==='historical');assert.equal(report(costs).summary.cashSurplusMicros,null);
 await handle(costs,'/'+encodeURIComponent(legacy.id)+'/confirm',{amountMicros:50000,reference:'historical-receipt',reason:'服务商逐笔核对',revision:0});
 assert.equal(report(costs).summary.calls,2);assert.equal(report(costs).summary.unknown,0);assert.equal(report(costs).summary.costMicros,100000);
}));
test('重置起点后旧任务和旧积分记录不会重新成为历史调用，新调用继续记录',()=>fixture(async raw=>{
 const costs=createModelCosts(raw);await handle(costs,'/config',{revision:0,rules,cnyPerCredit:1});
 raw.put('jobs',{id:'old',userId:'u',model:'image',status:'succeeded',createdAt:'2026-01-01T00:00:00Z'});
 raw.put('pointReservations',{id:'old-reservation',userId:'u',status:'settled',createdAt:'2026-01-01T00:00:00Z',settledAt:new Date().toISOString()});
 assert.equal(report(costs).total,2);
 raw.put('costSettings',{id:'tracking',createdAt:'2026-02-01T00:00:00Z',resetAt:'2026-02-01T00:00:00Z'});
 assert.equal(report(costs).total,0);
 await costs.run(detail,()=>observeModelRequest(async()=>({usage:{input_tokens:100,output_tokens:10}})));
 assert.equal(report(costs).total,1);assert.equal(report(costs).summary.costMicros,90);
 assert.equal(raw.list('jobs').length,1);assert.equal(raw.list('pointReservations').length,1);
}));
test('真实适配器采集usage，返回格式错误仍保留服务商已返回用量，无真实付费请求',()=>fixture(async raw=>{
 const costs=createModelCosts(raw);await handle(costs,'/config',{revision:0,rules,cnyPerCredit:1});
 const server=http.createServer((req,res)=>{req.resume();res.setHeader('content-type','application/json');res.end(JSON.stringify(req.url.includes('images')?{data:[{b64_json:'AA=='}]}:{id:'mock-vendor-id',usage:{prompt_tokens:2000,completion_tokens:100,prompt_tokens_details:{cached_tokens:1000}},choices:[{message:{content:'invalid json'}}]}));});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const cfg={baseUrl:'http://127.0.0.1:'+server.address().port,apiKey:'local-test',textModel:detail.model,imageModel:'image',allowed:true,textAllowed:true};
 try{await assert.rejects(costs.run(detail,()=>smartTextPlan(cfg,'test',[])),/格式错误/);assert.equal(raw.list('modelCosts')[0].amountMicros,930);await costs.run({...detail,reference:'image',model:'image',resolution:'1K'},()=>generateTalent(cfg,{prompt:'test',size:'1024x1024'}));assert.equal(report(costs).summary.costMicros,50930);}finally{await new Promise(resolve=>server.close(resolve));}
}));
test('只有财务及超级管理员可读取或修改成本，原始模型单价不向运营客服开放',()=>fixture(async raw=>{
 const costs=createModelCosts(raw);for(const adminRole of ['operations','support']){const user={id:adminRole,role:'admin',adminRole};assert.throws(()=>guardAdminRequest({actor:user},'/api/admin/ops/costs'),/没有此操作权限/);await assert.rejects(costs.handle({url:'/api/admin/ops/costs',method:'GET',actor:user},{},async()=>({}),()=>{}),/没有此操作权限/);}
 await handle(costs,'/config',{revision:0,rules,cnyPerCredit:1},{id:'f',role:'admin',adminRole:'finance'});
}));

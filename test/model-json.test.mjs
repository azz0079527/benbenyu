import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseModelJson} from '../lib/model-json.mjs';
import {textPlan,textPlanTimeoutMs} from '../lib/provider.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const response=(content,finish_reason='stop')=>({choices:[{finish_reason,message:{content}}]});
const plan={globalVisualDirection:'主题',items:[{prompt:'含括号 {杯子} 和引号 "细节"'}]};
test('保留完整方案，兼容空白代码围栏及正文说明',()=>{
 const json=JSON.stringify(plan);
 for(const text of [json,'\uFEFF '+json,' \n```json\n'+json+'\n```\n','以下是策划：\n'+json+'\n以上。'])assert.deepEqual(parseModelJson(response(text)),plan);
});
test('不修补无效、截断、歧义或非对象方案',()=>{
 for(const text of ['{"items":[','{"items":[],}',JSON.stringify(plan)+'\n{}','[]','null','{"a":{broken:1}}'])assert.throws(()=>parseModelJson(response(text)),{code:'MODEL_JSON_INVALID'});
 assert.throws(()=>parseModelJson(response(JSON.stringify(plan),'length')),{code:'MODEL_JSON_TRUNCATED'});
});
test('拒绝输出与空响应提供明确原因且诊断不包含内容',()=>{
 assert.throws(()=>parseModelJson(response('','content_filter')),{code:'MODEL_JSON_REFUSED'});
 assert.throws(()=>parseModelJson(response(null)),error=>error.code==='MODEL_JSON_EMPTY'&&!JSON.stringify(error.diagnostic).includes('content"'));
});
test('策划入口使用兼容解析，格式失败不会重复发送请求',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'shelfie-json-'));const original=globalThis.fetch,originalTimeout=AbortSignal.timeout;let calls=0;const timeouts=[];
 try{
  const diskPath=join(dir,'image.png');await writeFile(diskPath,Buffer.from('fixture'));
  let reply=response('方案如下：\n```json\n'+JSON.stringify(plan)+'\n```');
  globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify(reply),{status:200,headers:{'Content-Type':'application/json'}});};
  AbortSignal.timeout=ms=>{timeouts.push(ms);return originalTimeout(ms);};
  const c={textAllowed:true,baseUrl:'http://local.invalid/v1',apiKey:'test',textModel:'mock'};
  assert.deepEqual(await textPlan(c,'test',[{mime:'image/png',diskPath}]),plan);assert.equal(calls,1);assert.equal(textPlanTimeoutMs,600000);assert.deepEqual(timeouts,[600000]);
  reply=response('{"items":[');
  await assert.rejects(textPlan(c,'test',[{mime:'image/png',diskPath}]),{code:'MODEL_JSON_INVALID'});assert.equal(calls,2);
 }finally{globalThis.fetch=original;AbortSignal.timeout=originalTimeout;await rm(dir,{recursive:true,force:true});}
});

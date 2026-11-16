import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {generateImage} from '../lib/provider.mjs';
import {createGenerationTiming,timingDuration} from '../lib/generation-timing.mjs';

test('图片计时区分响应头等待、完整数据接收和解码，不增加接口调用',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'image-timing-'));let calls=0;
 const server=http.createServer(async(req,res)=>{calls++;for await(const chunk of req){}await new Promise(r=>setTimeout(r,35));res.writeHead(200,{'Content-Type':'application/json'});res.flushHeaders();await new Promise(r=>setTimeout(r,65));res.end(JSON.stringify({data:[{b64_json:Buffer.from('image').toString('base64')}]}));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const diskPath=path.join(dir,'ref.png');await writeFile(diskPath,'reference');
  let timing;const mark=createGenerationTiming(new Date(Date.now()-100).toISOString(),t=>timing=t);
  const bytes=await generateImage({allowed:true,baseUrl:`http://127.0.0.1:${server.address().port}`,apiKey:'test',imageModel:'mock'},{prompt:'test',size:'1024x1024'},[{diskPath,mime:'image/png',filename:'ref.png'}],mark);
  assert.equal(bytes.toString(),'image');assert.equal(calls,1);
  assert.ok(timingDuration(timing,'queuedAt','startedAt')>=100);
  assert.ok(timingDuration(timing,'requestStartedAt','headersReceivedAt')>=30);
  assert.ok(timingDuration(timing,'headersReceivedAt','bodyReceivedAt')>=55);
  assert.ok(timing.imageDecodedAt);assert.equal(timingDuration(timing,'savedAt','finishedAt'),null);
 }finally{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});

test('失败保留已完成阶段，新尝试不混入上次时间，界面显示阶段而非误称模型耗时',async()=>{
 let timing;const mark=createGenerationTiming('2026-11-12T00:00:00Z',t=>timing=t,()=> '2026-11-12T00:00:02Z');
 mark('requestStartedAt');mark('failedAt');assert.ok(timing.failedAt);assert.equal(timing.bodyReceivedAt,undefined);
 createGenerationTiming('2026-11-12T00:01:00Z',t=>timing=t);assert.equal(timing.failedAt,undefined);
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const ctx=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},console,performance});vm.runInContext(source,ctx);
 ctx.job={title:'杯',status:'failed',timing:{queuedAt:'2026-11-12T00:00:00Z',startedAt:'2026-11-12T00:00:02Z',failedAt:'2026-11-12T00:00:05Z'}};
 const html=vm.runInContext('generationTimingView(job)',ctx);assert.match(html,/2.00 秒/);assert.match(html,/5.00 秒/);assert.match(html,/不能单独视为模型生成时间/);assert.match(html,/已完成阶段的计时仍保留/);
});

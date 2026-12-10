import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {modelFetch} from '../lib/model-transport.mjs';
import {textTaskTiming} from '../lib/generation-timing.mjs';

test('concurrent local requests retain separate send and response timings',async()=>{
 const server=http.createServer(async(req,res)=>{
  for await(const chunk of req){}
  await new Promise(r=>setTimeout(r,req.url==='/slow'?120:15));
  res.end('{}');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const rows=await Promise.all(['/slow','/fast'].map(async path=>{
   let timings;
   const response=await modelFetch('http://127.0.0.1:'+server.address().port+path,{method:'POST',body:'payload',signal:AbortSignal.timeout(3000)},{onTransportTiming:t=>{timings=t;}});
   await response.text();
   const t=timings[0];
   assert.ok(t.startedAt<=t.sendStartedAt);
   assert.ok(t.sendStartedAt<=t.bodySentAt);
   assert.ok(t.bodySentAt<=t.headersReceivedAt);
   return t;
  }));
  assert.ok(rows[0].headersReceivedAt-rows[0].bodySentAt>=100);
  assert.ok(rows[1].headersReceivedAt<rows[0].headersReceivedAt);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('retry records retain failed attempt separately without recording request secrets',async()=>{
 let calls=0,timings;
 await modelFetch('https://example.test',{}, {onTransportTiming:t=>{timings=t;},fetchImpl:async()=>{
  if(!calls++)throw new TypeError('private url/key',{cause:Object.assign(new Error('private'),{code:'UND_ERR_CONNECT_TIMEOUT'})});
  return {status:200};
 }});
 assert.equal(timings.length,2);
 assert.equal(timings[0].failed,true);
 assert.equal(timings[0].errorCode,'UND_ERR_CONNECT_TIMEOUT');
 assert.equal(timings[1].attempt,2);
 assert.doesNotMatch(JSON.stringify(timings),/private/);
});

const iso=ms=>new Date(ms).toISOString();
const detail=timing=>textTaskTiming({status:'settled',createdAt:iso(1000),settledAt:iso(1400)},[{createdAt:iso(1000),completedAt:iso(1400),requestTiming:timing}]);
test('detail partitions retry, preparation, send and wait without double counting',()=>{
 const result=detail({requestStartedAt:1000,headersReceivedAt:1400,transportAttempts:[
  {attempt:1,startedAt:1000,endedAt:1100,failed:true},
  {attempt:2,startedAt:1100,sendStartedAt:1150,bodySentAt:1200,headersReceivedAt:1400,endedAt:1400,connectionReused:false}
 ]});
 const parts=result.parts.filter(p=>p.ms!==null);
 assert.deepEqual(parts.map(p=>p.ms),[100,50,50,200]);
 assert.match(parts[0].label,/失败/);
 assert.match(parts[3].label,/发送后等待响应/);
 assert.equal(parts.reduce((sum,p)=>sum+p.ms,0),400);
});
test('historical records preserve original wait and interrupted requests show actual stage',()=>{
 assert.match(detail({requestStartedAt:1000,headersReceivedAt:1400}).parts[0].label,/旧记录，未细分/);
 const result=detail({requestStartedAt:1000,transportAttempts:[{attempt:1,startedAt:1000,sendStartedAt:1100,bodySentAt:1200,endedAt:1400,failed:true,connectionReused:true}]});
 assert.match(result.parts[0].label,/复用连接/);
 assert.match(result.parts[2].label,/中止/);
 assert.deepEqual(result.parts.filter(p=>p.ms!==null).map(p=>p.ms),[100,100,200]);
});

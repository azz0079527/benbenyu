import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {modelFetch,modelConnectionTimeoutMs} from '../lib/model-transport.mjs';
const error=code=>new TypeError('fetch failed',{cause:Object.assign(new Error('connection error'),{code})});
test('connection timeout gets one retry using the same request and total deadline',async()=>{
 let calls=0,retries=0;const signal=AbortSignal.timeout(1000),body='exact payload',response={status:200};
 const out=await modelFetch('https://example.test',{method:'POST',signal,body},{onRetry:()=>retries++,fetchImpl:async(url,options)=>{
  calls++;assert.equal(options.body,body);assert.equal(options.signal,signal);assert.ok(options.dispatcher);
  if(calls===1)throw error('UND_ERR_CONNECT_TIMEOUT');return response;
 }});
 assert.equal(modelConnectionTimeoutMs,30000);assert.equal(out,response);assert.equal(calls,2);assert.equal(retries,1);
});
test('connection attempts are bounded and ambiguous failures are never replayed',async()=>{
 for(const code of ['ECONNRESET','UND_ERR_SOCKET','UND_ERR_HEADERS_TIMEOUT','ENOTFOUND','UND_ERR_CONNECT_TIMEOUT']){
  let calls=0;await assert.rejects(modelFetch('https://example.test',{}, {fetchImpl:async()=>{calls++;throw error(code);}}));
  assert.equal(calls,code==='UND_ERR_CONNECT_TIMEOUT'?2:1);
 }
 let calls=0;const r=await modelFetch('https://example.test',{}, {fetchImpl:async()=>{calls++;return {status:503};}});assert.equal(r.status,503);assert.equal(calls,1);
});
test('aborted total deadline prevents retry and new network calls',async()=>{
 const controller=new AbortController();let calls=0;
 await assert.rejects(modelFetch('https://example.test',{signal:controller.signal},{fetchImpl:async()=>{calls++;controller.abort();throw error('UND_ERR_CONNECT_TIMEOUT');}}));assert.equal(calls,1);
 await assert.rejects(modelFetch('https://example.test',{signal:controller.signal},{fetchImpl:async()=>{calls++;}}));assert.equal(calls,1);
});
test('real local transport sends a single POST body and reads response',async()=>{
 let requests=0;const server=http.createServer(async(req,res)=>{requests++;let data='';for await(const b of req)data+=b;assert.equal(data,'{"test":1}');res.setHeader('Content-Type','application/json');res.end('{"ok":true}');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const result=await modelFetch('http://127.0.0.1:'+server.address().port,{method:'POST',body:'{"test":1}',signal:AbortSignal.timeout(2000)});assert.deepEqual(await result.json(),{ok:true});assert.equal(requests,1);}
 finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});

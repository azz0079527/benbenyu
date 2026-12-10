import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {sendStateResponse} from '../lib/state-response.mjs';

for(const encoding of ['gzip, deflate, br','gzip;q=0','br',undefined]){
 test(`state preserves data and privacy for ${encoding}`,async()=>{
  const value={projects:Array.from({length:100},(_,id)=>({id,brief:'商品资料与参数'.repeat(20)}))};
  let headers,payload;
  await sendStateResponse({headers:{'accept-encoding':encoding}},{writeHead(status,h){assert.equal(status,200);headers=h;},end(body){payload=body;}},value);
  const compressed=encoding==='gzip, deflate, br';
  assert.equal(headers['Content-Encoding'],compressed?'gzip':undefined);
  assert.equal(headers['Cache-Control'],'no-store');
  assert.equal(headers.Vary,'Accept-Encoding');
  assert.equal(headers['Content-Length'],payload.length);
  assert.deepEqual(JSON.parse(compressed?gunzipSync(payload):payload),value);
  if(compressed)assert.ok(payload.length<JSON.stringify(value).length/2);
 });
}
test('small state stays uncompressed',async()=>{
 let headers;await sendStateResponse({headers:{'accept-encoding':'gzip'}},{writeHead(status,h){headers=h;},end(){}},{projects:[]});
 assert.equal(headers['Content-Encoding'],undefined);
});

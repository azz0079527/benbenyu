import test from 'node:test';
import assert from 'node:assert/strict';
import {modelRequestError} from '../lib/model-request-errors.mjs';
test('connection failures show actionable messages without leaking provider details',()=>{
 for(const [code,expected] of [['ECONNRESET',/连接失败或中断/],['ENOTFOUND',/地址解析失败/],['UND_ERR_CONNECT_TIMEOUT',/连接模型服务超时/],['ERR_TLS_CERT_ALTNAME_INVALID',/安全连接失败/]]){
  const raw=new TypeError('fetch failed',{cause:Object.assign(new Error('private upstream details'),{code})});
  const mapped=modelRequestError(raw);assert.match(mapped.message,expected);assert.doesNotMatch(mapped.message,/private/);assert.equal(mapped.cause,raw);
 }
 assert.match(modelRequestError(Object.assign(new Error('abort'),{name:'TimeoutError'})).message,/返回超时/);
 assert.equal(modelRequestError(Object.assign(new Error('abort'),{name:'TimeoutError'})).name,'TimeoutError');
 const http=new Error('模型服务请求失败（HTTP 503）');assert.equal(modelRequestError(http),http);
 const malformed=new SyntaxError('bad json');assert.equal(modelRequestError(malformed),malformed);
});

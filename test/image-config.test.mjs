import {test} from 'node:test';
import assert from 'node:assert/strict';
import {requireLive,publicSettings} from '../lib/provider.mjs';
test('图片接口可独立使用图片密钥，仍受费用开关控制',()=>{
 const c={allowed:true,baseUrl:'https://example.test/v1',imageApiKey:'test-only',imageModel:'test-model'};
 assert.equal(publicSettings(c).imageReady,true);
 assert.doesNotThrow(()=>requireLive(c));
 assert.throws(()=>requireLive({...c,allowed:false}),/尚未启用/);
 assert.throws(()=>requireLive({...c,imageApiKey:''}),/API Key/);
});

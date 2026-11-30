import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {smsRequest,aliyunSmsReady,sendAliyunSms} from '../lib/aliyun-sms.mjs';
import {createCodeDelivery} from '../lib/otp.mjs';
const env={AUTH_SMS_PROVIDER:'aliyun',ALIYUN_ACCESS_KEY_ID:'test-id',ALIYUN_ACCESS_KEY_SECRET:'test-secret',ALIYUN_SMS_SIGN_NAME:'东阳笨笨鱼',ALIYUN_SMS_TEMPLATE_CODE:'SMS_260695009',ALIYUN_SMS_CODE_VARIABLE:'code'};
test('Aliyun signed SMS contract, provider dispatch, success and business errors',async()=>{
 assert.equal(aliyunSmsReady(env),true);assert.equal(aliyunSmsReady({...env,ALIYUN_ACCESS_KEY_SECRET:''}),false);
 const body=smsRequest(env,{address:'+8613800000000',code:'123456'},'2026-11-27T00:00:00Z','test-nonce'),params=new URLSearchParams(body);
 assert.equal(params.get('PhoneNumbers'),'13800000000');assert.equal(params.get('SignName'),'东阳笨笨鱼');assert.equal(params.get('TemplateCode'),'SMS_260695009');assert.deepEqual(JSON.parse(params.get('TemplateParam')),{code:'123456'});
 const signature=params.get('Signature');params.delete('Signature');const enc=v=>encodeURIComponent(v).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());const canonical=[...params].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>enc(k)+'='+enc(v)).join('&');assert.equal(signature,createHmac('sha1','test-secret&').update('POST&%2F&'+enc(canonical)).digest('base64'));
 const delivery=createCodeDelivery(env,async(url,options)=>{assert.equal(url,'https://dysmsapi.aliyuncs.com/');assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.ok(new URLSearchParams(options.body).get('Signature'));return {ok:true,json:async()=>({Code:'OK'})};});
 assert.equal(delivery.ready('sms'),true);await delivery.send({channel:'sms',address:'+8613800000000',code:'123456'});
 await assert.rejects(()=>sendAliyunSms(env,{address:'+8613800000000',code:'123456'},async()=>({ok:true,json:async()=>({Code:'isv.AMOUNT_NOT_ENOUGH',Message:'secret detail'})})),e=>e.status===503&&e.message.includes('余额不足')&&!e.message.includes('secret'));
 assert.throws(()=>smsRequest(env,{address:'invalid',code:'123456'}));
});

test('SMS error feedback includes only safe provider error codes',async()=>{
 for(const [code,hint] of [['isv.SMS_TEST_NUMBER_LIMIT','测试模式'],['isv.SMS_TEMPLATE_MISMATCH','变量'],['Unknown.ProviderError','Unknown.ProviderError']]){await assert.rejects(()=>sendAliyunSms(env,{address:'+8613800000000',code:'123456'},async()=>({ok:true,status:200,json:async()=>({Code:code,Message:'test-secret 123456'})})),e=>e.message.includes(hint)&&!e.message.includes('test-secret')&&!e.message.includes('123456'));}
 await assert.rejects(()=>sendAliyunSms(env,{address:'+8613800000000',code:'123456'},async()=>({ok:false,status:503,json:async()=>({Code:'unsafe <secret>',Message:'test-secret'})})),e=>e.message.includes('HTTP_503')&&!e.message.includes('<secret>'));
});

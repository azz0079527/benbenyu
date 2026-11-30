import test from 'node:test';
import assert from 'node:assert/strict';
import {createOtp,createCodeDelivery,normalizeContact} from '../lib/otp.mjs';
test('OTP normalization, delivery failure, one-use codes, expiry and retry limits',async()=>{
 let now=0,sent=[];const delivery={ready:()=>true,send:async message=>sent.push(message)};
 const otp=createOtp({delivery,clock:()=>now});
 assert.equal(normalizeContact(' User@Example.com ').address,'user@example.com');
 assert.equal(normalizeContact('+86 138-0000-0000').address,'+8613800000000');
 assert.throws(()=>normalizeContact('wrong'));
 const result=await otp.send('user@example.com','ip');assert.equal(result.ok,true);assert.equal(result.retryAfter,180);assert.equal(result.code,undefined);assert.match(sent[0].code,/^\d{6}$/);
 await assert.rejects(()=>otp.send('user@example.com','ip'),e=>e.status===429);
 assert.throws(()=>otp.verify('user@example.com','000000','ip'));
 assert.equal(otp.verify('USER@example.com',sent[0].code,'ip').channel,'email');
 assert.throws(()=>otp.verify('user@example.com',sent[0].code,'ip'));
 now=179999;await assert.rejects(()=>otp.send('user@example.com','ip'),e=>e.status===429);assert.equal(sent.length,1);
 now=180000;await otp.send('user@example.com','ip');assert.equal(sent.length,2);
 now+=181000;await otp.send('user@example.com','ip');const code=sent.at(-1).code;
 for(let i=0;i<5;i++)assert.throws(()=>otp.verify('user@example.com','000000','ip'));
 assert.throws(()=>otp.verify('user@example.com',code,'ip'));
 now+=181000;await otp.send('user@example.com','ip');now+=300001;assert.throws(()=>otp.verify('user@example.com',sent.at(-1).code,'ip'));
 const missing=createOtp({delivery:{ready:()=>false}});await assert.rejects(()=>missing.send('13800000000','ip'),e=>e.status===503);
 const failure=createOtp({delivery:{ready:()=>true,send:async()=>{throw Error('fail');}}});await assert.rejects(()=>failure.send('user@example.com','ip'));assert.throws(()=>failure.verify('user@example.com','123456','ip'));
});
test('sending adapter requires HTTPS, keeps errors generic, sends server-only contract',async()=>{
 const delivery=createCodeDelivery({AUTH_EMAIL_URL:'https://gateway.example/send',AUTH_EMAIL_TOKEN:'secret'},async(url,options)=>{assert.equal(options.headers.Authorization,'Bearer secret');assert.equal(JSON.parse(options.body).to,'a@example.com');return {ok:true};});
 assert.equal(delivery.ready('email'),true);assert.equal(delivery.ready('sms'),false);
 await delivery.send({channel:'email',address:'a@example.com',code:'123456',expiresIn:300});
 assert.equal(createCodeDelivery({AUTH_EMAIL_URL:'http://gateway.example/send',AUTH_EMAIL_TOKEN:'secret'}).ready('email'),false);
});

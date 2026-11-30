import {aliyunSmsReady,sendAliyunSms} from './aliyun-sms.mjs';
import {randomInt,randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export function normalizeContact(input){
 const value=String(input||'').trim();
 if(value.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(value))return {channel:'email',address:value.toLowerCase()};
 const phone=value.replace(/[\s-]/g,'').replace(/^(?:\+86|0086)/,'');
 if(/^1[3-9]\d{9}$/.test(phone))return {channel:'sms',address:'+86'+phone};
 fail(400,'请输入有效邮箱或中国大陆手机号。');
}
export function createCodeDelivery(env=process.env,fetcher=fetch){
 function config(channel){const prefix=channel==='sms'?'AUTH_SMS':'AUTH_EMAIL';const url=env[prefix+'_URL'],token=env[prefix+'_TOKEN'];if(!url||!token)return null;let parsed;try{parsed=new URL(url);}catch{return null;}return parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.search&&!parsed.hash?{url,token}:null;}
 return {ready:channel=>channel==='sms'&&env.AUTH_SMS_PROVIDER==='aliyun'?aliyunSmsReady(env):!!config(channel),async send({channel,address,code,expiresIn}){
  if(channel==='sms'&&env.AUTH_SMS_PROVIDER==='aliyun')return sendAliyunSms(env,{address,code},fetcher);
  const target=config(channel);if(!target)fail(503,channel==='sms'?'短信验证码服务尚未配置，请使用原账号密码登录。':'邮件验证码服务尚未配置，请使用原账号密码登录。');
  let response;try{response=await fetcher(target.url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+target.token},body:JSON.stringify({channel,to:address,code,expiresIn,purpose:'login'}),signal:AbortSignal.timeout(15000),redirect:'error'});}catch{fail(503,'验证码发送失败，请稍后重试。');}
  if(!response.ok)fail(503,'验证码发送失败，请稍后重试。');
 }};
}
export function createOtp({delivery=createCodeDelivery(),clock=Date.now}={}){
 const secret=randomBytes(32),records=new Map(),limits=new Map(),cooldowns=new Map();
 const digest=value=>createHmac('sha256',secret).update(value).digest();
 const key=contact=>digest(contact.channel+':'+contact.address).toString('hex');
 function sweep(){const now=clock();for(const [k,until]of cooldowns)if(until<=now)cooldowns.delete(k);for(const [k,r]of records)if(r.expires<=now)records.delete(k);for(const [k,r]of limits)if(r.until<=now)limits.delete(k);}
 function quota(k,max,window){const r=limits.get(k)||{count:0,until:clock()+window};if(r.count>=max)fail(429,'验证码请求过于频繁，请稍后重试。');r.count++;limits.set(k,r);}
 return {status:()=>({sms:delivery.ready('sms'),email:delivery.ready('email')}),async send(input,ip){
  sweep();const contact=normalizeContact(input),k=key(contact);
  if(!delivery.ready(contact.channel))fail(503,contact.channel==='sms'?'短信验证码服务尚未配置，请使用原账号密码登录。':'邮件验证码服务尚未配置，请使用原账号密码登录。');
  if(cooldowns.get(k)>clock())fail(429,'请等待 '+Math.ceil((cooldowns.get(k)-clock())/1000)+' 秒后再获取验证码。');
  quota('send-ip:'+digest(String(ip)).toString('hex'),10,15*60000);quota('send:'+k,5,3600000);quota('global-send',500,3600000);
  const code=String(randomInt(100000,1000000)),r={hash:digest(k+':'+code),expires:clock()+300000,retryAt:clock()+180000,attempts:0,pending:true};records.set(k,r);cooldowns.set(k,r.retryAt);
  try{await delivery.send({...contact,code,expiresIn:300});r.pending=false;}catch(e){if(records.get(k)===r){records.delete(k);cooldowns.delete(k);}throw e;}
  return {ok:true,retryAfter:180,expiresIn:300};
 },verify(input,code,ip){
  sweep();const contact=normalizeContact(input),k=key(contact),r=records.get(k);
  quota('verify-ip:'+digest(String(ip)).toString('hex'),30,15*60000);
  if(!r||r.pending)fail(400,'验证码无效或已过期，请重新获取。');
  r.attempts++;const entered=digest(k+':'+String(code||''));
  if(!/^\d{6}$/.test(String(code))||!timingSafeEqual(entered,r.hash)){if(r.attempts>=5)records.delete(k);fail(400,'验证码错误，请重新输入或获取。');}
  records.delete(k);return contact;
 }};
}

import {createHmac,randomUUID} from 'node:crypto';
const encode=value=>encodeURIComponent(String(value)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const fail=message=>{throw Object.assign(new Error(message),{status:503});};
export function aliyunSmsReady(env){return !!(env.ALIYUN_ACCESS_KEY_ID&&env.ALIYUN_ACCESS_KEY_SECRET&&env.ALIYUN_SMS_SIGN_NAME&&/^SMS_\d+$/.test(env.ALIYUN_SMS_TEMPLATE_CODE||'')&&/^[A-Za-z][A-Za-z0-9_]*$/.test(env.ALIYUN_SMS_CODE_VARIABLE||'code'));}
export function smsRequest(env,{address,code},timestamp=new Date().toISOString().replace(/\.\d{3}Z$/,'Z'),nonce=randomUUID()){
 if(!/^\+861[3-9]\d{9}$/.test(address)||!/^\d{6}$/.test(code))throw Error('短信参数无效。');
 const params={AccessKeyId:env.ALIYUN_ACCESS_KEY_ID,Action:'SendSms',Format:'JSON',PhoneNumbers:address.slice(3),RegionId:'cn-hangzhou',SignName:env.ALIYUN_SMS_SIGN_NAME,SignatureMethod:'HMAC-SHA1',SignatureNonce:nonce,SignatureVersion:'1.0',TemplateCode:env.ALIYUN_SMS_TEMPLATE_CODE,TemplateParam:JSON.stringify({[env.ALIYUN_SMS_CODE_VARIABLE||'code']:code}),Timestamp:timestamp,Version:'2017-05-25',...(env.ALIYUN_SECURITY_TOKEN?{SecurityToken:env.ALIYUN_SECURITY_TOKEN}:{})};
 const canonical=Object.keys(params).sort().map(k=>encode(k)+'='+encode(params[k])).join('&');
 const signature=createHmac('sha1',env.ALIYUN_ACCESS_KEY_SECRET+'&').update('POST&%2F&'+encode(canonical)).digest('base64');
 return canonical+'&Signature='+encode(signature);
}
export async function sendAliyunSms(env,message,fetcher=fetch){
 if(!aliyunSmsReady(env))fail('阿里云短信配置未完成，请联系管理员。');
 let response,data;
 try{response=await fetcher('https://dysmsapi.aliyuncs.com/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:smsRequest(env,message),signal:AbortSignal.timeout(15000),redirect:'error'});data=await response.json();}catch{fail('短信发送失败，请稍后重试。');}
 if(!response.ok||data.Code!=='OK'){
  const messages={'isv.BUSINESS_LIMIT_CONTROL':'短信请求过于频繁，请稍后重试。','isv.AMOUNT_NOT_ENOUGH':'短信服务余额不足，请联系管理员。','isv.SMS_SIGNATURE_ILLEGAL':'短信签名配置异常，请联系管理员。','isv.SMS_TEMPLATE_ILLEGAL':'短信模板配置异常，请联系管理员。','InvalidAccessKeyId.NotFound':'短信服务凭证异常，请联系管理员。','SignatureDoesNotMatch':'短信服务凭证异常，请联系管理员。','isv.RAM_PERMISSION_DENY':'短信服务权限不足，请联系管理员。'};
  Object.assign(messages,{'isv.SMS_SIGNATURE_SCENE_ILLEGAL':'短信签名与使用场景不匹配，请在阿里云检查签名用途。','isv.SMS_TEMPLATE_NOT_EXIST':'短信模板不存在或不属于当前账号。','isv.SMS_SIGNATURE_NOT_EXIST':'短信签名不存在或不属于当前账号。','isv.SMS_TEMPLATE_MISMATCH':'验证码变量与短信模板不一致，请检查模板参数。','isv.TEMPLATE_MISSING_PARAMETERS':'短信模板缺少参数，请检查模板中的全部变量。','isv.TEMPLATE_PARAMS_ILLEGAL':'短信模板参数格式不正确。','isv.SMS_SIGNATURE_NOT_MATCH':'短信签名与模板未正确关联。','isv.ACCOUNT_NOT_EXISTS':'当前阿里云账号尚未开通短信服务。','isv.ACCOUNT_ABNORMAL':'阿里云短信账号状态异常，请检查控制台。','isv.MOBILE_NUMBER_ILLEGAL':'手机号格式不正确。','isv.MOBILE_NUMBER_NOT_SUPPORT':'当前手机号暂不支持短信发送。','isv.INVALID_PARAMETERS':'短信请求参数不符合要求。','isv.SMS_TEST_NUMBER_LIMIT':'当前为短信测试模式，请先在阿里云绑定测试手机号。','isp.RAM_PERMISSION_DENY':'RAM 用户缺少短信发送权限。','Forbidden.RAM':'RAM 用户缺少短信发送权限。','InvalidAccessKeyId':'短信服务凭证不存在或已停用。','InvalidTimeStamp.Expired':'服务器时间偏差过大，请同步系统时间。'});
  // Expose only the provider's bounded identifier, never its raw message or request body.
  const code=typeof data.Code==='string'&&/^[A-Za-z][A-Za-z0-9_.-]{0,99}$/.test(data.Code)?data.Code:'HTTP_'+response.status;
  fail((messages[code]||'阿里云未受理短信，请按错误码检查短信控制台。')+'（错误码：'+code+'）');
 }
}

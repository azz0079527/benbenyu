export function modelRequestError(error){
 const code=error?.cause?.code||error?.code||'';
 if(error?.name==='TimeoutError'||error?.name==='AbortError')return Object.assign(new Error('等待模型服务返回超时，本次未取得结果。请稍后重试。',{cause:error}),{name:error.name});
 if(error instanceof TypeError&&/fetch failed|terminated|network/i.test(error.message)||/^(?:UND_ERR_|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|CERT_|ERR_TLS)/.test(code)){
  const reason=/ENOTFOUND|EAI_AGAIN/.test(code)?'模型服务地址解析失败':/TIMEOUT|ETIMEDOUT/.test(code)?'连接模型服务超时':/CERT_|ERR_TLS/.test(code)?'模型服务的安全连接失败':'与模型服务的连接失败或中断';
  return new Error(reason+'，本次未取得结果，商品资料已保留。请稍后重试。',{cause:error});
 }
 return error;
}

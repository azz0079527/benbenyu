// Accept complete JSON enclosed in prose/fences without altering its contents.
// Never guess missing fields or repair a truncated response.
export function parseModelJson(response) {
 const choice=response?.choices?.[0],message=choice?.message;
 const content=message?.content;
 const diagnostic={finishReason:choice?.finish_reason||null,contentLength:typeof content==='string'?content.length:0,outputTokens:response?.usage?.completion_tokens??response?.usage?.output_tokens??null};
 const fail=(code,text)=>{throw Object.assign(new Error(text),{code,diagnostic});};
 if(choice?.finish_reason==='length')fail('MODEL_JSON_TRUNCATED','模型返回的方案被截断，未保存不完整内容。请减少本次出图数量后重新策划。');
 if(choice?.finish_reason==='content_filter'||message?.refusal)fail('MODEL_JSON_REFUSED','模型未能提供策划内容，请检查商品资料或更换文本模型后重试。');
 if(typeof content!=='string'||!content.trim())fail('MODEL_JSON_EMPTY','文本模型未返回可用内容。');
 const source=content.trim().replace(/^\uFEFF/,'');
 const parse=text=>{try{const value=JSON.parse(text);return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}};
 const direct=parse(source);if(direct)return direct;
 // Scan only top-level balanced structures, respecting quotes and escapes.
 const candidates=[];let start=-1,stack=[],quoted=false,escaped=false;
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(start<0){if(ch==='{'||ch==='['){start=i;stack=[ch];quoted=false;escaped=false;}continue;}
  if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue;}
  if(ch==='"'){quoted=true;continue;}
  if(ch==='{'||ch==='[')stack.push(ch);
  else if(ch==='}'||ch===']'){
   if(stack.at(-1)!==(ch==='}'?'{':'[')){start=-1;stack=[];continue;}
   stack.pop();if(!stack.length){const value=parse(source.slice(start,i+1));if(value)candidates.push(value);start=-1;}
  }
 }
 if(candidates.length===1&&start<0)return candidates[0];
 fail('MODEL_JSON_INVALID','模型返回的方案格式不完整或存在错误，未保存该方案。请重新策划或更换文本模型。');
}

import {boundedCommerceFetch,parseCommerceProducts,commerceUrl,commercePageFailure} from '../lib/commerce-references.mjs';
import {writeFile} from 'node:fs/promises';
const records=[];
for(const url of ['https://www.amazon.com/dp/B08H8914QR','https://item.jd.com/100012043978.html']){
 const hops=[];let record={requestedUrl:url,hops};
 try{const r=await boundedCommerceFetch(url,{signal:AbortSignal.timeout(45000),onResponse:h=>hops.push(h)});const html=r.bytes.toString('utf8'),sources=parseCommerceProducts(html,r.url);record={...record,status:r.status,finalUrl:r.url,bytes:r.bytes.length,blockReason:commercePageFailure(html,r.url),sources:sources.map(s=>({...s,imageHost:new URL(s.imageUrl).hostname,imageAllowed:!!commerceUrl(s.imageUrl,{image:true})})),enteredSources:sources.length>0};}
 catch(e){record={...record,error:e.message,cause:e.cause?.message||'',status:hops.at(-1)?.status??null,finalUrl:hops.at(-1)?.url||null,redirectTarget:hops.at(-1)?.location||'',redirectAllowed:hops.at(-1)?.location?!!commerceUrl(hops.at(-1).location,{base:hops.at(-1).url}):null,bytes:null,sources:[],enteredSources:false};}
 records.push(record);console.log(JSON.stringify(record));
}
await writeFile('D:/电商/APP/codex/4318公开页检查-20261117/真实页探测.json',JSON.stringify({checkedAt:new Date().toISOString(),modelCalls:0,imageModelCalls:0,records},null,2));

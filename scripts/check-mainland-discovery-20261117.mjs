import {searchVisualReferences} from '../lib/web-research.mjs';
import {writeFile} from 'node:fs/promises';
const input={market:'中国大陆',platform:'抖音电商',language:'简体中文',product:'啤酒杯',researchLinks:''};
const requests=[];
const fetcher=async(url,options)=>{try{const r=await fetch(url,options);requests.push({url:String(url),status:r.status,location:r.headers.get('location')||''});return r;}catch(e){requests.push({url:String(url),error:e.message});throw e;}};
const r=await searchVisualReferences(input,{fetcher});
const result={...r,sources:r.sources.map(({_imageBytes,...s})=>({...s,imageBytes:_imageBytes?.length||0}))};
await writeFile('D:/电商/APP/codex/4318市场自动发现-20261117/大陆自动发现.json',JSON.stringify({checkedAt:new Date().toISOString(),input,externalModelCalls:0,requests,result},null,2));console.log(JSON.stringify({requests,result}));

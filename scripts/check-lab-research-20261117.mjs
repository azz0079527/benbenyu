import {searchVisualReferences} from '../lib/web-research.mjs';
import {writeFile} from 'node:fs/promises';
const result=await searchVisualReferences({product:'啤酒杯',market:'中国大陆',platform:'抖音电商',researchLinks:''});
const safe={...result,sources:result.sources.map(({_imageBytes,...s})=>({...s,imageBytes:_imageBytes?.length||0}))};
await writeFile('D:/电商/APP/codex/4318接入检查-20261117/联网检索.json',JSON.stringify({checkedAt:new Date().toISOString(),modelCalls:0,imageModelCalls:0,result:safe},null,2));
console.log(JSON.stringify(safe));

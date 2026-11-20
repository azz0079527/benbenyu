import {searchVisualReferences} from '../lib/web-research.mjs';
import {writeFile} from 'node:fs/promises';
const input={product:'啤酒杯',researchLinks:'https://www.amazon.com/dp/B08H8914QR'};
const r=await searchVisualReferences(input);
const result={...r,sources:r.sources.map(({_imageBytes,...s})=>({...s,imageBytes:_imageBytes?.length||0}))};
await writeFile('D:/电商/APP/codex/4318中文类别匹配-20261117/中文商品真实采集.json',JSON.stringify({checkedAt:new Date().toISOString(),input,externalTextCalls:0,imageModelCalls:0,result},null,2));console.log(JSON.stringify(result));

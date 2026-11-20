import {searchVisualReferences} from '../lib/web-research.mjs';
import {writeFile} from 'node:fs/promises';
const r=await searchVisualReferences({product:'Beer',researchLinks:'https://www.amazon.com/dp/B08H8914QR'});
const safe={...r,sources:r.sources.map(({_imageBytes,...s})=>({...s,imageBytes:_imageBytes?.length||0}))};
await writeFile('D:/电商/APP/codex/4318公开页检查-20261117/真实来源采集.json',JSON.stringify({checkedAt:new Date().toISOString(),note:'Beer 是已读到商品标题对应的啤酒杯品类词，用于相关性过滤；不更改用户企划，不调用模型',textModelCalls:0,imageModelCalls:0,result:safe},null,2));console.log(JSON.stringify(safe));

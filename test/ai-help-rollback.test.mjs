import test from 'node:test';
import assert from 'node:assert/strict';
import {productBriefPrompt,formatProductBrief} from '../lib/product-brief.mjs';
test('rollback uses the original five-field rules without new recognition protocols',()=>{
 const p={kind:'sets',product:'杯子',assetIds:['a'],brief:'容量500ml'};
 const prompt=productBriefPrompt(p);
 for(const phrase of ['树皮状肌理','带把手啤酒杯','第一卖点优先回答','品类与场景联动','3–5 种材质','sellingPoints'])assert.ok(prompt.includes(phrase));
 assert.doesNotMatch(prompt,/category_extra|core_selling_points|sellingPointAnalysis|source_ref|visual_basis/);
 const out={product:'树皮状肌理带把手啤酒杯',sellingPoints:'自然肌理与餐桌搭配',audience:'建议：注重杯具搭配的人群',scenarios:'建议：朋友小聚搭配餐食',specs:'容量：500ml',reviewNotes:null,materialRecommendations:[{name:'玻璃',reason:'常见材质，待确认'}]};
 const result=formatProductBrief(out,'','',p,{legacy:true});
 assert.match(result.brief,/容量：500ml/);assert.equal(result.materialRecommendations.length,1);assert.equal(result.productUnderstanding,undefined);
});

test('套图帮写依据当前平台输出单独的风格建议，参数与核对提醒保持独立',()=>{
 const p={kind:'sets',market:'中国大陆',platform:'抖音电商',language:'简体中文',brief:'容量：500ml\n\n6. 目标平台及平台风格\n旧平台分析'};
 const prompt=productBriefPrompt(p);
 assert.match(prompt,/销售平台：抖音电商/);
 assert.match(prompt,/platformStyle/);
 assert.doesNotMatch(prompt,/旧平台分析/);
 const out={product:'玻璃杯',sellingPoints:'纹理清楚',audience:'注重餐桌搭配的人群',scenarios:'朋友聚餐',specs:'容量：500ml',reviewNotes:'重量看不清',platformStyle:'语气口语化，先展示纹理在餐桌自然光下的效果。'};
 const result=formatProductBrief(out,'','',p,{legacy:true});
 assert.match(result.brief,/6\. 目标平台及平台风格\n目标平台为抖音电商，目标市场为中国大陆。语气口语化/);
 assert.equal(result.specs,'容量：500ml');
 assert.equal(result.reviewNotes,'重量看不清');
 assert.doesNotMatch(formatProductBrief(out,'','',{...p,kind:'aplus'},{legacy:true}).brief,/目标平台及平台风格/);
});

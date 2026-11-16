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

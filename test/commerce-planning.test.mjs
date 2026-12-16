import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {commerceEvidence,commercePlanningGuidance} from '../lib/commerce-planning.mjs';
import {galleryFields,presetPlan,galleryPrompt,snapshotBatch} from '../lib/gallery.mjs';
import {skuRecommendationPrompt,skuRewritePrompt} from '../lib/sku.mjs';
import {productBriefPrompt} from '../lib/product-brief.mjs';
import {explorationReviewPrompt} from '../lib/exploration.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
function project(){const b={id:'p',kind:'sets',product:'纹理杯',brief:'3. 适用人群\n建议：喜欢容量500ml的用户\n\n5. 具体参数\n规格 1：容量500ml；高度158.5±1mm\n规格 2：容量470ml\n规格 10：容量999ml\n\n资料核对提醒\n规格 1：容量待核对',material:'钠钙玻璃',assetIds:['a','b','spec'],assetPurposes:{spec:'spec'},multiSku:true,skus:[{id:'one',name:'规格 1',assetIds:['a'],specs:'容量510ml'},{id:'two',name:'规格 2',assetIds:['b'],specs:''}],mainCount:1,detailCount:3,ratio:'1:1',quality:'auto',mode:'demo',platform:'抖音电商'};return {...b,...galleryFields(b,{},config)};}
test('来源保留精确SKU归属与冲突，不串用相似名称、人群建议或核对提醒',()=>{
 const p=project(),copy=structuredClone(p),e=commerceEvidence(p);
 assert.deepEqual(e.skuSources[0].namedBriefLines,['规格 1：容量500ml；高度158.5±1mm']);assert.equal(e.skuSources[0].independentSpecs,'容量510ml');
 assert.deepEqual(e.skuSources[1].namedBriefLines,['规格 2：容量470ml']);assert.equal(e.skuSources[1].independentSpecs,'');
 assert.deepEqual(commerceEvidence(p,{skuIds:['two'],referenceAssetIds:['b']}).skuSources.map(s=>s.id),['two']);
 assert.equal(e.references[2].purpose,'参数资料，仅提取信息，不参考视觉样式');assert.deepEqual(p,copy);
 p.skus[1].name='规格 1';assert.deepEqual(commerceEvidence(p).skuSources[0].namedBriefLines,[]);
});
test('商品理解、策划、推荐、重写、探索检查和实际生图共享来源与手机阅读边界',()=>{
 const p=project();Object.assign(p,presetPlan(p,config));
 assert.match(productBriefPrompt(p),/可见特色、合理建议与待确认/);
 const prompts=[galleryPrompt(p),skuRecommendationPrompt(p),skuRewritePrompt(p,p.cards[0]),explorationReviewPrompt(p,{cards:p.cards,globalVisualDirection:'自然'})];
 for(const s of prompts){assert.doesNotMatch(s,/联网|电商案例参考|历史检索/);assert.match(s,/以约375px展示宽度/);assert.match(s,/不建立“某卖点必用某构图”的固定映射/);assert.match(s,/不擅自选值/);}
 assert.match(galleryPrompt(p),/调性、质感、布光、色彩、字体、构图六方面/);
 assert.doesNotMatch(skuRewritePrompt(p,p.cards[0]),/最终仍输出传播主题/);
 const jobs=snapshotBatch(p,p.cards,{}).jobs;for(const j of jobs){assert.match(j.prompt,/手机端清晰可读/);assert.doesNotMatch(j.prompt,/最终仍输出传播主题/);assert.ok(j.prompt.startsWith('生成一张'));assert.equal(j.execution.includesSharedPlan,false);}
 assert.equal(commercePlanningGuidance({kind:'clothing'}),'');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutQualityGuidance} from '../lib/layout-quality.mjs';
import {commercePlanningGuidance} from '../lib/commerce-planning.mjs';
import {textEditBatch} from '../lib/image-text-edit.mjs';
test('layout preflight is shared by planning and task rewrite but cannot redesign approved execution',()=>{
 const p={kind:'sets',assetIds:[],language:'无文案'};
 for(const stage of ['plan','task']){const prompt=commercePlanningGuidance(p,{stage});assert.match(prompt,/完整可辨不等于顶天立地/);assert.match(prompt,/大小变化须由合理透视解释/);assert.match(prompt,/明确新增信息/);assert.match(prompt,/用户明确要求优先/);}
 assert.equal(layoutQualityGuidance(p,{stage:'generation'}),'');assert.equal(layoutQualityGuidance({kind:'aplus'}),'');
 assert.doesNotMatch(commercePlanningGuidance(p,{stage:'generation'}),/版式与信息价值预检/);
});
test('image correction preserves source and sends original product references without affecting text-only edits',()=>{
 const source={id:'j',projectId:'p',status:'succeeded',mode:'live',size:'2048x2048',title:'主图',task:{skuIds:['sku']}},asset={id:'generated',source:'ai',mime:'image/png'},project={id:'p',kind:'sets',assetIds:['product']};
 const result=textEditBatch(source,asset,project,{mode:'image',instructions:'标题改为中等字重，保留准确文案'},['product','product','generated']);
 const job=result.jobs[0];assert.deepEqual(job.assetIds,['generated','product']);assert.deepEqual(job.task.referenceAssetIds,job.assetIds);assert.match(job.prompt,/第1张是待编辑/);assert.match(job.prompt,/最初的商品原图/);assert.equal(job.textEdit.sourceJobId,'j');assert.deepEqual(job.task.skuIds,['sku']);assert.equal(job.size,source.size);assert.equal(source.resultId,undefined);
 const text=textEditBatch(source,asset,project,{original:'原文',replacement:'新文'},['product']);assert.deepEqual(text.jobs[0].assetIds,['generated']);assert.match(text.jobs[0].prompt,/唯一参考图/);
});

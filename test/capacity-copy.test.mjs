import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {capacityCopyGuidance} from '../lib/capacity-copy.mjs';
import {galleryFields,presetPlan,galleryPrompt,snapshotBatch} from '../lib/gallery.mjs';
import {skuRecommendationPrompt,skuRewritePrompt} from '../lib/sku.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
test('容量规则进入单款策划和实际生图，覆盖旧角落容量要求',()=>{
 const raw={id:'p',kind:'sets',assetIds:['a'],product:'杯',brief:'容量已确认',mainCount:1,detailCount:1};
 const p={...raw,...galleryFields(raw,{},config)};Object.assign(p,presetPlan(p,config));
 assert.match(galleryPrompt(p),/普通主图默认不添加容量文字/);
 p.cards[0].prompt='纹理特写，右下角写容量';
 const {jobs}=snapshotBatch(p,[p.cards[0]],{});
 assert.match(jobs[0].prompt,/不在角落自动补容量/);assert.ok(!jobs[0].prompt.includes(capacityCopyGuidance(p)));
 assert.match(jobs[0].prompt,/缺失数值不补写/);
 assert.equal(capacityCopyGuidance({kind:'clothing'}),'');
});
test('多款推荐与单图重写共享容量归属、未知数据和无文案规则',()=>{
 const p={kind:'sets',multiSku:true,assetIds:['a','b'],skus:[{id:'a',name:'大杯',assetIds:['a']},{id:'b',name:'小杯',assetIds:['b']}],cards:[{id:'c',index:0,skuIds:['a','b'],referenceAssetIds:['a','b'],prompt:'旧方案'}]};
 for(const prompt of [skuRecommendationPrompt(p),skuRewritePrompt(p,p.cards[0])]){
  assert.match(prompt,/一一对应/);assert.match(prompt,/未提供则不标注/);assert.match(prompt,/无文案设置优先/);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lightingRecommendation,commercialVisualPrompt,normalizeCommercialVisual,commercialVisualGuidance} from '../lib/commercial-visual-system.mjs';
import {galleryFields,galleryPrompt,structuredPlan,snapshotBatch} from '../lib/gallery.mjs';
import {explorationSeed} from '../lib/exploration.mjs';
import {marketingReviewPrompt} from '../lib/marketing-review.mjs';
import {commercialVisualFixture} from './helpers/creative-strategy.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
const input={id:'p',kind:'sets',product:'玻璃杯',material:'玻璃',brief:'已提供高度20cm',assetIds:['a'],assetPurposes:{},mainCount:1,detailCount:0,ratio:'1:1',language:'无文案',planningMode:'free',freeTypes:[{id:'p',typeId:'poster',count:1}]};
const p={...input,...galleryFields(input,{},config)};
test('lighting uses supplied material and category suggestions remain suggestions',()=>{
 assert.equal(lightingRecommendation(p).family,'transparent');
 assert.equal(lightingRecommendation({...p,material:''}).basis,'visual-assessment-needed');
 assert.equal(lightingRecommendation({...p,material:'金属'}).family,'reflective');
 assert.equal(lightingRecommendation({...p,material:'',product:'生鲜水果'}).basis,'category-suggestion');
 assert.match(commercialVisualPrompt(p),/不固定5张或全部1:1/);
 assert.match(commercialVisualPrompt(p),/本轮无文案/);
});
test('visual report requires complete fixed fields; stale inputs stop propagating design',()=>{
 const out=commercialVisualFixture();
 assert.throws(()=>normalizeCommercialVisual({},p,{required:true}),/未完整返回/);
 const bad=structuredClone(out);delete bad.productReport['产品参数提取'];
 assert.throws(()=>normalizeCommercialVisual(bad,p),/未完整返回/);
 const profile=normalizeCommercialVisual(out,p);assert.match(profile.visualSystem['字体规范'],/无文案/);
 const project={...p,commercialVisual:profile};assert.match(commercialVisualGuidance(project),/测试设计建议/);
 assert.equal(commercialVisualGuidance({...project,material:'金属'}),'');
 assert.equal(commercialVisualGuidance({...project,brief:'更改参数'}),'');
 assert.equal(explorationSeed(project,[],'r','new','now').commercialVisual,undefined);
});
test('rolled-back planning ignores retired reports and keeps standalone tasks',()=>{
 const out={...commercialVisualFixture(),globalVisualDirection:'测试统一方向',items:[{name:'营销主图',role:'商品识别',prompt:'空杯的干净展示',referenceImageNumbers:[1]}]};
 const plan=structuredPlan(out,p,config);
 assert.equal(plan.commercialVisual,null);
 assert.doesNotMatch(marketingReviewPrompt({...p,commercialVisual:normalizeCommercialVisual(out,p)},plan),/测试设计建议/);
 const batch=snapshotBatch({...p,...plan},plan.cards,{});
 assert.ok(batch.jobs[0].prompt.includes(plan.cards[0].prompt));
 assert.equal(structuredPlan({...out,visualSystem:{},productReport:null},p,config).commercialVisual,null);
 const prompt=galleryPrompt(p);
 assert.doesNotMatch(prompt,/visualSystem|productReport|产品专属视觉策划三步结构|按本轮协议记录视觉体系/);
 for(const phrase of ['传播主题','创意概念','视觉识别','每屏分工','creativeStrategy','无文案'])assert.ok(prompt.includes(phrase));
});
test('retired report no longer appears in planning UI or production validation',async()=>{
 const ui=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(ui,/commercialVisualDetails|查看视觉体系与产品信息报告/);
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(server,/requireVisual:/);
});

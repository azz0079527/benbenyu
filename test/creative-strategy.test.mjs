import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strategySources,strategyPlanningPrompt,normalizeCreativeStrategy,strategyExecutionGuidance} from '../lib/creative-strategy.mjs';
import {galleryFields,galleryPrompt,structuredPlan,snapshotBatch} from '../lib/gallery.mjs';
import {explorationSeed} from '../lib/exploration.mjs';
import {marketingReviewPrompt} from '../lib/marketing-review.mjs';
import {visualReviewPrompt} from '../lib/visual-review.mjs';
import {strategyFixture} from './helpers/creative-strategy.mjs';
import vm from 'node:vm';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
const input={id:'p',kind:'sets',product:'杯',brief:'1. 产品名称\n杯\n2. 核心卖点\n透明杯身\n3. 适用人群\n喜欢餐桌搭配的人\n4. 期望场景\n建议：聚会\n5. 具体参数\n高度：20cm',analysisSource:'ai',style:'空杯，不加人物',assetIds:['a','spec'],assetPurposes:{spec:'spec'},mainCount:1,detailCount:0,ratio:'1:1',quality:'auto',language:'简体中文',planningMode:'free',freeTypes:[{id:'p',typeId:'poster',count:1}]};
const p={...input,...galleryFields(input,{},config)};
const response=()=>({creativeStrategy:strategyFixture(),globalVisualDirection:'传播主题：测试主题',items:[{name:'主图',role:'让人了解配色',prompt:'空杯与简洁环境',referenceImageNumbers:[1]}]});
test('AI suggestions and external cases remain inspiration, user preferences stay explicit',()=>{
 const sources=strategySources({...p,webResearch:{scope:'commerce-images',status:'succeeded',sources:[{analysis:{takeaway:'可参考双杯'}}]}});
 assert.equal(sources.find(s=>s.text==='喜欢餐桌搭配的人').kind,'inspiration');
 assert.equal(sources.find(s=>s.id==='case-1').kind,'external-inspiration');assert.equal(sources.find(s=>s.id==='preference').kind,'explicit-preference');assert.equal(sources.find(s=>s.id==='image-2').kind,'parameter-image');
 assert.match(strategyPlanningPrompt(p),/不能只换颜色或措辞/);assert.match(galleryPrompt(p),/creativeStrategy/);
});
test('new planning requires strategy comparison, validates sources and refuses missing or duplicated choices',()=>{
 const good=response();const plan=structuredPlan(good,p,config,{requireStrategy:true});assert.equal(plan.creativeStrategy.status,'hypothesis');assert.equal(plan.creativeStrategy.directions.length,2);
 assert.throws(()=>structuredPlan({...good,creativeStrategy:undefined},p,config,{requireStrategy:true}),/未返回购买动机/);
 for(const mutate of [s=>s.evidence[0].sourceId='fake',s=>s.directions[0].basis=['fake'],s=>s.directions.pop(),s=>s.selectedId='fake',s=>s.directions[1].motivation=s.directions[0].motivation,s=>delete s.directions[0].checks,s=>s.uncertainties=[]]){const bad=strategyFixture();mutate(bad);assert.throws(()=>normalizeCreativeStrategy(bad,p));}
 assert.equal(normalizeCreativeStrategy(null,p),null);
 const inspirationOnly=strategyFixture();inspirationOnly.directions[0].basis=['brief-7'];assert.throws(()=>normalizeCreativeStrategy(inspirationOnly,p));
 const mismatch=response();mismatch.globalVisualDirection='传播主题：旧主题\n\n创意概念：简洁画面';const aligned=structuredPlan(mismatch,p,config,{requireStrategy:true});assert.match(aligned.globalVisualDirection,/传播主题：测试主题/);assert.doesNotMatch(aligned.globalVisualDirection,/旧主题/);
});
test('strategy survives reviews and batch snapshots, but changed input and new exploration cannot silently reuse it',()=>{
 const plan=structuredPlan(response(),p,config,{requireStrategy:true}),project={...p,...plan};
 assert.match(marketingReviewPrompt(p,plan),/本轮已选策略/);
 const batch=snapshotBatch(project,plan.cards,{});assert.equal(batch.batch.snapshot.creativeStrategy.selectedId,'a');assert.doesNotMatch(batch.jobs[0].prompt,/表达自己的餐桌审美/);assert.ok(batch.jobs[0].prompt.includes(plan.cards[0].prompt));assert.match(visualReviewPrompt(project,batch.jobs[0]),/不强行重复相同场景/);
 assert.equal(strategyExecutionGuidance({...project,brief:'新资料'}),'');
 assert.equal(explorationSeed(project,[],'request','new','now').creativeStrategy,undefined);
 assert.ok(project.creativeStrategy);
});
test('strategy explanation renders comparison, assumptions and escaped source material',async()=>{
 const code=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const context=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto});vm.runInContext(code,context);
 const strategy=normalizeCreativeStrategy(strategyFixture(),p);strategy.evidence[0].observation='<img onerror=bad>';
 context.project={...p,creativeStrategy:strategy};
 const html=vm.runInContext('strategyDetails(project)',context);assert.match(html,/查看策划依据与方向比较/);assert.match(html,/不是市场调研结论/);assert.match(html,/已选方向/);assert.match(html,/比较方向/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img onerror/);
});

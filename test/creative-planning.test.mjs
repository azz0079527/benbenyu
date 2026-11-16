import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {galleryPrompt,presetPlan,snapshotBatch,creativeDirectionGuidance} from '../lib/gallery.mjs';
import {visualStylePrompt} from '../lib/product-brief.mjs';
import {visualCoherenceGuidance} from '../lib/visual-coherence.mjs';
import {explorationReviewPrompt} from '../lib/exploration.mjs';
test('视觉探索是可延展母题，策划包含传播主题、文案与独立画面，执行保持优先级',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const p={id:'p',name:'夜灯',product:'硅胶小夜灯',brief:'材质：硅胶',style:'暮蓝床头，商品右侧',styleDirections:[{id:'direction-1'}],selectedStyleDirectionId:'direction-1',assetIds:['a'],platform:'1688',market:'中国大陆',language:'简体中文',planningMode:'smart',mainCount:1,detailCount:3,mainRatio:'1:1',detailRatio:'3:4',resolution:'1K',ratio:'1:1',quality:'auto',mode:'demo'};
 const prompt=galleryPrompt(p);
 assert.match(prompt,/创意母题/);assert.match(prompt,/主副标题的准确文字/);assert.match(prompt,/不凑四大优势/);assert.match(prompt,/不能暗示未确认的实际功效/);
 assert.match(prompt,/通常总计 180–300 个汉字/);
 assert.match(prompt,/传播主题、创意概念、视觉识别、每屏分工/);
 assert.match(prompt,/不强制每图加手、加人或加道具/);
 assert.match(prompt,/自由组合中所选参数图仍需保留/);
 assert.match(prompt,/细节放大必须是同一商品相同部位的等比例观察/);
 assert.match(visualStylePrompt(p),/2–3 种相关但不同的场景/);
 const plan=presetPlan(p,config),jobs=snapshotBatch({...p,...plan},plan.cards,{imageModel:'mock'}).jobs;
 assert.equal(jobs.length,4);assert.ok(jobs.every(j=>j.prompt.includes('局部任务的具体构图和场景优先')));
 assert.match(creativeDirectionGuidance({...p,selectedStyleDirectionId:'custom'}),/用户明确要求的构图/);
 const noCopy=galleryPrompt({...p,language:'无文案'});assert.match(noCopy,/不添加标题/);assert.match(noCopy,/无文案时完全取消文字/);
});

test('整套主题通过真实商品与画面关系联系，逐图不强制重复口号、配色或道具',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const p={id:'p',kind:'sets',product:'纹理杯',brief:'透明玻璃',style:'',assetIds:['a'],planningMode:'smart',mainCount:1,detailCount:3,mainRatio:'1:1',detailRatio:'3:4',resolution:'1K',ratio:'1:1',quality:'auto',mode:'demo'};
 const plan=presetPlan(p,config),guidance=visualCoherenceGuidance(p);
 for(const prompt of [galleryPrompt(p),explorationReviewPrompt(p,plan)]){
  assert.ok(prompt.includes(guidance));
  assert.match(prompt,/不要求后续各图重复同一口号/);
  assert.match(prompt,/不要求每屏全部使用/);
  assert.match(prompt,/不额外强化纹路/);
  assert.match(prompt,/不自动推导舒适、省力、不烫手、防滑/);
  assert.match(prompt,/不固定套用五屏结构/);
 }
 assert.equal(visualCoherenceGuidance({kind:'clothing'}),'');
});

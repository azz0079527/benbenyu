import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileImageExecution} from '../lib/image-execution.mjs';
import {visualReviewPrompt} from '../lib/visual-review.mjs';
import {newPlanSource} from '../lib/copy-provenance.mjs';
import {galleryFields,galleryPrompt,presetPlan,snapshotBatch} from '../lib/gallery.mjs';
import {consumerCopyGuidance} from '../lib/sets-copy.mjs';
import {glassRenderingGuidance} from '../lib/glass-rendering.mjs';

const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
const p={kind:'sets',id:'p',setsCopyWorkflow:true,product:'玻璃水杯',material:'玻璃',assetIds:['a'],style:'',brief:'',language:'简体中文',planningMode:'smart',count:1,confirmedSpecs:[{label:'高度',key:'height',value:'20cm'}]};
const prompt='商品居中，左侧标注高度。';
const card={id:'c',typeId:'specs',cateName:'规格图',prompt,referenceAssetIds:['a'],copyLocked:true,copySource:newPlanSource('test',prompt),lockedCopy:{headline:'杯身尺寸',subheadline:'',paramText:'高度：20cm'}};

test('锁定的规格在出图和成图复核中使用同一单位和文字，不影响后续编辑',()=>{
 const before=structuredClone(card);
 const out=compileImageExecution(p,card).prompt;
 const copy=JSON.stringify({...card.lockedCopy,paramText:'高度：20CM'});
 assert.ok(out.endsWith(copy));assert.match(out,/最高实体顶缘/);
 assert.ok(visualReviewPrompt(p,{task:card}).includes(copy));
 assert.doesNotMatch(visualReviewPrompt(p,{task:card,textEdit:{sourceJobId:'old'}}),/逐字对照本次任务锁定文案/);
 assert.deepEqual(card,before);
});
test('无文案规格图不强加尺寸线或单位',()=>{
 const silent={...p,language:'无文案'};
 const c={...card,prompt:'只展示商品',lockedCopy:{headline:'',subheadline:'',paramText:''}};
 assert.doesNotMatch(compileImageExecution(silent,c).prompt,/最高实体顶缘|20CM|20cm/);
 assert.doesNotMatch(visualReviewPrompt(silent,{task:card}),/逐字对照本次任务锁定文案|尺寸参数图逐项核对/);
 assert.doesNotMatch(galleryPrompt(silent),/文字语种必须返回主标题/);
});
test('不同商品不套用杯具局部或紫色示例，紫色酒杯保留对应约束',()=>{
 for(const product of ['玻璃夜灯','玻璃花瓶','金属收纳架']){
  const item={...p,product,material:product.startsWith('玻璃')?'玻璃':'金属'};
  assert.doesNotMatch(compileImageExecution(item,card).prompt,/淡紫杯脚|杯具方案已有圆形放大区/);
  assert.doesNotMatch(galleryPrompt(item),/淡紫杯脚|杯具方案已有圆形放大区/);
 }
 assert.match(glassRenderingGuidance({...p,product:'淡紫高脚玻璃杯'}),/淡紫杯脚/);
 assert.equal(galleryPrompt(p).split('杯具方案已有圆形放大区').length-1,1);
});
test('中英文标题长度和无文字模式分别处理',()=>{
 assert.match(consumerCopyGuidance('简体中文'),/6–12/);
 assert.doesNotMatch(consumerCopyGuidance('英文'),/6–12/);
 assert.match(consumerCopyGuidance('无文案'),/全为空字符串/);
});
test('A+ 预设卡与独立卡只发送一次成品要求',()=>{
 const a={id:'a',product:'夜灯',brief:'可见暖色光',style:'',language:'无文案',...galleryFields({kind:'aplus',assetIds:['a'],detailRatio:'3:2',resolution:'2K'},{},config),assetIds:['a'],kind:'aplus'};
 const c=presetPlan(a,config).cards[0];
 for(const task of [c,{...c,prompt:'侧面暖色光'}]){
  const out=snapshotBatch(a,[task],{}).jobs[0].prompt;
  assert.equal(out.split('A+ 成品检查').length-1,1);
  assert.match(out,/手机阅读尺寸/);
 }
});


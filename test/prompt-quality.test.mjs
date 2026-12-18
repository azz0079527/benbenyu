import {skuRewritePrompt} from '../lib/sku.mjs';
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
 assert.doesNotMatch(galleryPrompt(silent),/文字语种必须返回主标题|标题所指部位须可见|文字区位置、层级和排版/);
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


function mainPrompt(project,prompt,overrides={}){
 const task={...card,typeId:'poster',cateName:'营销主图',prompt,copySource:newPlanSource('test',prompt),
  lockedCopy:{headline:'新标题',subheadline:'',paramText:''},...overrides};
 return compileImageExecution(project,task).prompt;
}
test('替换旧标题时保留同一行后续构图与光线，正文中只出现一次锁定标题',()=>{
 for(const instruction of ['主标题：旧标题。','左上角写上「旧标题」，','副标题：“旧标题，旧卖点。”；','标题准确为“旧标题”，']){
  const out=mainPrompt(p,'商品居中。'+instruction+'侧逆光，右侧展示把手。');
  assert.doesNotMatch(out,/旧标题|旧卖点/);
  assert.match(out,/商品居中。/);
  assert.match(out,/侧逆光，右侧展示把手/);
  assert.equal(out.split('新标题').length,2);
 }
});
test('场景不充当材质和颜色证据，局部放大限制按单图启用',()=>{
 const metal={...p,product:'金属收纳架',material:'不锈钢',brief:'通透的厨房，背景有玻璃窗'};
 assert.doesNotMatch(mainPrompt(metal,metal.brief),/透明材质表现|玻璃用光|滤嘴|烟槽/);
 assert.doesNotMatch(galleryPrompt(metal),/透明材质表现|玻璃用光|滤嘴|烟槽/);
 const out=mainPrompt(p,'紫色桌布，正面单杯。');
 assert.match(out,/透明材质表现/);
 assert.doesNotMatch(out,/淡紫杯脚|圆形放大区|烟灰缸/);
 assert.doesNotMatch(mainPrompt(p,'无需圆形放大区。'),/杯具方案已有圆形放大区/);
 assert.match(mainPrompt(p,'右侧圆形放大区展示连接处。'),/杯具方案已有圆形放大区/);
 assert.match(mainPrompt({...p,product:'玻璃烟灰缸'},'商品居中。'),/滤嘴不扭转/);
});
test('同一企划按所选款式判断材质，策划保留单图购买依据',()=>{
 const project={...p,multiSku:true,skus:[{id:'g',material:'玻璃',assetIds:['a']},{id:'c',material:'陶瓷',assetIds:['b']}]};
 assert.doesNotMatch(mainPrompt(project,'正面单杯。',{skuIds:['c'],referenceAssetIds:['b']}),/玻璃用光|透明材质表现/);
 assert.match(mainPrompt(project,'正面单杯。',{skuIds:['g']}),/玻璃用光/);
 assert.match(galleryPrompt(p),/确定本图推进的一个选购判断及可见商品证据/);
});
test('无文案去掉旧文字布局，保留自然留白、光线和位置',()=>{
 const out=mainPrompt({...p,language:'无文案'},'左上角标题：“旧标题”，右侧留文字区，左侧自然留白，侧逆光。');
 assert.doesNotMatch(out,/旧标题|左上角标题区|右侧留文字区/);
 assert.match(out,/左侧自然留白，侧逆光/);
 assert.match(out,/禁止新增上图文字/);
});
test('非规格图的上图参数不得与已确认值冲突，按所选款式核对',()=>{
 const project={...p,confirmedSpecs:[{label:'容量',value:'350ML',skuId:'a'},{label:'容量',value:'500ml',skuId:'b'}]};
 const lockedCopy={headline:'350 ml 随行杯',subheadline:'',paramText:''};
 for(const key of Object.keys(lockedCopy)){
  assert.throws(()=>mainPrompt(project,'俯拍5°',{skuIds:['a'],lockedCopy:{...lockedCopy,[key]:'500ML 随行杯'}}),/未确认规格/);
 }
 assert.match(mainPrompt(project,'俯拍5°',{skuIds:['a'],lockedCopy}),/350 ML/);
});
test('白底图统一卡片与拍摄说明的背景，场景图保留原样',()=>{
 const prompt='浅灰背景，木桌，商品居中，左侧柔光。';
 const task={...card,typeId:'white',cateName:'白底商品图',prompt,copySource:newPlanSource('white',prompt),lockedCopy:{headline:'随行',subheadline:'',paramText:''}};
 const photography={key:'x',task:{scene:'灰墙木桌',props:['木桌'],lighting:'侧逆光',camera:'平视'}};
 const sharedScene='深木台面和橄榄绿釉面砖的餐前调饮台';
 const project={...p,setsPhotography:{sharedScene,tasks:[{...photography.task,id:task.id}]}};
 const out=compileImageExecution(project,task).prompt;
 assert.doesNotMatch(out,/浅灰|木桌|灰墙|橄榄绿釉面砖|整套共用拍摄场景/);
 assert.match(out,/背景采用纯白/);
 assert.match(out,/商品居中，左侧柔光/);
 assert.match(out,/平视/);
 assert.equal(photography.task.scene,'灰墙木桌');
 assert.ok(mainPrompt(p,prompt).includes(prompt));
 assert.match(mainPrompt({...p,product:'实木桌',material:'木材'},'实木桌居中，背景为浅灰色。',{typeId:'white'}),/实木桌居中，纯白背景/);
});
test('不透明陶瓷不触发透明材质，半透明仍保留',()=>{
 assert.doesNotMatch(mainPrompt({...p,product:'不透明陶瓷杯',material:'陶瓷'},'正面'),/透明材质表现|玻璃用光/);
 assert.match(mainPrompt({...p,product:'半透明水杯',material:'树脂'},'正面'),/透明材质表现/);
});
test('玻璃杯垫保留玻璃质感，不套用杯具结构',()=>{
 const project={...p,product:'玻璃杯垫'};
 const out=mainPrompt(project,'圆形放大区展示边缘。');
 assert.match(out,/透明材质表现/);
 assert.doesNotMatch(out,/杯沿、杯壁|杯具方案已有/);
 assert.doesNotMatch(galleryPrompt(project),/杯具方案已有/);
 assert.match(mainPrompt({...p,product:'玻璃杯套装'},'正面。'),/杯沿、杯壁/);
});

test('常规套图按明确材质区分玻璃、半透明树脂和不透明表面',()=>{
 for(const material of ['高硼硅','钠钙玻璃','borosilicate glass']){
  const project={...p,product:'水杯',material};
  assert.match(galleryPrompt(project),/透明材质表现/);
  assert.match(mainPrompt(project,'正面'),/玻璃用光/);
 }
 const resin=mainPrompt({...p,product:'半透明收纳盒',material:'树脂'},'正面');
 assert.match(resin,/透明材质表现/);
 assert.doesNotMatch(resin,/玻璃用光|杯沿、杯壁/);
 for(const product of ['不透明玻璃花瓶','乳白不透光玻璃瓶','磨砂玻璃瓶']){
  assert.doesNotMatch(mainPrompt({...p,product},'正面'),/透明材质表现|玻璃用光/);
 }
});
test('杯具配件和非杯商品不继承高脚杯结构；紫色直身杯无杯脚提示',()=>{
 for(const product of ['高脚杯架','红酒杯垫','玻璃杯盖','玻璃杯清洁刷','wine glass holder','glass coaster','奖杯','吸盘挂钩']){
  assert.doesNotMatch(mainPrompt({...p,product},'圆形放大区展示边缘'),/杯型以本款|杯沿、杯壁|杯具方案已有/);
 }
 const plain=mainPrompt({...p,product:'紫色直筒玻璃杯'},'局部放大把手');
 assert.doesNotMatch(plain,/杯脚|底座的衔接/);
 assert.match(plain,/杯具方案已有/);
 assert.match(mainPrompt({...p,product:'淡紫高脚玻璃杯'},'杯脚局部放大'),/淡紫杯脚/);
});
test('按品类匹配真实结构和表面，不从场景借用商品事实',()=>{
 for(const [product,material,structure,surface] of [
  ['餐盘','陶瓷',/盘沿/,/釉面/],['花瓶','玻璃',/瓶颈/,/透明材质表现/],
  ['收纳盒','竹木',/盒体/,/木纹/],['收纳架','不锈钢',/层板/,/金属表面/],
  ['抱枕','棉麻',/缝线/,/织物/],['杯垫','硅胶',/垫面/,/硅胶/],
  ['烟灰缸','陶瓷',/缸口/,/釉面/],['马克杯','陶瓷',/杯口/,/釉面/]
 ]){
  const project={...p,product,material};
  for(const out of [galleryPrompt(project),mainPrompt(project,'左侧自然光')]){
   assert.match(out,structure,product);
   assert.match(out,surface,product);
  }
 }
 const scene=mainPrompt({...p,product:'',material:'',brief:'4. 期望场景\n木桌上的玻璃杯'},'紫色高脚杯旁，圆形放大区');
 assert.doesNotMatch(scene,/透明材质表现|木纹方向|杯型以本款|杯具方案已有/);
});
test('不同款式按本图实际参考序号分别约束，单款不读取旁款',()=>{
 const project={...p,product:'杯具',material:'',multiSku:true,skus:[
  {id:'g',name:'淡紫高脚杯',material:'高硼硅',assetIds:['a']},
  {id:'c',name:'直身杯',material:'陶瓷',assetIds:['b']}
 ]};
 const before=structuredClone(project);
 const one=mainPrompt(project,'正面',{skuIds:['c'],referenceAssetIds:['b']});
 assert.match(one,/釉面/);
 assert.doesNotMatch(one,/淡紫杯脚|玻璃用光|杯型以本款/);
 const both=mainPrompt(project,'正面',{skuIds:['g','c'],referenceAssetIds:['b','a']});
 assert.match(both,/参考图2：[^\n]*透明材质表现/);
 assert.match(both,/参考图1：[^\n]*釉面/);
 assert.match(both,/杯型以本款/);
 assert.deepEqual(project,before);
});
test('放大细节只在明确提出时发送，普通引线与否定指令不触发',()=>{
 for(const prompt of ['尺寸引线标注高度','不要局部放大图','不添加圆形放大框','无放大区']){
  assert.doesNotMatch(mainPrompt(p,prompt),/杯具方案已有/);
 }
 assert.match(mainPrompt({...p,product:'陶瓷餐盘',material:'陶瓷'},'圆形放大区展示边缘'),/同一件商品/);
});
test('换款重写只用所选款资料，共用参考图不同时下达冲突指令',()=>{
 const project={...p,product:'杯具',assetIds:['a','b','shared'],multiSku:true,skus:[
  {id:'g',name:'高脚杯',material:'高硼硅',assetIds:['a','shared']},
  {id:'c',name:'直筒杯',material:'陶瓷',assetIds:['b','shared']}
 ]};
 const rewrite=skuRewritePrompt(project,{...card,skuIds:['c'],referenceAssetIds:['shared','b']});
 assert.match(rewrite,/釉面/);
 assert.doesNotMatch(rewrite,/透明材质表现|杯脚和底座/);
 const both=mainPrompt(project,'正面',{skuIds:['g','c'],referenceAssetIds:['shared','b','a']});
 assert.match(both,/参考图3：透明材质表现/);
 assert.match(both,/参考图2：陶瓷/);
 assert.doesNotMatch(both,/参考图1[：、]/);
});
test('预设卡只在提交时附加一次材质说明，未识别商品不补猜部件',()=>{
 const project={...p,planningMode:'free',freeTypes:[{typeId:'poster',count:1}],mainCount:1,detailCount:0,mainRatio:'1:1',ratio:'1:1',resolution:'1K'};
 const c=presetPlan(project,config).cards[0];
 const result=compileImageExecution(project,{...c,copyLocked:true}).prompt;
 assert.equal(result.split('透明材质表现').length-1,1);
 const generic=mainPrompt({...p,product:'创意摆件',material:''},'餐桌旁');
 assert.doesNotMatch(generic,/杯沿、杯壁|瓶颈|木纹方向|透明材质表现|陶瓷按原图/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryPrompt} from '../lib/gallery.mjs';

const base={kind:'sets',setsCopyWorkflow:true,product:'收纳架',assetIds:['a'],brief:'',style:'',language:'简体中文',planningMode:'smart',count:4};
const batch=slots=>({basis:{sources:{},purchaseReason:{}},slots});

test('智能策划按实际主图和详情分组，先区分卖点依据，再安排构图',()=>{
 const prompt=galleryPrompt(base,batch(['main','main','detail','detail'].map(outputKind=>({outputKind}))));
 assert.match(prompt,/T1、T2；T3、T4/);
 assert.match(prompt,/两图互换画面/);
 assert.match(prompt,/确定本图推进的一个选购判断及可见商品证据；再构思一个让该证据既清楚又有吸引力的销售画面/);
 assert.match(prompt,/列表缩略图.*也呈现让人愿意点进来了解的商品视觉/);
 assert.match(prompt,/遮住标题后，商品特色和画面的吸引重点仍然成立/);
 assert.match(prompt,/认清商品和款式，再读到一个有依据的购买理由/);
 assert.match(prompt,/把辅助证据并入最适合展示该结论的一张/);
 assert.match(prompt,/背景、光影或空间关系怎样使证据更易读/);
 assert.match(prompt,/scene 写明背景中可见的设计、它与主体如何发生关系/);
 assert.match(prompt,/实拍商品可用的视角和姿态先定构图/);
 assert.match(prompt,/构图参考只提炼主次、纵深与用光关系/);
 assert.match(prompt,/description 先写清主体摆位、占比、展示角度和关键部位/);
 assert.match(prompt,/构思一个让该证据既清楚又有吸引力的销售画面/);
 assert.match(prompt,/内部先围绕同一个选购判断构思至少两种画面关系实质不同的方案/);
 assert.match(prompt,/根据购买理由、视觉吸引力、手机端辨识度和商品真实还原比较/);
 assert.match(prompt,/候选构思与比较在内部完成，不增加输出字段/);
 assert.match(prompt,/只摆清商品、列出证据、安排标题位置不算完成销售表达/);
 assert.match(prompt,/也呈现让人愿意点进来了解的商品视觉/);
 assert.match(prompt,/同一个拍摄场景/);
 assert.match(prompt,/实际图位数量、主图\/详情配额和商品复杂度/);
 assert.match(prompt,/每个模块可分零张、一张或多张/);
 assert.match(prompt,/容量不足时.*合并可清楚同屏读完的信息；容量充足时.*完整外形与结构/);
 assert.match(prompt,/信息增量、证据归属、手机端可读性和场景连续性/);
 assert.doesNotMatch(prompt,/整套视觉方向只提供主题与抽象氛围/);
 assert.doesNotMatch(prompt,/首张主图呈现选中视觉方向的核心画面/);
 assert.match(prompt,/视觉识别段写明基底色与主题色/);
 assert.match(prompt,/photography.visibleParts.*camera.*与 prompt 一致/);
 assert.match(prompt,/factBasis 只引用本图所选款式/);
 assert.doesNotMatch(prompt,/文字层级中至少有两项/);
});

test('跨位置重复用途按骨架编号核对，自定义用途分别处理，白底可同机位',()=>{
 const slots=['白底','搭配','白底','拆解','搭配'].map((cateName,i)=>({cateName,typeId:cateName==='白底'?'white':'custom',outputKind:'main',purpose:cateName,id:'private'+i}));
 const p={...base,planningMode:'free',freeTypes:slots.map(s=>({...s,name:s.cateName,count:1}))};
 const prompt=galleryPrompt(p,batch(slots));
 assert.match(prompt,/T1、T3；T2、T5。/);
 assert.match(prompt,/白底、规格和款式对照允许同机位/);
 assert.doesNotMatch(prompt,/每个模块可分零张、一张或多张/);
});

test('单图无文案不分组，不要求核对标题',()=>{
 const prompt=galleryPrompt({...base,count:1,language:'无文案'},batch([{outputKind:'main'}]));
 assert.match(prompt,/只用画面表达。画面只能说明外观/);
 assert.doesNotMatch(prompt,/同类任务分组|两图互换|核对 lockedCopy|标题所指部位/);
});

test('既有拍摄方案不生成临时编号或新增摄影字段',()=>{
 const prompt=galleryPrompt({...base,count:2,setsPhotography:{tasks:[{id:'left'},{id:'right'}]}});
 assert.match(prompt,/不改变场景、已定道具和配饰、光线来源与方向、机位/);
 assert.doesNotMatch(prompt,/同类任务分组|photography.visibleParts/);
});

test('A+ 与旧版策划沿用原有分工',()=>{
 for(const kind of ['aplus','sets']){
  const prompt=galleryPrompt({...base,kind,setsCopyWorkflow:false});
  assert.match(prompt,/至少有两项实质差异/);
  assert.doesNotMatch(prompt,/两图互换画面/);
 }
});

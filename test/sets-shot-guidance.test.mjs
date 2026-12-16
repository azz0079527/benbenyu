import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryPrompt} from '../lib/gallery.mjs';

const base={kind:'sets',setsCopyWorkflow:true,product:'收纳架',assetIds:['a'],brief:'',style:'',language:'简体中文',planningMode:'smart',count:4};
const batch=slots=>({basis:{sources:{},purchaseReason:{}},slots});

test('智能策划按实际主图和详情分组，先区分卖点依据，再安排构图',()=>{
 const prompt=galleryPrompt(base,batch(['main','main','detail','detail'].map(outputKind=>({outputKind}))));
 assert.match(prompt,/T1、T2；T3、T4/);
 assert.match(prompt,/两图互换画面/);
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
});

test('单图无文案不分组，不要求核对标题',()=>{
 const prompt=galleryPrompt({...base,count:1,language:'无文案'},batch([{outputKind:'main'}]));
 assert.match(prompt,/只用画面表达。画面只能说明外观/);
 assert.doesNotMatch(prompt,/同类任务分组|两图互换|核对 lockedCopy|标题所指部位/);
});

test('既有拍摄方案不生成临时编号或新增摄影字段',()=>{
 const prompt=galleryPrompt({...base,count:2,setsPhotography:{tasks:[{id:'left'},{id:'right'}]}});
 assert.match(prompt,/不改变场景、必要道具、光线来源与方向、机位/);
 assert.doesNotMatch(prompt,/同类任务分组|photography.visibleParts/);
});

test('A+ 与旧版策划沿用原有分工',()=>{
 for(const kind of ['aplus','sets']){
  const prompt=galleryPrompt({...base,kind,setsCopyWorkflow:false});
  assert.match(prompt,/至少有两项实质差异/);
  assert.doesNotMatch(prompt,/两图互换画面/);
 }
});

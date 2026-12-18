import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSetsBrief,formatProductBrief,productBriefPrompt,stripSelectedMaterialFromSellingPoints,syncMaterialBrief,updateSetsUserParameters} from '../lib/product-brief.mjs';
import {confirmedSpecs,setsCardFields,setsCopy} from '../lib/sets-copy.mjs';
import {compileImageExecution} from '../lib/image-execution.mjs';
import {newPlanSource} from '../lib/copy-provenance.mjs';
const base={product:'高脚杯',sellingPoints:'紫色杯柄',audience:'建议：家居用户',scenarios:'建议：餐桌陈列'};

const refs=[{id:'photo'},{id:'chart'}];
const sets={kind:'sets',setsCopyWorkflow:true,assetIds:['photo','chart'],assetPurposes:{chart:'spec'}};
async function analyzeChart(project,specs,reviewNotes=''){
 const out=await analyzeSetsBrief({},project,refs,async(_settings,_prompt,assets)=>{
  return assets[0].id==='photo'?{...base,specs:'重量：999g'}:{specs,reviewNotes};
 });
 return formatProductBrief(out,'','',project,{legacy:true});
}

test('常规套图采用清晰的参数图原值，锁定时允许单位大小写和单位前空格不同',async()=>{
 const out=await analyzeChart(sets,'杯口直径：42±1mm\n容量：285mL\n容量：285ml\n重量：136g');
 assert.equal(out.specs,'杯口直径：42±1MM\n容量：285ML\n重量：136G');
 assert.equal(out.reviewNotes,'');
 const p={...sets,brief:out.brief,analysisSource:'ai'};
 const prompt='展示杯身及已确认的规格。';
 const card={typeId:'specs',prompt,copySource:newPlanSource('specs-test',prompt),lockedCopy:{headline:'规格',subheadline:'',paramText:'容量：285ml\n重量：136g'}};
 assert.equal(setsCopy(p,card).paramText,'容量：285ML\n重量：136G');
 const withParameters=paramText=>({...card,lockedCopy:{...card.lockedCopy,paramText}});
 assert.equal(setsCopy(p,withParameters('容量：285 ML\n重量：136 g')).paramText,'容量：285 ML\n重量：136 G');
 assert.throws(()=>setsCopy(p,withParameters('容量：286 ML')),/未确认规格/);
 assert.throws(()=>setsCopy(p,withParameters('重量：285 ML')),/参数文案须逐行/);
 assert.deepEqual(confirmedSpecs({...p,assetIds:['photo']}),[]);
});

test('未确认规格校验仅检查规格图的上图文案',()=>{
 const prompt='正面机位偏差不超过5°，杯口和底座均不裁切。';
 const card={typeId:'poster',description:'从约5°俯视取景。',
  prompt,copySource:newPlanSource('poster-test',prompt),
  lockedCopy:{headline:'紫茎直身造型',subheadline:'',paramText:'容量：285ml'}};
 const expected={...card.lockedCopy,paramText:'容量：285ML'};
 assert.deepEqual(setsCopy(sets,card),expected);
 const project={...sets,confirmedSpecs:[{label:'容量',value:'285ml'}]};
 const specCard={...card,typeId:'specs-detail'};
 assert.deepEqual(setsCopy(project,specCard),expected);
 for(const [key,value] of [['headline','商品耐温不超过5°C'],['subheadline','容量286ml'],['paramText','重量：136g']]){
  assert.throws(()=>setsCopy(project,{...specCard,lockedCopy:{...card.lockedCopy,[key]:value}}),/未确认规格/);
 }
 assert.throws(()=>setsCopy(project,{...specCard,lockedCopy:{...card.lockedCopy,paramText:'适合送礼'}}),/参数文案须逐行/);
});

test('普通主图和详情图在策划、锁定和出图时统一使用大写规格单位',()=>{
 const prompt='突出杯身轮廓。';
 const lockedCopy={headline:'Daily 285mL',subheadline:'高12.5 cm，杯口42±1mm',paramText:'重量：136g，套装：1.2kg，容量：1l'};
 const expected={headline:'Daily 285ML',subheadline:'高12.5 CM，杯口42±1MM',paramText:'重量：136G，套装：1.2KG，容量：1L'};
 for(const [typeId,outputKind] of [['poster','main'],['scene','detail']]){
  const card={typeId,outputKind,prompt,copySource:newPlanSource('unit-test',prompt),lockedCopy,referenceAssetIds:[],copyLocked:true};
  assert.deepEqual(setsCardFields(card,sets).lockedCopy,expected);
  assert.deepEqual(setsCopy(sets,card),expected);
  assert.ok(compileImageExecution(sets,card).prompt.includes(JSON.stringify(expected)));
 }
});

test('同一款式冲突的参数不采用，手填优先，未标明的款式单独提示',async()=>{
 const p={...sets,multiSku:true,skus:[{id:'one',name:'小款'},{id:'two',name:'大款'}],
  confirmedSpecs:[{skuId:'one',label:'容量',value:'290mL'}]};
 const out=await analyzeChart(p,'小款：容量：285ml\n小款：重量：136g\n小款：净重：140G\n大款：重量：200g\n容量：500ml','大款底径看不清，请核对。');
 assert.equal(out.specs,'小款：容量：290mL\n大款：重量：200G');
 assert.match(out.reviewNotes,/136G、140G/);
 assert.match(out.reviewNotes,/款式归属不明/);
 assert.match(out.reviewNotes,/底径看不清/);
 assert.doesNotMatch(out.reviewNotes,/285ML/);
 const analyzed={...p,brief:out.brief,analysisSource:'ai'};
 assert.deepEqual(confirmedSpecs(analyzed,{skuIds:['one']}).map(row=>row.value),['290mL']);
 assert.deepEqual(confirmedSpecs(analyzed,{skuIds:['two']}).map(row=>row.value),['200G']);
});

test('重跑识图时保留简报中改过的手填规格',async()=>{
 const first=await analyzeChart(sets,'容量：285ml\n重量：136g');
 const previous={...sets,analysisSource:'ai',analysisUserBrief:'原手填资料',brief:first.brief};
 const edited={...previous,brief:first.brief.replace('285ML','290mL')};
 edited.analysisUserBrief=updateSetsUserParameters(previous,edited);
 assert.match(edited.analysisUserBrief,/容量：290mL/);
 assert.doesNotMatch(edited.analysisUserBrief,/重量/);
 const second=await analyzeChart(edited,'容量：285ml\n重量：138g');
 assert.equal(second.specs,'容量：290mL\n重量：138G');
});
test('参数保留用户原值、单位和范围，核对提醒独立展示',()=>{
  const specs='容量：320 mL\n高度：22.5 cm\n重量：150–160 g\n型号：A-02';
  const result=formatProductBrief({...base,specs,reviewNotes:'底座直径文字不清，请核对原图。'});
  assert.equal(result.specs,specs);assert.ok(result.brief.includes('5. 具体参数\n'+specs+'\n\n资料核对提醒\n'));
  assert.equal(result.reviewNotes,'底座直径文字不清，请核对原图。');
});
test('手选材质写入参数，切换不重复，清空仅移除先前自动添加的一行',()=>{
  let brief=syncMaterialBrief('商品简报','纳钙玻璃');assert.ok(brief.endsWith('5. 具体参数\n材质：纳钙玻璃'));
  assert.equal(syncMaterialBrief(brief,'纳钙玻璃','纳钙玻璃'),brief);
  brief=syncMaterialBrief(brief,'高硼硅','纳钙玻璃');assert.ok(!brief.includes('纳钙玻璃'));assert.ok(brief.includes('材质：高硼硅'));
  assert.ok(!syncMaterialBrief(brief,'','高硼硅').includes('材质：高硼硅'));
  assert.equal(formatProductBrief({...base,specs:'容量：320 mL'},'高硼硅').specs,'容量：320 mL\n材质：高硼硅');
  assert.match(productBriefPrompt({material:'纳钙玻璃'}),/用户明确选择的材质：纳钙玻璃/);
});
test('未提供参数时仅展示未提供，不附加缺失项清单',()=>{
  const result=formatProductBrief({...base,specs:'',reviewNotes:''});
  assert.ok(result.brief.endsWith('5. 具体参数\n未提供'));assert.equal(result.reviewNotes,'');assert.ok(!result.brief.includes('待确认'));
  const prompt=productBriefPrompt({brief:'容量320 mL，材质待确认'});
  for(const requirement of ['保留原始数值、单位','不换算','禁止凭外观猜测','不要增加“待确认”清单','reviewNotes 单独'])assert.ok(prompt.includes(requirement));
});

test('电商套图只在参数同步已选材质，清理旧行时保留原卖点',()=>{
  const generated=formatProductBrief({...base,specs:'容量：190±10ml'},'钠钙玻璃','',{kind:'sets'},{legacy:true});
  assert.doesNotMatch(generated.brief,/已选材质/);
  assert.match(generated.specs,/材质：钠钙玻璃/);
  const old=generated.brief.replace('紫色杯柄','紫色杯柄\n已选材质：钠钙玻璃。');
  assert.equal(stripSelectedMaterialFromSellingPoints(old),generated.brief);
  const changed=syncMaterialBrief(old,'高硼硅','钠钙玻璃',{includeMaterialInSellingPoints:false});
  assert.equal(changed,generated.brief.replace('材质：钠钙玻璃','材质：高硼硅'));
});

test('常见材质只作为待选建议，选择后同步卖点和参数且支持自定义',()=>{
 const recommendations=[{name:'纳钙玻璃',reason:'杯具常见材质'},{name:'水晶玻璃',reason:'需用户确认'},{name:'水晶玻璃',reason:'重复'}];
 const out=formatProductBrief({...base,specs:'容量：190±10ml',materialRecommendations:recommendations});
 assert.equal(out.materialRecommendations.length,2);assert.ok(!out.brief.includes('水晶玻璃'));assert.ok(!out.brief.includes('纳钙玻璃'));
 const selected=syncMaterialBrief(out.brief,'水晶玻璃');assert.match(selected,/2\. 核心卖点\n紫色杯柄\n已选材质：水晶玻璃。/);assert.match(selected,/容量：190±10ml\n材质：水晶玻璃/);assert.equal(syncMaterialBrief(selected,'水晶玻璃','水晶玻璃'),selected);
 const switched=syncMaterialBrief(selected,'不锈钢','水晶玻璃');assert.ok(!switched.includes('水晶玻璃'));assert.match(switched,/已选材质：不锈钢/);assert.match(switched,/材质：不锈钢/);assert.ok(!/防爆|食品级|耐高温/.test(switched));
 const cleared=syncMaterialBrief(switched,'','不锈钢');assert.ok(!cleared.includes('不锈钢'));assert.match(cleared,/紫色杯柄/);assert.match(cleared,/190±10ml/);
 const manual=syncMaterialBrief('2. 核心卖点\n高硼硅材质，紫色杯柄。\n\n3. 适用人群\n建议：家用\n\n5. 具体参数\n材质：高硼硅','','高硼硅');assert.match(manual,/紫色杯柄/);assert.match(manual,/5\. 具体参数\n未提供/);
 assert.match(productBriefPrompt({}),/3–5 种材质/);assert.match(productBriefPrompt({}),/推荐项不得写入 sellingPoints 或 specs/);
});

test('选定材质替换内联未填写占位并清理过期提醒，保留其他参数与真实冲突',()=>{
 const raw='1. 产品名称\n杯子\n\n2. 核心卖点\n紫色杯柄\n\n3. 适用人群\n建议：家用\n\n4. 期望场景\n建议：餐桌\n\n5. 具体参数\n材质：未填写；口径42±1mm；高度251±1mm；容量190±10ml；重量136±10g。\n材质：纳钙玻璃\n\n资料核对提醒\n本次材质选择为“未填写”，旧简报记载“材质：纳钙玻璃”，当前图片无可读材质标注，请核对材质信息。\n高度文字不清，请核对。';
 const fixed=syncMaterialBrief(raw,'纳钙玻璃','纳钙玻璃');assert.ok(!fixed.includes('未填写'));assert.equal((fixed.match(/材质：纳钙玻璃/g)||[]).length,2);assert.ok(!fixed.includes('请核对材质信息'));assert.match(fixed,/高度文字不清，请核对/);for(const v of ['42±1mm','251±1mm','190±10ml','136±10g'])assert.ok(fixed.includes(v));assert.equal(syncMaterialBrief(fixed,'纳钙玻璃','纳钙玻璃'),fixed);
 const onlyStale=raw.replace('\n高度文字不清，请核对。','');assert.ok(!syncMaterialBrief(onlyStale,'纳钙玻璃').includes('资料核对提醒'));
 const conflict=raw+'参数图标注材质为高硼硅，与所选纳钙玻璃不一致，请核对。';assert.match(syncMaterialBrief(conflict,'纳钙玻璃'),/参数图标注材质为高硼硅/);
 const output=formatProductBrief({...base,specs:'材质：未填写；容量190±10ml',reviewNotes:'材质未填写，请补充。'},'纳钙玻璃');assert.match(output.specs,/材质：纳钙玻璃；容量190±10ml/);assert.ok(!output.specs.includes('未填写'));assert.equal(output.reviewNotes,'');
});

test('已识别参数图时只移除误报缺图的提醒',async()=>{
 const missing='暂未收集到有效参数图信息。';
 const note='底径读数不清，请核对。';
 const result=await analyzeChart(sets,'高度：152±1mm',missing+note);
 assert.equal(result.reviewNotes,note);
 assert.match(result.specs,/152±1MM/);
 assert.doesNotMatch((await analyzeChart(sets,'容量：310ml',missing)).brief,/资料核对提醒/);
 assert.equal((await analyzeChart(sets,'未提供',missing)).reviewNotes,missing);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatProductBrief,productBriefPrompt,syncMaterialBrief} from '../lib/product-brief.mjs';
const base={product:'高脚杯',sellingPoints:'紫色杯柄',audience:'建议：家居用户',scenarios:'建议：餐桌陈列'};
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

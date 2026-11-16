export const categories=['餐厨器具','家居日用','美妆个护','食品零食','3C 数码','服饰配饰','其他'];
export const styles=['简约现代','轻奢复古','甜系少女','商务科技','自然质朴','中古 vintage','其他'];
export const categoryFields={
 '餐厨器具':['tableware_shape','tableware_capacity_est','suitable_scene'],
 '家居日用':['placement','function_type','home_style_match'],
 '美妆个护':['bottle_type','packaging_texture','suitable_scene'],
 '食品零食':['food_form','packaging_form','eating_scene'],
 '3C 数码':['product_structure','interface_type','usage_scenario'],
 '服饰配饰':['clothing_version','fabric_visual','wear_scene'],其他:[]
};
function priorUserSources(p){
 return [...Object.values(p.productUnderstanding?.recognition?.params||{}),...(p.productUnderstanding?.sellingPointAnalysis||[])].filter(v=>v.source==='user_provided').map(v=>v.source_ref).filter(v=>typeof v==='string');
}
export function userSourceText(p){
 // After an AI rewrite, only newly edited lines and recorded user quotations
 // are eligible as user input. Old inferred prose cannot attest to itself.
 const previous=p.productUnderstanding?.briefAtAnalysis;
 const edited=p.analysisSource!=='ai'?p.brief:typeof previous==='string'?String(p.brief||'').split('\n').filter(line=>line.trim()&&!previous.split('\n').includes(line)).join('\n'):'';
 return [p.material,p.temperatureRange,edited,...priorUserSources(p),...(p.skus||[]).map(s=>[s.specs,s.material,s.temperatureRange].filter(Boolean).join('\n'))].filter(Boolean).join('\n');
}
export function recognitionPrompt(p){
 if(p.kind!=='sets')return '';
 return `只返回一个JSON对象：recognition、sellingPointAnalysis、scenarios、reviewNotes、materialRecommendations。不重复输出product/sellingPoints/audience/specs，程序会由结构化数据生成五项简报。
recognition固定字段：
{"product_name":"特色+具体品名","category_level1":"${categories.join('/')}之一","category_level2":"具体品类","style_tag":"${styles.join('/')}之一","material":"已提供材质；仅外观写质感并标材质待确认","surface_process":"可见表面效果，未知写未识别","visual_features":{"color":"本体颜色分布","structure":"轮廓与连接","details":"局部特色"},"has_logo_text":false,"logo_desc":"有标识描述可辨内容，模糊写文字不可辨，否则空","typical_usage":"正常用途建议","core_selling_points_visual":["可指出部位的视觉特色，0–3条"],"target_people":"建议：需求或审美偏好","params":{},"params_source":"user_provided/size_chart_recognized/not_provided","category_extra":{}}
category_extra仅输出当前品类对应字段：${JSON.stringify(categoryFields)}。未知写未识别。tableware_capacity_est为{value,source,source_ref}，只能复用params中的容量，未知{value:'未提供',source:'not_provided',source_ref:''}，字段名不表示允许估算。
params每项{value:'原始值及单位范围',source:'user_provided/size_chart_recognized/not_provided',source_ref:'用户原文摘录或image-N',sku_id:'明确归属SKU才填ID，否则空'}。用户原文引用必须包含value；图片文字清晰可读才提取，以本次完整顺序image-N引用。未知不列项。无已知参数时总来源not_provided，有用户来源优先user_provided，否则size_chart_recognized。不使用visual_estimated，不猜尺寸、容量、重量；冲突值不选边，放reviewNotes。不换算、不扩写、不补全缺失参数，不增加“待确认”清单。
sellingPointAnalysis逐项关联视觉特色：[{visual_index:0,benefit:'由该特色支持的审美、搭配或直接可见便利',scene:'合理使用情境'}]。数量与视觉特色相同、索引不重复。先选最有辨识度的真实特色，再解释购买理由；证据少就少写，不凑通用口号，不把颜色结构机械罗列。纹理可准确命名或写相似形态，但反光、阴影不当纹理，不能从纹样推工艺。品牌、材质成分、性能与认证只采明确资料，旧AI建议不作证明；透明外观不能确定钠钙/高硼硅，织纹不能确定纤维成分，没有线不能确定无线。已选材质不能证明耐温等性能。
scenarios写一段2–3个具体建议，包含时刻/地点、动作和合理搭配，先典型用途再兼用，不提前设计背景、光线、构图；不默认热饮、冰饮或依赖未确认性能的使用方式。target_people根据需求与审美建议，不猜年龄收入或健康适配。商品风格只描述本体，不沿用照片背景。
reviewNotes必须为字符串，仅记录不清晰或冲突，没问题返回空字符串""。materialRecommendations推荐常见3–5种材质[{name,reason}]，不确定品类可空，推荐项不得写入 sellingPoints 或 specs；不得凭图片确定具体材质。各说明一句短句，不输出思考过程或重复解释。参数保留原始数值、单位、范围和SKU归属。
可引用的用户原文：${JSON.stringify(userSourceText(p))}。
图片用途：${JSON.stringify((p.assetIds||[]).map((id,i)=>({reference:'image-'+(i+1),purpose:p.assetPurposes?.[id]==='spec'?'参数资料，不能用于识别本商品颜色、结构或风格':'商品外观图'})))}。参数图仅识别数据，其他商品、排版和样式不作本商品依据。`;
}
export function normalizeRecognition(out,p,{required=false}={}){
 const r=out?.recognition;
 if(!r&&!required)return null;
 const fail=message=>{throw Error('商品识别结果不完整或来源无效：'+message+'；原资料保留，请重试。');};
 const str=(v,max=1800)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
 if(!object(r))fail('缺少结构化识别');
 for(const k of ['product_name','category_level1','category_level2','style_tag','material','surface_process','typical_usage','target_people'])if(!str(r[k]))fail(k);
 if(!categories.includes(r.category_level1)||!styles.includes(r.style_tag))fail('品类或风格枚举');
 if(!object(r.visual_features)||['color','structure','details'].some(k=>!str(r.visual_features[k])))fail('颜色、结构或细节');
 if(typeof r.has_logo_text!=='boolean'||typeof r.logo_desc!=='string'||r.logo_desc.length>1200||(r.has_logo_text&&!r.logo_desc.trim()))fail('标识描述');
 if(!Array.isArray(r.core_selling_points_visual)||r.core_selling_points_visual.length>3||r.core_selling_points_visual.some(v=>!str(v,500)))fail('视觉卖点');
 if(new Set(r.core_selling_points_visual).size!==r.core_selling_points_visual.length)fail('重复视觉卖点');
 if(!object(r.params)||Object.keys(r.params).length>60||!object(r.category_extra))fail('参数或扩展字段');
 const sourceText=userSourceText(p);
 const validateParam=(v)=>{
  if(!object(v)||typeof v.value!=='string'||v.value.length>600||!['user_provided','size_chart_recognized','not_provided'].includes(v.source))fail('参数取值或来源');
  if(v.source==='not_provided'){if(!['','未提供','未识别'].includes(v.value))fail('未知参数含数值');return;}
  if(!v.value.trim()||!str(v.source_ref,1600))fail('参数缺少引用');
  if(v.source==='user_provided'&&(!sourceText.includes(v.source_ref)||!v.source_ref.includes(v.value)))fail('用户参数原文不匹配');
  if(v.source==='size_chart_recognized'){
   const m=/^image-([1-9]\d*)$/.exec(v.source_ref);if(!m||Number(m[1])>(p.assetIds||[]).length)fail('图片引用不存在');
  }
  if(v.sku_id&&!(p.skus||[]).some(s=>s.id===v.sku_id))fail('SKU归属不存在');
  if(v.sku_id&&v.source==='user_provided'){
   const sku=p.skus.find(s=>s.id===v.sku_id);
   const own=[sku.specs,sku.material,sku.temperatureRange].filter(Boolean).join('\n');
   if(!own.includes(v.source_ref)&&!String(p.brief||'').split('\n').some(line=>line.startsWith(sku.name+'：')&&line.includes(v.source_ref)))fail('用户参数引用不属于该SKU');
  }
 };
 for(const [k,v] of Object.entries(r.params)){if(!str(k,120))fail('参数名称');validateParam(v);}
 for(const k of categoryFields[r.category_level1]){
  if(k==='tableware_capacity_est'){validateParam(r.category_extra[k]);const v=r.category_extra[k];if(v.source!=='not_provided'&&!Object.entries(r.params).some(([key,param])=>/容量|capacity/i.test(key)&&param.value===v.value&&param.source===v.source&&param.source_ref===v.source_ref&&(param.sku_id||'')===(v.sku_id||'')))fail('容量扩展没有对应参数');}
  else if(!str(r.category_extra[k]))fail('品类扩展 '+k);
 }
 const points=out.sellingPointAnalysis;
 if(!Array.isArray(points)||points.length!==r.core_selling_points_visual.length||points.some(v=>!object(v)||!Number.isInteger(v.visual_index)||v.visual_index<0||v.visual_index>=r.core_selling_points_visual.length||!str(v.benefit,700)||!str(v.scene,700))||new Set(points.map(v=>v.visual_index)).size!==points.length)fail('卖点与视觉依据关联');
 const known=Object.values(r.params).filter(v=>v.source!=='not_provided');
 const paramsSource=known.some(v=>v.source==='user_provided')?'user_provided':known.length?'size_chart_recognized':'not_provided';
 if(r.params_source!==paramsSource)fail('参数总来源');
 const recognition=structuredClone(r);recognition.logo_desc=r.has_logo_text?r.logo_desc:'';
 if(p.material)recognition.material=p.material;
 // Persist only the selected category's fields, avoiding unrelated template leakage.
 recognition.category_extra=Object.fromEntries(categoryFields[r.category_level1].map(k=>[k,recognition.category_extra[k]]));
 const specs=Object.entries(r.params).filter(([,v])=>v.source!=='not_provided'&&!v.sku_id&&!(p.multiSku&&v.source==='user_provided'&&(p.skus||[]).some(s=>[s.specs,s.material,s.temperatureRange].some(t=>t&&t.includes(v.source_ref))))).map(([k,v])=>k+'：'+v.value).join('\n')||'未提供';
 const sellingPoints=points.map(v=>r.core_selling_points_visual[v.visual_index]+'，'+v.benefit).join('；')||'图片信息不足，暂未提炼可靠视觉卖点。';
 return {recognition,sellingPointAnalysis:structuredClone(points),product:r.product_name,sellingPoints,audience:r.target_people,scenarios:out.scenarios,specs};
}

import {cleanCardPrompt,lockedExecutionKey,setsCopy,setsNoCopy} from './sets-copy.mjs';
import {compileLabExecution} from './sets-lab-authority.mjs';
import {imagePurpose,specificationFacts} from './information-plan.mjs';
import {dimensionEndpointGuidance,measurementNote} from './dimension-copy.mjs';
import {propPlatformGuidance} from './prop-platform-guidance.mjs';
import {glassRenderingGuidance,glassExecutionOverride,glassDetailGuidance,isDrinkware} from './glass-rendering.mjs';
import {photographyExecutionFor,photographyExecutionGuidance} from './sets-photography.mjs';

// Compile only at submission time. The saved card remains the complete,
// editable plan; reports and other cards never become generation instructions.
export function compileImageExecution(p,card,{photography=photographyExecutionFor(p,card)}={}){
 if(p.kind==='setsLab')return compileLabExecution(p,card);
 if(p.kind==='sets'&&p.setsCopyWorkflow){
  if(!card.copyLocked)throw Object.assign(new Error('请先核对并锁定本图文案。'),{status:409});
  const copy=setsCopy(p,card);
  const noCopy=setsNoCopy(p,card);
  const white=card.typeId==='white'||(card.typeId==='amazon'&&!p.amazonCopyGuideline)||(card.typeId==='custom'&&/白底/.test([card.cateName,card.title,card.goal,card.description].join(' ')));
  const visual=compileImageExecution({...p,setsCopyWorkflow:false,brief:'',language:'无文案'}, {...card,prompt:cleanCardPrompt(card.prompt)},{photography}).prompt;
  const prompt=[visual.split('\n').filter(line=>!line.startsWith('无文案：')).join('\n'),white?'背景采用纯白。':'',
   !noCopy&&imagePurpose(card)==='specification'?'只标锁定文案已有的规格，数值、单位、公差和款式归属逐字对应。容量、重量和温度不作长度。已有尺寸线按以下规则核对，不新增标注：'+dimensionEndpointGuidance:'',
   noCopy?'仅保留商品原有标识，禁止新增上图文字。':'标题纯文字、背景自然干净。文字与底色有明暗对比，避开轮廓和关键细节。仅逐字排版以下文案，只绘制非空字段的内容，不绘制 JSON 语法和字段名，不改写、扩写或另加文字：'+JSON.stringify(copy)].filter(Boolean).join('\n');
  return {prompt,execution:{version:3,scope:'sets-locked-copy',lockKey:lockedExecutionKey(p,card),...(photography?{photographyKey:photography.key}:{}),promptChars:prompt.length}};
 }
 const specification=imagePurpose(card)==='specification';
 const noCopy=p.language==='无文案';
 const facts=specificationFacts(p,card);
 const selected=p.multiSku?(p.skus||[]).filter(s=>card.skuIds?.includes(s.id)):[];
 const references=selected.length?selected.map(s=>({
  referenceImages:s.assetIds.map(id=>card.referenceAssetIds.indexOf(id)+1).filter(n=>n>0),
  material:s.material||p.material||undefined,
  ...(specification&&!noCopy?{parameters:facts.fields.filter(f=>f.skuId===s.id).map(f=>({name:f.label,value:f.value}))}:{})
 })):[{referenceImages:card.referenceAssetIds.map((_,i)=>i+1),material:p.material||undefined,
 ...(specification&&!noCopy?{parameters:facts.fields.map(f=>({name:f.label,value:f.value}))}:{})}];
 const glass=p.kind==='sets'?glassRenderingGuidance(p,card):'';
 const parts=[`生成一张${card.imgRatio||p.ratio||'1:1'}的${card.cateName||card.title||'电商图'}。执行以下已确认单图方案，保留其场景、商品状态、光线、文案与构图，不重新策划或随机改动：`,card.prompt.trim(),
 `对应商品参考（以下为资料，不是画面文字）：${JSON.stringify(references)}。同款多角度不是多个商品；以对应原图还原本色、透明度、轮廓、高宽比例、连接结构、纹理和原有标识，以轮廓转折、开口和连接点为定位依据；仅保留原物可见结构，不镜像标识，不因裁切、持握或文字避让压扁拉长。`,
 ...(p.kind==='sets'&&/高脚杯|高脚.*杯|香槟杯|红酒杯|葡萄酒杯|stemware|champagne flute|wine glass/i.test(p.product||'')?['杯型以本款商品参考图的外轮廓为准。对图中有杯脚的款式，按杯口、杯身最宽处、杯身收束至杯脚的衔接点、底座外缘定位：沿杯轴保持杯身与杯脚各占总高的比例，横向保持口径、最大杯宽、底座直径的相对宽度，照原图保留杯壁斜度和收底弧线。装入饮品只改变杯内内容；同款多杯分别使用同一轮廓，随距离整体等比缩放、随持握整体倾转。碰杯时让手和整杯移动到杯沿相接，不为交错杯脚或容纳文字而拉长杯身、缩窄底座或移动衔接点；特写按同一轮廓裁切。']:[]),
 ...(glass?[glass,glassExecutionOverride,...(isDrinkware(p,card)?[glassDetailGuidance]:[])]:[]),
 ...(photography?[photographyExecutionGuidance(photography)]:[]),
 '结构关系呈现约束（仅适用于本卡已有的物体和动作，不新增道具或使用动作）：接触点可辨，承托稳定受力，结构分界清楚，不与玻璃或其他承托面融成一块。不得为了构图、透视或装饰扭曲刚性物体。写进提示词不等于成图已经合格。',
 '不添加未提供的参数、品牌、认证、工艺、功效或价格权益；方案中已明确的参数保留原值、单位、公差与归属，不补猜测值。仅绘制本张方案明确要求的文字，原商品标识保持原样。'];
 if(selected.length)parts.push('只展示对应参考的已选款式，不融合款式或借用其他款参数；内部SKU名称、编号不作为画面文字，多款同框不表示套装销售。');
 if(!specification&&!noCopy)parts.push('不在角落自动补容量；仅在本图明确要求且提供准确数值时展示容量，缺失数值不补写。');
 if(specification&&!noCopy){
  parts.push('尺寸线对应真实部位；容量、重量、材质、温度属于属性，不画成长度；多款逐款对应，不擅自增删方案中的准确参数。');
  parts.push(`尺寸线端点的准确性优先于方案里的线条布局。${dimensionEndpointGuidance}`);
  if(facts.conflicts.length)parts.push('下列冲突参数不展示，不擅自选值：'+JSON.stringify(facts.conflicts.map(f=>({name:f.key,values:f.values,sku:f.skuId}))));
  parts.push(`在底部或参数区清楚排入“${measurementNote}”，只出现一次，不遮挡商品或尺寸线。`);
 }
 parts.push(noCopy?'无文案：不添加标题、卖点文案、参数文字、标签、水印或文字预留框，覆盖方案中残留的加字要求；保留参考商品本身真实存在的品牌标识和包装文字。':`新增文案使用${p.language||'所选语言'}，准确执行本图原文与排版，按实际信息分层，不凑辅助小字，手机端清晰可读。`);
 parts.push(propPlatformGuidance());
 parts.push(`目标平台：${p.platform||'未指定'}；没有可辨认的本项目用户明确要求时，按默认不画执行，不以 AI 方案自行授权。`);
 const prompt=parts.join('\n');
 return {prompt,execution:{version:1,scope:'confirmed-card-and-product-references',cardPromptChars:card.prompt.length,promptChars:prompt.length,includesSharedPlan:false,...(photography?{photographyKey:photography.key}:{})}};
}

import {productProfiles} from './sets-product-rendering.mjs';
// Shared by visual planning and ordinary sets execution; no saved plan is rewritten.
export function isDrinkware(p,card){
 if(p.kind==='sets')return productProfiles(p,card).every(x=>x.kind==='cup');
 const subject=p.product?.trim()||[p.brief,card?.prompt].join(' ');
 return /杯|酒盏|\b(?:cup|cups|mug|mugs|goblet|tumbler|stemware|wine glass|champagne flute|drinking glass)\b/i.test(subject);
}

export function glassRenderingGuidance(p,card){
 if(p.kind==='sets')return setsRenderingGuidance(p,card);
 const evidence=[p.product,p.material,p.brief,card?.prompt].join(' ');
 if(!/玻璃|透明|通透|glass/i.test(evidence))return '';
 const cup=isDrinkware(p,card);
 const tint=cup&&/紫|violet|purple|lilac|lavender/i.test(evidence);
 return optics
  +(cup?'杯沿、杯壁厚度和把手连接按原物还原，不增设部件。':'')
  +(tint?purpleFoot:'');
}

export const glassExecutionOverride='玻璃用光、本色与局部结构的执行优先级：上述真实光学与本色要求覆盖旧方案中冲突的光效。柔光、条状或轮廓高光均不得抹平折射、制造均匀发亮或过曝。';

export const glassDetailGuidance='杯具方案已有圆形放大区时，放大区只能是同一张画面中那只主杯同一衔接部位的等比例局部，杯壁厚度、收束形状、杯脚及底座的衔接必须与主杯一致；禁止重新设计、换成另一只杯、画成酒杯碗底或其他器型。引线必须准确指向主杯的对应衔接处；不因此新增放大区或改变其他构图。';

const optics='透明材质表现（仅适用于商品参考中实际存在的透明材质）：保留原有厚度、结构分界、着色范围和纹理。用真实透射、折射、略不均匀的高低光和自然接触阴影表现体积。无色区域不染上背景色；有色区域按原图保持色相、饱和度、分布与渐变，各图一致。避免过曝、尖锐密集高光、整面银白反射、金属镀铬感、黑色硬描边和过度锐化。';
const purpleFoot='只有参考图或确认资料明确显示淡紫杯脚和底座时，才保留这些部位的低饱和本色，不染到透明杯身，不做塑料渐变。不得仅凭商品名推断着色位置。';
const stemShape='杯型以本款商品参考图的外轮廓为准。对图中有杯脚的款式，按杯口、杯身最宽处、杯身收束至杯脚的衔接点、底座外缘定位：沿杯轴保持杯身与杯脚各占总高的比例，横向保持口径、最大杯宽、底座直径的相对宽度，照原图保留杯壁斜度和收底弧线。装入饮品只改变杯内内容；同款多杯分别使用同一轮廓，随距离整体等比缩放、随持握整体倾转。碰杯时让手和整杯移动到杯沿相接，不为交错杯脚或容纳文字而拉长杯身、缩窄底座或移动衔接点；特写按同一轮廓裁切。';

function requestsInset(prompt){
 const positive=prompt.replace(/(?:取消|无需|不需要|不加|不要|不添加|不设|不用|禁止|无|不绘制|不使用)(?:设置|添加|使用|绘制)?(?:圆形|局部|细节)*放大[区框窗圈图镜]?/g,'');
 return /放大(?:区|框|窗|圈|图|镜)|局部放大|圆形放大|插图放大|\binset\b|magnif/i.test(positive);
}
const cupInset='杯具方案已有圆形放大区时，只裁取同一只杯的对应部位，轮廓、厚度与纹理逐一对应，不增设部件或放大框。';
const inset='已有放大区只取同一件商品的对应部位，等比例裁取，纹理方向、边缘厚度及连接点与主体一致；已有引线对准取样处。';

function renderProfile(x,card,planning){
 const execution=!!card&&!planning;
 const rules=[];
 if(x.finish==='clear'){
  rules.push(x.glass?optics:'透明材质表现：按原图保留透光范围、雾度和本色；半透明处只透出柔化轮廓，不改成清透亮面。');
  if(x.glass&&x.purple)rules.push(purpleFoot);
  if(x.glass&&execution)rules.push(glassExecutionOverride);
 }else if(x.finish==='opaque'){
  rules.push('不透明部位遮挡背景，按原图还原表面反光和边缘明暗，不透出后方物体。');
 }else if(x.finish==='frosted'){
  rules.push('磨砂部位保留原有雾度和漫射质感，透光程度按原图，不改成清透亮面。');
 }
 if(x.surface)rules.push(x.surface);
 if(x.shape)rules.push(x.shape);
 if(x.stemmed)rules.push(execution?stemShape:'按原图保留杯身、杯脚和底座的相对比例与衔接位置。');
 const detail=execution?requestsInset(card.prompt||''):planning&&x.kind==='cup';
 if(detail){
  rules.push(x.kind==='cup'?(x.stemmed?glassDetailGuidance:cupInset):inset);
 }
 return rules.join('');
}

export function setsRenderingGuidance(p,card,{planning=false}={}){
 const profiles=productProfiles(p,card);
 const rows=profiles.map(x=>renderProfile(x,card,planning));
 if(new Set(rows).size===1)return rows[0];
 // Local reference numbers follow the card, not the upload or SKU order.
 // Shared reference images cannot disambiguate conflicting SKU rules.
 const groups=new Map();
 const byReference=new Map();
 if(card){
  for(const [i,x] of profiles.entries()){
   for(const id of x.sku.assetIds||[]){
    if(!byReference.has(id))byReference.set(id,new Set());
    byReference.get(id).add(rows[i]);
   }
  }
 }
 rows.forEach((rule,index)=>{
  if(!rule)return;
  const sku=profiles[index].sku;
  const refs=card?.referenceAssetIds?.flatMap((id,i)=>sku.assetIds?.includes(id)&&byReference.get(id)?.size===1?[i+1]:[]);
  const label=card?(refs?.length?'参考图'+refs.join('、'):''):'款式'+(index+1);
  if(!label)return;
  if(!groups.has(rule))groups.set(rule,[]);
  groups.get(rule).push(label);
 });
 return [...groups].map(([rule,labels])=>labels.join('、')+'：'+rule).join('\n');
}

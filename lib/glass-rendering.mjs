// Shared by visual planning and ordinary sets execution; no saved plan is rewritten.
export function isDrinkware(p,card){
 const subject=p.product?.trim()||[p.brief,card?.prompt].join(' ');
 return /杯|酒盏|\b(?:cup|cups|mug|mugs|goblet|tumbler|stemware|wine glass|champagne flute|drinking glass)\b/i.test(subject);
}

export function glassRenderingGuidance(p,card){
 const evidence=[p.product,p.material,p.brief,card?.prompt].join(' ');
 if(!/玻璃|透明|通透|glass/i.test(evidence))return '';
 const cup=isDrinkware(p,card);
 const tint=cup&&/紫|violet|purple|lilac|lavender/i.test(evidence);
 return '透明材质表现（仅适用于商品参考中实际存在的透明材质）：保留原有厚度、结构分界、着色范围和纹理。用真实透射、折射、略不均匀的高低光和自然接触阴影表现体积。无色区域不染上背景色；有色区域按原图保持色相、饱和度、分布与渐变，各图一致。避免过曝、尖锐密集高光、整面银白反射、金属镀铬感、黑色硬描边和过度锐化。'
  +(cup?'杯沿、杯壁厚度和把手连接按原物还原，不增设部件。':'')
  +(tint?'只有参考图或确认资料明确显示淡紫杯脚和底座时，才保留这些部位的低饱和本色，不染到透明杯身，不做塑料渐变。不得仅凭商品名推断着色位置。':'');
}

export const glassExecutionOverride='玻璃用光、本色与局部结构的执行优先级：上述真实光学与本色要求覆盖旧方案中冲突的光效。柔光、条状或轮廓高光均不得抹平折射、制造均匀发亮或过曝。';

export const glassDetailGuidance='杯具方案已有圆形放大区时，放大区只能是同一张画面中那只主杯同一衔接部位的等比例局部，杯壁厚度、收束形状、杯脚及底座的衔接必须与主杯一致；禁止重新设计、换成另一只杯、画成酒杯碗底或其他器型。引线必须准确指向主杯的对应衔接处；不因此新增放大区或改变其他构图。';

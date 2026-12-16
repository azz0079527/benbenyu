// Prompt guidance only: no gate, platform certification, or settlement policy.
export function propPlatformGuidance(p,card,photography){
 if(p?.kind==='sets'&&!/烟灰|烟缸|烟槽|香烟|烟头|烟支|支烟|烟蒂|烟雾|滤嘴|ashtray|cigarette|tobacco/i.test(
  [p.product,p.userRequirements,p.brief,card?.prompt,card?.cateName,JSON.stringify(photography?.task)].join(' '))){
  return '默认不画香烟、烟头、燃烧或烟雾。';
 }
 return '香烟与平台限制：默认不画香烟、烟头、燃烧或烟雾。烟灰缸商品名、烟槽、参考道具、AI 策划或风格示例均不等于用户明确要求。用户要求不出现、平台已提供的限制或本图职责不允许出现时一律禁用，保留空缸与真实结构。若本卡包含香烟，仅限本项目用户明确要求且无限制时呈现：烟身须平直、呈圆柱、粗细一致，滤嘴不扭转、不变形、不与烟身错位，烟槽承托接触清楚、稳定受力，不弯曲或与玻璃融合。平台选择不是实时合规认证，不推测条款或承诺过审。'+(card?'没有可辨认的本项目用户明确要求时，按默认不画执行，不以 AI 方案自行授权。':'');
}

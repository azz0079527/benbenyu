const purchaseAudiences = [
  {
    "name": "Z 世代",
    "attributes": "三线及以上城市，年龄 24 岁以下",
    "traits": "年轻潮流兴趣圈层中的购买决策者，相对看重颜值、设计感与性价比，较易被爆款、小众单品与联名款种草，社交分享意愿往往较强",
    "visual": "人物偏年轻；场景可落在生活、兴趣或社交场合，不必固定为 ins 风桌面；光线清晰、色调有活力，饱和度与质感按产品调整，避免默认套用马卡龙色或胶片滤镜；构图突出产品与使用状态",
    "id": "gen-z"
  },
  {
    "name": "小镇青年",
    "attributes": "四线及以下城市，年龄 18-35 岁",
    "traits": "下沉市场较年轻的消费力量，兼顾潮流感与实用性，对价格较敏感，较常通过直播和促销活动购买",
    "visual": "人物状态生活化、不过度精修；场景常见居家或本地生活环境，按产品改用实际使用场景；光线宜明亮自然，画面真实清晰；构图以看清产品为主，价格感随卖点调整，不必统一做成“平价氛围”",
    "id": "town-youth"
  },
  {
    "name": "小镇中老年",
    "attributes": "四线及以下城市，年龄≥35 岁",
    "traits": "下沉市场较为成熟的消费群体，较多看重实用性、耐用性与使用便利，也会关注品质是否可靠；对品牌溢价往往更谨慎，更信任真实使用演示与口碑推荐",
    "visual": "人物宜与该年龄段相符；场景以居家或真实使用环境为主，按产品调整；光线充足、画面清晰，便于看清功能与质感；构图直接展示产品与使用便利，装饰可从简，但不必做成“完全无装饰”或只强调低价",
    "id": "town-seniors"
  },
  {
    "name": "精致妈妈",
    "attributes": "三线及以上城市，25-35 岁，备孕 / 已育女性，中高消费等级",
    "traits": "家庭消费中的重要购买决策者，相对看重产品安全与品质，决策较理性，部分人有囤货习惯，会对比成分与安全资质。需区分“谁在买”与“谁在用”：实际使用人常为婴幼儿或家庭成员，也常见礼赠。与新锐白领作为主人群互斥，不宜同时作为同一套素材的主人群",
    "visual": "人物多为年轻女性，可出现亲子互动，但须符合真实购买与使用关系，不得用人群标签改写包装适用年龄；场景以居家生活为主，陈设按产品调整，不必固定为原木风；光线柔和自然，色调干净偏暖；构图生活化，可带抓拍感，并让产品用途被看清",
    "strategyTraits": "家庭消费中的重要购买决策者，相对看重产品安全与品质，决策较理性，部分人有囤货习惯，会对比成分与安全资质。需区分“谁在买”与“谁在用”：实际使用人常为婴幼儿或家庭成员，也常见礼赠。",
    "id": "mothers"
  },
  {
    "name": "新锐白领",
    "attributes": "三线及以上城市，25-35 岁，白领 / IT / 金融从业者，中高消费等级",
    "traits": "较注重品质生活与自我提升的城市购买决策者，相对舍得为体验、效率与仪式感付费。与精致妈妈在年龄和城市线级上可能重叠，但作为主人群互斥，不宜同时作为同一套素材的主人群",
    "visual": "人物多为都市职场年龄感，状态干练即可，不必只拍通勤造型；场景可以是办公、通勤或日常生活空间，按产品改用真实使用环境，不必固定为极简冷白空间；光线清晰有层次，色调随产品调整；构图可留白或做细节特写，以看清质感与卖点为准",
    "strategyTraits": "较注重品质生活与自我提升的城市购买决策者，相对舍得为体验、效率与仪式感付费。",
    "id": "white-collar"
  },
  {
    "name": "资深中产",
    "attributes": "三线及以上城市，36-50 岁，白领 / IT / 金融从业者，中高消费等级",
    "traits": "收入相对稳定、消费层级较高，决策较理性，相对看重品牌积淀、服务体验与长期价值。原手册有“八大人群中客单价最高”的表述，此处仅作原手册口径，并非经核验的统计数据",
    "visual": "人物宜偏成熟稳重；场景可以是品质家居或商务空间，材质与陈设按产品调整，不必固定为大理石或实木轻奢；色调可偏低饱和，光线讲究层次，但不要默认做成暗调；构图可用全景或近景表现质感，始终服务产品卖点",
    "strategyTraits": "收入相对稳定、消费层级较高，决策较理性，相对看重品牌积淀、服务体验与长期价值。",
    "id": "middle-class"
  },
  {
    "name": "都市蓝领",
    "attributes": "三线及以上城市，25-35 岁，消费等级偏低",
    "traits": "城市基层从业群体中的购买决策者，更看重实用与性价比，对价格和福利较敏感，对品牌溢价往往更谨慎；同时也会关注品质是否可靠、使用是否便利，并非只买最低价，或完全不在意品牌与体验",
    "visual": "人物状态生活化、真实；场景以日常居住或真实使用环境为主，按产品调整，不必固定为出租屋，也不必靠醒目价格来表现这一人群；光线充足、画面清晰，构图直接好懂，可突出耐用、便利与性价比，装饰从简即可，但不要写成“无装饰、只强调低价”",
    "id": "blue-collar"
  },
  {
    "name": "都市银发",
    "attributes": "三线及以上城市，年龄≥50 岁",
    "traits": "城市中年龄较大的消费群体，其中部分已退休。消费相对稳健，较关注产品安全、品质与操作便捷性，更信任熟人推荐与长期口碑。需区分“谁在买”与“谁在用”：本人可能是使用者，购买有时由成年子女完成，也常见礼赠与代买",
    "visual": "人物宜与该年龄段相符、状态亲切自然，也可按代买或礼赠安排人物关系；场景以居家或轻松使用环境为主，按产品调整；光线明亮柔和，画面清晰、构图简洁，重点让功能、安全感和操作方式被看清，不要只表现低价或“无装饰”",
    "id": "silver"
  }
];

export const purchaseAudienceOptions=purchaseAudiences.map(({id,name})=>({id,name}));

const byId=new Map(purchaseAudiences.map(row=>[row.id,row]));

export function normalizePurchaseAudience(input){
  if(input==null)return null;
  const {primaryId,secondaryId}=input;
  if(byId.has(primaryId)&&(secondaryId==null||byId.has(secondaryId)&&secondaryId!==primaryId)){
    return {primaryId,secondaryId:secondaryId??null};
  }
  throw Object.assign(new Error('请选择一个有效的主人群，次人群须与主人群不同。'),{status:400});
}

export function purchaseAudienceGuidance(project,stage){
  const choice=project.purchaseAudience;
  if(!choice)return '';
  const describe=id=>{
    const row=byId.get(id);
    if(!row)return null;
    const {name,attributes,traits,strategyTraits,visual}=row;
    return {name,attributes,...(stage==='strategy'?{traits:strategyTraits??traits}:{visual})};
  };
  const selected={primary:describe(choice.primaryId),secondary:describe(choice.secondaryId)};
  if(!selected.primary)return '';
  return '用户选择的购买人群（次人群为 null 表示未选）：'+JSON.stringify(selected)+'。以主人群为主要沟通对象及语气参考，次人群只补充同一套表达。购买者与实际使用者可能不同。人群资料不构成商品事实、使用限制或购买动机的商品证据。'+
    (stage==='strategy'?'每个购买动机必须有独立的商品依据。':'按商品和已选策略调整默认视觉倾向，不为主次人群各做一套风格。'+audienceOutputGuidance);
}

export const audienceOutputGuidance='画面描述、提示词和上图文案一律使用具体人物、场景、光线、色调和构图表达，禁止直接使用八大人群选项的名称。';

const compact=value=>value.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase();
const labels=purchaseAudiences.map(row=>compact(row.name));
export function containsPurchaseAudienceLabel(...values){
  return values.filter(value=>typeof value==='string').map(compact).some(value=>labels.some(label=>value.includes(label)));
}

export function strategyFixture(theme='测试主题'){
 const make=(id,motivation)=>({id,basis:['image-1'],meaning:'可见外形支持审美选择',motivation,occasion:id==='a'?'日常餐桌搭配':'准备接待朋友',visualProof:id==='a'?'完整商品与餐具形成色彩呼应':'商品与分享餐盘形成使用关系',tradeoff:'不代表所有买家的需求',checks:{productFit:'来自当前商品的可见特征',distinctiveness:'单靠色彩仍有通用性',visualFeasibility:'无需改变商品结构',claimBoundary:'不依赖未知性能'}});
 return {evidence:[{sourceId:'image-1',observation:'商品外观可以识别'}],directions:[make('a','表达自己的餐桌审美'),make('b','为招待朋友准备协调杯具')],selectedId:'a',selectionReason:'与可见特色关联更直接，画面易于表达',theme,uncertainties:['购买动机未经用户调研验证']};
}

export function purchaseStrategyFixture(){
 const directions=[
  {id:'a',basis:['basis-1'],motivation:'表达自己的餐桌审美',occasion:'日常餐桌搭配',tradeoff:'偏重外观特色'},
  {id:'b',basis:['basis-1'],motivation:'为招待朋友准备协调杯具',occasion:'准备接待朋友',tradeoff:'待客需求需要验证'},
 ];
 return {directions,selectedId:'a',selectionReason:'与商品特色直接相关',theme:'测试主题',uncertainties:[]};
}

export function commercialVisualFixture(){return {visualSystem:Object.fromEntries(['整体调性','画面质感','布光逻辑','色彩体系','字体规范','构图规范'].map(k=>[k,'测试设计建议：'+k])),productReport:Object.fromEntries(['品牌名称识别','产品类型判断','卖点提取','设计风格判断','目标受众推断','产品参数提取','产品细节识别','特殊需求'].map(k=>[k,'已提供资料或待确认：'+k]))};}

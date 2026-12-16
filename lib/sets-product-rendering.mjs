// Only product fields are evidence. Backgrounds, props and generated prose are not.
const categories=[
 ['coaster',/杯(?:子)?垫|隔热垫|\bcoasters?\b/i,'按原图保留垫面外形、边缘厚度和纹理，平放时贴合承托面。'],
 ['accessory',/杯(?:子)?(?:架|盖|刷|套(?!装)|托盘|清洁刷|收纳架|挂架)|(?:cup|mug|glass)\s*(?:holders?|racks?|lids?|brushes?|sleeves?)\b/i,'按配件自身轮廓、开口和接合部位还原，不把适配的容器画成商品。'],
 ['ashtray',/烟灰缸|烟灰盅|烟缸|ashtray/i,'按原图保留缸口、内腔深度与壁厚；已有凹槽的数量、位置、宽度不变。'],
 ['bottle',/花瓶|水瓶|酒瓶|香水瓶|保温瓶|储物瓶|玻璃瓶|水壶|茶壶|\b(?:vases?|bottles?|teapots?)\b/i,'依原图保留口沿、腹部和底部比例，瓶颈、壶嘴或提手仅在原物存在时还原。'],
 ['plate',/餐盘|果盘|碟子|瓷盘|托盘|菜盘|点心盘|\b(?:plates?|trays?)\b/i,'保留盘沿厚度、内凹深度和底部轮廓，俯拍与侧视保持同一形状。'],
 ['bowl',/碗|饭钵|\bbowls?\b/i,'依原图还原碗沿、腹部弧度与底足比例，不改变深浅。'],
 ['box',/收纳盒|收纳箱|首饰盒|保鲜盒|纸巾盒|储物盒|储物箱|\b(?:storage box(?:es)?|organizers?)\b/i,'保持盒体长宽高、转角和开口；原有盖板、分隔及扣件数量和位置不变。'],
 ['rack',/收纳架|置物架|层架|书架|鞋架|\b(?:racks?|shelves|shelf)\b/i,'保留支架的受力关系和原有层板间距，杆件、连接点与层数逐一对应。'],
 ['soft',/抱枕|靠垫|枕套|坐垫|毛巾|桌布|布袋|\b(?:pillows?|cushions?|towels?)\b/i,'保持外廓、厚薄和原有缝线走向，褶皱跟随重力与接触位置，图案随面料自然转折。'],
 ['cup',/杯|酒盏|\b(?:cups?|mugs?|goblets?|tumblers?|stemware|wine glass(?:es)?|champagne flutes?|drinking glass(?:es)?)\b/i,'杯口与底部比例按原图，杯沿、杯壁厚度和把手连接按原物还原，不增设部件。']
];
function category(name){
 if(/奖杯|世界杯|量杯刷|吸盘|吸杯|杯型内衣|罩杯/.test(name))return;
 return categories.find(([,pattern])=>pattern.test(name));
}
const surfaces=[
 ['ceramic',/陶瓷|瓷器|骨瓷|白瓷|陶土|粗陶|瓷杯|瓷碗|瓷盘|ceramic|porcelain/i,'陶瓷按原图区分釉面与露胎，保留反光宽度和细微起伏，不凭空加开片纹。'],
 ['metal',/不锈钢|金属|铝合金|黄铜|铁艺|钛合金|stainless steel|\bmetal\b/i,'金属表面的反射顺着轮廓转折，保留原有拉丝或抛光程度，不改成镜面。'],
 ['wood',/竹木|木质|实木|原木|竹制|木制|胡桃木|橡木|榉木|bamboo|\bwood(?:en)?\b/i,'保持原有木纹方向、拼接边界与本色，纹理随表面透视，不跨部件复制。'],
 ['fabric',/棉麻|纯棉|亚麻|织物|涤纶|聚酯纤维|羊毛|棉布|帆布|cotton|linen|fabric/i,'织物保留原有织纹尺度和绒面方向，明暗随褶皱连续变化。'],
 ['silicone',/硅胶|silicone/i,'硅胶按原图保留柔和反光和边缘厚度，不无故扭曲。'],
 ['resin',/树脂|塑料|亚克力|塑胶|acrylic|resin|plastic/i,'保持原有表面光泽、厚度及成型边界，不擅改材质。'],
 ['glass',/玻璃(?!钢|纤维)|高硼硅|硼硅酸盐|\b(?:borosilicate|glass(?!\s+(?:holder|rack|brush)))\b/i,'']
];
const stem=/高脚|杯脚|紫茎|香槟杯|红酒杯|葡萄酒杯|stemware|champagne flute|wine glass|goblet/i;
const transparent=/透明|通透|透光|\b(?:transparent|translucent|clear)\b/i;
const opaque=/不透明|非透明|无透明|不通透|不透光|无透光|opaque|non[- ]transparent/i;
const frosted=/磨砂|毛玻璃|雾面|frosted/i;

const match=text=>surfaces.filter(([,pattern])=>pattern.test(text));
function profile(p,sku){
 const product=p.product?.trim()||'';
 const variant=sku?.name||'';
 const local=category(variant);
 const [kind, ,shape='']=local||category(product)||[];
 const name=local?variant:product+' '+variant;
 const specific=sku?.material?.trim();
 const material=p.material?.trim();
 // A selected SKU's stated material takes priority over any shared name.
 const localMaterial=specific||(match(variant).length?variant:'');
 const source=localMaterial||material||product;
 const selected=match(source);
 const glass=selected.some(([key])=>key==='glass');
 // A generic SKU material can still have a stated finish on the product.
 const inheritsFinish=!localMaterial||glass&&!transparent.test(variant+' '+source);
 const evidence=[source,variant,inheritsFinish?product:''].join(' ');
 const clear=glass||transparent.test(evidence);
 const finish=opaque.test(evidence)?'opaque':frosted.test(evidence)?'frosted':clear?'clear':'';
 const stemmed=kind==='cup'&&stem.test(name)&&!/无脚|平底款|无杯脚|直筒款|直身款|stemless/i.test(name);
 const purple=stemmed&&/紫|violet|purple|lilac|lavender/i.test(variant||product);
 const surface=selected.map(([, ,rule])=>rule).join('');
 return {sku,kind,shape,surface,glass,finish,stemmed,purple};
}

export function productProfiles(p,card){
 const variants=p.multiSku?p.skus||[]:[];
 if(!variants.length)return [profile(p)];
 const chosen=card?variants.filter(s=>card.skuIds?.includes(s.id)):variants;
 return chosen.length?chosen.map(s=>profile(p,s)):[profile(p)];
}

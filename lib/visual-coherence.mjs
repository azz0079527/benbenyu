import {setsRenderingGuidance} from './glass-rendering.mjs';

export function visualCoherenceGuidance(p,card){
 if(p.kind!=='sets')return '';
 return `整套视觉联系与逐图差异：统一指导负责主题联系，逐图任务各自提供新信息，真实商品确定边界。传播主题可用于首图，不要求后续各图重复同一口号或换词复述；按本轮实际选定的任务目的组织标题和画面，不固定套用五屏结构。配色说明主要基底与主题色的角色，各图按沟通目的选择色彩面积和深浅，不要求每屏全部使用。商品本体保留原色与透明度，背景、环境和图形可呼应其特色色，不把主题色限制为少量点缀，也不默认暖白浅灰背景；任何背景都需保持商品轮廓与层次清楚。道具只在有助于说明商品与使用关系时出现，不能为了统一强制每张加入相同餐盘、布料、植物或色块，不能让场景道具看似销售附件。细节图和参数图可以保持干净，不必复刻场景背景。通过真实纹理及其光影变化建立商品识别，不额外强化纹路，不把纹理变成重复装饰。把手、握持空间等只作可见结构与使用关系描述，不自动推导舒适、省力、不烫手、防滑等功效，也不为强调空间改变结构。
细节展示的画面层级：常规细节工艺图先确定需要解释的真实部位，再设计全貌与局部的关系。对于外形识别重要的独立商品，优先以完整商品为视觉主体，仅在能解释全貌看不清的真实信息时加入局部放大、近景或部位标注；无需放大也能说明时省略辅助框，不把完整商品加放大框固定为默认模板；完整商品保持足够视觉分量，关键轮廓与连接结构清楚，不缩成角落定位小图。不默认采用“大面积纹理墙＋角落小商品＋大标题”，不把该版式反复用于细节相关任务。完整商品也可与主图采用不同机位、摆位和细节关系，不因避免重复主图就强制裁掉商品。明确选择“细节特写”、用户指定纯微距或某个单一细节确实需要近摄时，允许局部作为主体；放大不得超过参考可辨认范围，不补造微观纹路。优先遵守用户明确构图与已确认的逐图方案，不在执行阶段擅自推翻方案，旧方案若已写死大面积特写应在重新策划时完整调整。放大框形状、数量、引线及占比按商品和信息量选择，不固定两个圆圈，不固定所有图使用相同比例。放大区域对应所选SKU的同一真实部位；多SKU不混接局部。文案简短、靠近对应细节，商品与证据先于标题，遵守无文案要求。
策划自检：遮去标题后，承担主题表达的主图和场景仍应体现本轮核心画面关系；常规细节图是否能先认出商品、再看清所讲部位，局部是否确实来自同一商品；各任务是否提供不同信息，避免重复摆拍；色彩、道具与动作不得改变或遮挡商品关键外形。自检在内部完成，不把检查清单或历史避重说明写入最终四段统一指导。统一指导不预设单件或多件构图，逐图数量以实际SKU分配为准。
${setsRenderingGuidance(p,card,{planning:true})}`;
}

function repeatedShots(slots){
 const groups=new Map();
 for(const [index,slot] of slots.entries()){
  const key=slot.typeId==='custom' ? 'custom:'+slot.cateName : slot.typeId||slot.outputKind;
  if(!key)continue;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push('T'+(index+1));
 }
 const repeats=[...groups.values()].filter(ids=>ids.length>1);
 return repeats.length?'同类任务分组对照（仅内部核对）：'+repeats.map(ids=>ids.join('、')).join('；')+'。':'';
}

export function setsShotGuidance(p,batch,requested){
 const count=batch?.slots.length||p.setsPhotography?.tasks?.length||requested.length;
 const silent=p.language==='无文案';
 const shared='在统一指导的视觉识别段写明基底色与主题色的分工。每张 prompt 需独立成图，按选定方向或用户要求写明适用的配色、光线软硬、明暗关系与主体占比，不写“同上页”。白底、固定用途和已定拍摄说明优先，不为统一改底色、改机位或添道具。';
 const evidence='围绕本图用途和已选购买动机，先确定哪一处真实结构或使用动作能回答买家疑问，role 写明本图目的，固定用途原样保留。factBasis 只引用本图所选款式的真实依据，description 和 prompt 写清从哪里看、先看到什么、如何用前后景或明暗分离让关键部位或使用关系可辨。'+
  (batch?'photography.visibleParts 用文字描述支撑本图判断的可见部位，camera 要能拍到这些部位，场景、机位、光线与 prompt 一致。':'')+
  (silent?'只用画面表达。':'核对 lockedCopy，标题所指部位须可见，规格沿用确认值。')+
  '画面只能说明外观时就讲外观，不用特效或摆拍证明性能。';
 if(count===1)return shared+evidence;
 return shared+evidence+repeatedShots(batch?.slots||[])+
  '并排看去掉文字的草图，内部核对每张新增的判断依据，再据此改变景别、视角或主体与环境的空间关系。若两图互换画面仍能说明各自卖点，重排可自由设计的那张，不能只换标题、背景或左右位置。同一卖点可从使用关系递进到结构依据。固定构图、白底、规格和款式对照允许同机位，资料不足时不为求异虚构新卖点或未知视角。';
}

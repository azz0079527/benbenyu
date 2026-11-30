export const measurementNote='尺寸为手工测量，以实物为准';
export const dimensionEndpointGuidance='高度标注：总高度的上端短横线与商品实际最高实体顶缘同高，下端短横线与商品实际底面接触承托平面的位置同高。在商品外侧画竖直尺寸线，用短横向引出线明确对应这两个位置，数值放在线外并留边。避开凹槽、内壁、倒影、阴影和悬空端点。局部高度按已知测量范围标注。若透视或遮挡导致真实端点无法可靠对齐，将原高度数值放入参数区，省略该尺寸线。口径按已确认的开口测量范围标注，部位定义不清时只列数值。';
export function dimensionCopyGuidance(project,card){
 if(project.language==='无文案')return '';
 if(card&&!['specs','specs-detail'].includes(card.typeId)&&!/尺寸|规格|参数/.test([card.cateName,card.title,card.name].join(' ')))return '';
 return `尺寸图固定说明：${card?'本张尺寸/规格参数图':'凡策划尺寸图或规格参数图'}必须在画面底部或参数区下方完整排入“${measurementNote}”。原句保留，只展示一次，使用清晰可读的辅助字号，与主要尺寸有层级区别，不压商品、尺寸线或其他文字，并保留安全边距。此说明不替代准确参数，不修改原有数值、单位、公差或范围。${dimensionEndpointGuidance}`;
}

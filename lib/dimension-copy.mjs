export const measurementNote='尺寸为手工测量，以实物为准';
export function dimensionCopyGuidance(project,card){
 if(project.language==='无文案')return '';
 if(card&&!['specs','specs-detail'].includes(card.typeId)&&!/尺寸|规格|参数/.test([card.cateName,card.title,card.name].join(' ')))return '';
 return `尺寸图固定说明：${card?'本张尺寸/规格参数图':'凡策划尺寸图或规格参数图'}必须在画面底部或参数区下方完整排入“${measurementNote}”。原句保留，只展示一次，使用清晰可读的辅助字号，与主要尺寸有层级区别，不压商品、尺寸线或其他文字，并保留安全边距。此说明不替代准确参数，不修改原有数值、单位、公差或范围。`;
}

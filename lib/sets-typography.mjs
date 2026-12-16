// Keep the layout in the editable card prompt. Only lockedCopy supplies printed text.
export function typographyGuidance(p,stage='plan'){
 if(p.kind!=='sets'||!p.setsCopyWorkflow||p.language==='无文案')return '';
 const direction=stage==='plan'
  ?'整套在视觉识别段沿用已选方向的字体气质和色彩，确定主副标题字形、字重对比与用色。按各图比例、语种、实际文案长度与商品轮廓同步设计构图和排版。'
  :stage==='review'?'仅重写未锁定草稿时按新文案调整排版，不改已锁定版式。'
  :'仅调整原图已有的排版行，按新款构图重定位，保留字体层级和文案。';
 const rows=stage==='sku'?'沿用“主标题排版：”“副标题排版：”行名。':'在每张 prompt 末尾另起一行写“主标题排版：”，有副标题时再另起一行写“副标题排版：”。';
 return direction+rows+'每行只写该层样式，不写文案原文，不另加字段。逐行给出字体风格与字重、字色、字高约占画布宽度的具体百分比、位置与对齐、距边缘的比例、可用行宽和换行方式。按需说明字距和行距，主副标题间距写在副标题行。副标题较小但手机可读，空项不留位置。按构图选择干净区域，避开商品轮廓、关键细节、参数与尺寸线，保持安全边距和明暗对比，不统一套用左上角或固定字号。参数按款式分组，标题避让数值与引线，白底保持纯白。';
}

// Only remove dedicated layout lines. Preserve unrelated composition and user edits.
export function activeTypography(prompt,p,copy){
 if(p.kind!=='sets'||!p.setsCopyWorkflow)return prompt;
 const silent=p.language==='无文案';
 return String(prompt??'').replace(/^[ \t]*(主|副)标题排版[：:][^\r\n]*(?:\r?\n|$)/gm,(line,role)=>
  !silent&&String(copy?.[role==='主'?'headline':'subheadline']??'').trim()?line:'').trim();
}


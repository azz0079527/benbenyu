export const directionFields = {
  theme:'创意主题', concept:'设计理念', visualHook:'视觉钩子', palette:'色彩体系',
  lighting:'光影质感', typography:'字体与版式', sceneComposition:'场景与构图方向'
};

export const directionId = direction => direction.directionUid || direction.id;

export function normalizeDirection(direction) {
  if (!direction || typeof direction !== 'object') return null;
  const {title='',theme='',concept,reason='',visualHook='',palette='',lighting='',typography='',sceneComposition,scene,composition} = direction;
  return {title,theme,concept:concept ?? reason,visualHook,palette,lighting,typography,
    sceneComposition:sceneComposition ?? [scene,composition].filter(Boolean).join('\n\n')};
}

export function directionForDisplay(direction) {
  const row = normalizeDirection(direction);
  return {...row,theme:row.theme || row.title+'（主题未单独填写）',
    typography:row.typography || '本条为旧版方向，未包含字体与版式，后续策划将按平台默认层级补全，不编造该方向的字体结论。'};
}

export function selectedDirection(project) {
  return (project.styleDirections || []).find(d => directionId(d) === project.selectedStyleDirectionId);
}

export function selectedSetsScene(project) {
  const direction = selectedDirection(project);
  return project.kind==='sets'&&direction?.sharedSceneVersion===1&&!project.setsVisualNeedsReview&&!project.selectedStyleDirection?.needsReview
    ? direction.sceneComposition : '';
}

export function manualStyle(project) {
  if (typeof project.styleManual === 'string') return project.styleManual;
  const style = project.style || '';
  for (const d of project.styleDirections || []) {
    if (d.schemaVersion === 2) continue;
    const original = project.kind === 'setsLab'
      ? ['title','reason','visualHook','palette','lighting','scene','composition'].map(k => d[k]).join('\n')
      : `${d.title}。${d.reason?'方向说明：'+d.reason+'。':''}${d.visualHook?'视觉钩子：'+d.visualHook+'。':''}配色：${d.palette}。光线参考：${d.lighting}。可探索场景：${d.scene}。构图示例：${d.composition}。以上为整套创意参考，各图按目的独立延展场景与版式。保持商品自身外观与颜色一致。`;
    if (original.trim() && style === original) return '';
    if (original.trim() && style.endsWith('\n\n'+original)) return style.slice(0,-original.length-2);
  }
  return style;
}

export function updateManualStyle(project, value) {
  if (value === manualStyle(project)) return;
  const selected = selectedDirection(project);
  project.style = project.styleManual = value;
  if (selected) project.selectedStyleDirection = {...normalizeDirection(selected),needsReview:true};
}

export function savedDirectionSelection(draft, previous) {
  const priorManual = manualStyle(previous);
  const manual = typeof draft.style === 'string' && draft.style !== previous.style ? draft.style : priorManual;
  const oldId = previous.selectedStyleDirectionId;
  const requested = Object.hasOwn(draft,'selectedStyleDirectionId') ? draft.selectedStyleDirectionId : oldId;
  const selected = selectedDirection({...previous,selectedStyleDirectionId:requested});
  const needsReview = !!selected && requested === oldId &&
    (manual !== priorManual || (previous.selectedStyleDirection?.needsReview === true && draft.selectedStyleDirection?.needsReview !== false));
  return {style:manual,styleManual:manual,selectedStyleDirectionId:selected?requested:null,
    selectedStyleDirection:selected?{...normalizeDirection(selected),needsReview}:null};
}

export function directionPlanningInput(project) {
  const direction = normalizeDirection(selectedDirection(project));
  return {styleManual:manualStyle(project),selectedStyleDirection:direction?{
    ...direction,needsReview:project.selectedStyleDirection?.needsReview===true
  }:null};
}

export const directionPlanningRules = '用户最新明确的风格要求优先。已选方向仅确定整套主题与抽象氛围。方向中若包含具体背景、颜色、道具、场景关系或拍法，仅视为参考，由逐图策划按本图任务独立决定是否采用。标记 needsReview 的方向仅作为未核对参考。字体与版式为空时采用平台可读的默认层级，不发明该方向的字体规范。未单列主题时不将名称当成已定主题。场景与构图方向是参考，逐图卖点、实际文案及构图由本步骤确定，不继承固定机位。';

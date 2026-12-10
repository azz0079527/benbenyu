import {strategyHandoff} from './creative-strategy.mjs';

export function userPlanningTheme(project){
 return typeof project.manualTheme==='string'&&project.manualTheme.trim()?project.manualTheme:'';
}

export function setsPlanningProject(project,selectedStrategy){
 const saved=project.setsStrategy;
 const preparedCreativeStrategy={...selectedStrategy,selectedId:saved.selectedId,theme:saved.result.theme};
 const copy={...project,preparedCreativeStrategy};
 const theme=userPlanningTheme(project);
 if(theme)copy.manualTheme=theme;
 else delete copy.manualTheme;
 return copy;
}

export function planningStrategyHandoff(strategy){
 const handoff=strategyHandoff(strategy);
 if(!handoff)return null;
 const {theme,selected}=handoff;
 const uncertainties=(Array.isArray(strategy.uncertainties)?strategy.uncertainties:[])
  .filter(row=>row&&Array.isArray(row.directionIds)&&row.directionIds.includes(strategy.selectedId))
  .map(({text,impact})=>({text,impact}));
 return {...(theme===selected.motivation?{}:{theme}),selected,uncertainties};
}

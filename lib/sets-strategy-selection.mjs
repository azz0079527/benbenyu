import {createHash} from 'node:crypto';
import {analysisInputKey} from './analysis-input.mjs';
import {manualStyle} from '../public/visual-directions.js';

export function legacySetsStrategyKey(project) {
  const facts=analysisInputKey({...project,workspaceClosed:false,workspaceReset:false});
  return createHash('sha256').update(JSON.stringify([
    facts,project.evidenceSellingPoints,project.userRequirements,project.manualTheme,
    manualStyle(project),project.researchEnabled!==false,
    ...(project.purchaseAudience?[project.purchaseAudience.primaryId,project.purchaseAudience.secondaryId]:[]),
  ])).digest('hex');
}

export function setsStrategyKey(project) {
  const facts=analysisInputKey({...project,workspaceClosed:false,workspaceReset:false});
  return createHash('sha256').update(JSON.stringify([
    facts,project.evidenceSellingPoints,project.userRequirements,project.manualTheme,
    [], // Preserve keys for strategies that already had no research summaries.
    ...(project.purchaseAudience?[project.purchaseAudience.primaryId,project.purchaseAudience.secondaryId]:[]),
  ])).digest('hex');
}

export function upgradeLegacySetsStrategy(project) {
  const entry=project.setsStrategy;
  if(!entry||entry.needsReview||entry.inputKey!==legacySetsStrategyKey(project))return project;
  return {...project,setsStrategy:{...entry,inputKey:setsStrategyKey(project)}};
}

export function markSetsDownstreamForReview(project,{strategy=false}={}) {
  if(strategy&&project.setsStrategy)project.setsStrategy={...project.setsStrategy,needsReview:true};
  if(project.styleDirections?.length){
    project.setsVisualNeedsReview=true;
    project.selectedStyleDirectionId=null;
    project.selectedStyleDirection=null;
  }
  if(project.cards?.length)project.setsPlanNeedsReview=true;
  return project;
}

export function selectedSetsStrategy(project) {
  const entry=project.setsStrategy;
  if(!entry||entry.needsReview||
    (entry.inputKey!==setsStrategyKey(project)&&entry.inputKey!==legacySetsStrategyKey(project)))return null;
  const direction=entry.result.directions.find(row=>row.id===entry.selectedId);
  if(!direction)return null;
  const recommended=entry.result.selectedId===direction.id;
  return {...entry.result,selectedId:direction.id,
    selectionReason:recommended?entry.result.selectionReason:'用户选择此购买动机。',
    theme:project.manualTheme||(recommended?entry.result.theme:direction.motivation.slice(0,250)),
  };
}

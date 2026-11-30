import {researchCacheValid} from './web-research.mjs';
import {requestedDirections} from './gallery.mjs';
import {mayReviewMarketing} from './marketing-review.mjs';

// Use the same rule matcher as reservations. Estimation never writes or calls a model.
export function estimatePlan(project,settings,assets,quote){
  if(!assets.length)return {total:0,textCost:0,imageCost:0,imageCount:0,imageUnit:0,textCalls:0,textUnit:0,model:project.globalImageModel||settings.imageModel||'',resolution:project.resolution||'1K',sample:false,empty:true,direct:project.kind!=='sets'&&['auto','quick'].includes(project.executionMode),quick:project.executionMode==='quick',immediate:0};
  const sample=assets.length>0&&assets.every(a=>a.mime==='image/svg+xml');
  const video=project.kind==='video',quick=project.executionMode==='quick';
  const imageCount=video?0:project.kind==='clothing'?(project.sceneCount||6):requestedDirections(project).length;
  const noText=sample||video||quick||project.kind==='clothing'&&(project.textMode==='demo'||!settings.textReady);
  const researchCalls=!noText&&project.kind==='sets'&&project.mode==='live'&&project.researchEnabled!==false&&!researchCacheValid(project)?1:0;
  const textCalls=researchCalls+(noText?0:(project.kind==='sets'&&project.explorationPending?2:1)+(mayReviewMarketing(project)?1:0));
  const model=project.globalImageModel||settings.imageModel||'',resolution=project.resolution||'1K';
  const imageUnit=sample?0:quote('image_'+project.kind,{model,resolution}).cost;
  const textUnit=quote('text_plan',{model:settings.textModel||'',resolution:'text'}).cost;
  const visualReviewCalls=!sample&&project.kind==='sets'&&project.mode==='live'&&settings.textReady&&project.visualReviewEnabled!==false?imageCount:0;
  const visualReviewCost=visualReviewCalls*textUnit;
  const textCost=textCalls*textUnit,imageCost=imageCount*imageUnit,total=textCost+imageCost+visualReviewCost;
  const direct=project.kind!=='sets'&&['auto','quick'].includes(project.executionMode);
  return {total,textCost,researchCalls,imageCost,visualReviewCalls,visualReviewCost,imageCount,imageUnit,textCalls,textUnit,model,resolution,sample,direct,quick,immediate:direct?total:textCost};
}

export function timingDuration(timing,start,end){
 const a=Date.parse(timing?.[start]),b=Date.parse(timing?.[end]);
 return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,b-a):null;
}
export function createGenerationTiming(queuedAt,record,clock=()=>new Date().toISOString()){
 const timing={queuedAt,startedAt:clock()};record({...timing});
 return stage=>{timing[stage]=clock();record({...timing});};
}

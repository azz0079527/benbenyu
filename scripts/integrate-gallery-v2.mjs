import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);const file=n=>new URL(n,root);
let s=await readFile(file('server.mjs'),'utf8');
s="import {directions,categoryTemplates,galleryFields,normalizeTask,productAssetIds,galleryPrompt,structuredPlan,presetPlan,snapshotBatch,batchSummary} from './lib/gallery.mjs';\n"+s;
s=s.replace("const config=JSON.parse(await readFile(path.join(ROOT,'config/tools.json'),'utf8'));","const config=JSON.parse(await readFile(path.join(ROOT,'config/tools.json'),'utf8'));\nconfig.directions=directions;config.categoryTemplates=categoryTemplates;");
s=s.replace("previous={...previous,material};","previous={...previous,material,...galleryFields(b,previous,config)};");
const cs=s.indexOf('  const cards=Array.isArray(b.cards)?'),ce=s.indexOf('\n  if(new Set(cards',cs);
s=s.slice(0,cs)+"  const taskContext={...previous,...b,assetPurposes:previous.assetPurposes,ratio:config.ratios.includes(b.ratio)?b.ratio:'1:1',quality:config.qualities.includes(b.quality)?b.quality:'auto'};\n  const cards=Array.isArray(b.cards)?b.cards.slice(0,25).map((c,i)=>normalizeTask(c,i,taskContext,config)):[];"+s.slice(ce);
s=s.replace("jobs:store.list('jobs'),settings:","jobs:store.list('jobs'),batches:store.list('batches').map(b=>batchSummary(b,store.list('jobs'))),settings:");
s=s.replace('const refs=project.assetIds.map(k=>find(\'assets\',k));',"const refs=(action==='analyze'?project.assetIds:productAssetIds(project)).map(k=>find('assets',k));");
const ps=s.indexOf('        let cards=localPlan('),pe=s.indexOf("      if(req.method==='GET'&&action==='export')",ps);
s=s.slice(0,ps)+`        let plan,source='demo';
        if(project.kind==='video')plan={globalVisualDirection:project.style,cards:localPlan(project)};
        else if(project.executionMode==='quick'){if(project.planningMode!=='free')fail(400,'极速出图仅限自由组合');plan=presetPlan(project,config);source='quick';}
        else if(useAI){plan=structuredPlan(await textPlan(cfg(),galleryPrompt(project),project.assetIds.map(k=>find('assets',k))),project,config);source='ai';}
        else plan=presetPlan(project,config);
        if(find('projects',project.id).updatedAt!==project.updatedAt)fail(409,'策划期间企划已修改，请重新生成方案。');
        const saved=store.put('projects',{...project,...plan,planSource:source,planModel:source==='ai'?cfg().textModel:null,planningState:{schemaVersion:2,planningMode:project.planningMode||'smart',executionMode:project.executionMode||'confirm',directionCounts:project.directionCounts,categoryTemplate:project.categoryTemplate},updatedAt:now()});
        if(project.kind!=='video'&&['auto','quick'].includes(project.executionMode)){try{const queued=enqueue(saved,{});void work();return json(res,200,{...saved,autoSubmission:{batchId:queued.batchId,status:'queued'}});}catch(e){return json(res,200,{...saved,autoSubmission:{status:'blocked',error:e.message}});}}
        return json(res,200,saved);
      }
      if(req.method==='POST'&&action==='generate'){
        const queued=enqueue(project,await body(req));json(res,202,queued);void work();return;
      }
`+s.slice(pe);
const before="async function body(req)";
s=s.replace(before,`function enqueue(project,b){
  if(project.kind==='video')fail(400,'当前视频工作台仅支持分镜策划与导出。');
  if(project.mode==='live')requireLive(cfg());
  if(!productAssetIds(project).length)fail(400,'请至少上传一张商品图，参数图不能用于生成。');
  const cards=project.cards.filter(c=>c.selected&&(!b.cardIds||b.cardIds.includes(c.id))).map((c,i)=>normalizeTask(c,c.index??i,project,config));
  const existing=store.list('jobs');if(existing.some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)&&cards.some(c=>c.id===j.cardId)))fail(409,'选中任务已有生成进行中，请等待完成。');
  const {batch,jobs}=snapshotBatch(project,cards,cfg());store.put('batches',batch);jobs.forEach(j=>store.put('jobs',j));return {batchId:batch.id,jobs};
}
`+before);
const loc="    if(req.method==='POST'&&p==='/api/settings'){";
s=s.replace(loc,`    const bm=p.match(/^\\/api\\/batches\\/([^/]+)\\/(retry|restore|export)$/);
    if(bm){const batch=find('batches',bm[1]);const action=bm[2];
      if(req.method==='POST'&&action==='retry'){
        const jobs=store.list('jobs').filter(j=>j.batchId===batch.id);if(jobs.some(j=>['queued','running'].includes(j.status)))fail(409,'此批次仍在执行，请稍后重试失败项。');
        const failed=jobs.filter(j=>j.status==='failed');if(!failed.length)fail(400,'此批次没有失败项。');if(failed.some(j=>j.mode==='live'))requireLive(cfg());
        for(const j of failed)store.put('jobs',{...j,status:'queued',error:null,attempts:(j.attempts||1)+1,updatedAt:now()});json(res,202,{retried:failed.length});void work();return;
      }
      if(req.method==='POST'&&action==='restore'){
        const restored=validateDraft({...batch.snapshot,name:batch.projectName+' · 历史副本'},{});return json(res,201,store.put('projects',restored));
      }
      if(req.method==='GET'&&action==='export'){
        const jobs=store.list('jobs').filter(j=>j.batchId===batch.id);const files=[{name:'batch.json',data:JSON.stringify({...batch,jobs},null,2)},{name:'README.txt',data:'mode=demo 的结果为原图排版，非 AI 生成。批次快照不随草稿后续编辑改变。'}];
        for(const j of jobs.filter(j=>j.status==='succeeded')){const a=find('assets',j.resultId);files.push({name:j.id+path.extname(a.filename),data:await readFile(a.diskPath)});}
        res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="shiguang-batch.zip"'});res.end(zip(files));return;
      }
    }
`+loc);
s=s.replace("{name:'project.json',data:JSON.stringify(project,null,2)}", "{name:'project.json',data:JSON.stringify(project,null,2)},{name:'batches.json',data:JSON.stringify(store.list('batches').filter(b=>b.projectId===project.id),null,2)}");
await writeFile(file('server.mjs'),s);
s=await readFile(file('lib/provider.mjs'),'utf8');s=s.replace("form.set('model',c.imageModel)","form.set('model',job.model||c.imageModel)");await writeFile(file('lib/provider.mjs'),s);

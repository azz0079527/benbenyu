import {commercialVisualFixture} from './helpers/creative-strategy.mjs';
import {strategyFixture} from './helpers/creative-strategy.mjs';
import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
test('结构化策划、逐图参数、批次快照、部分失败重试、历史恢复及执行模式',async()=>{
  const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dir=await mkdtemp(path.join(tmpdir(),'shiguang-gallery-'));
  let child,base,textCalls=0,imageCalls=0,failSecond=true,auditBad=false;const uploads=[];
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
  const mock=http.createServer(async(req,res)=>{
    const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks).toString();res.setHeader('Content-Type','application/json');
    if(req.url==='/v1/chat/completions'){textCalls++;const prompt=JSON.parse(raw).messages[1].content[0].text;if(prompt.includes('你是电商成图视觉审核员')){
      const images=JSON.parse(raw).messages[1].content.filter(c=>c.type==='image_url');assert.equal(images.length,2);assert.ok(images.every(i=>i.image_url.url.startsWith('data:image/png;base64,')));
      const out=auditBad?{}:{verdict:'acceptable',summary:'测试图已对照',dimensions:['fidelity','focus','color','composition','typography','theme'].map(key=>({key,status:'pass',evidence:'可见图片证据'})),issues:[],suggestedEdit:''};
      res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));return;
    }if(prompt.includes('你是电商营销画面审核')){const tasks=JSON.parse(prompt.split('待审核任务：')[1].split('\n只返回JSON')[0]);res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({items:tasks.map(c=>({id:c.id,status:'pass',reason:'测试方案通过'}))})}}]}));return;}assert.match(prompt,/globalVisualDirection/);res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({...commercialVisualFixture(),creativeStrategy:strategyFixture(),globalVisualDirection:'全套紫罗兰与暖金，统一侧逆光，保留杯柄形态',items:[{name:'主视觉海报',cateName:'营销主图海报',directionInstanceId:'poster',role:'清晰展现商品识别特征',prompt:'本任务海报说明',imgRatio:'1:1',imgNum:1,referenceImageNumbers:[1]},{name:'日常场景',cateName:'生活场景',directionInstanceId:'scene',role:'展示使用关系',prompt:'本任务场景说明',imgRatio:'2:3',imgNum:1,referenceImageNumbers:[1]}]})}}]}));return;}
    imageCalls++;uploads.push(raw);if(raw.includes('本任务场景说明')&&failSecond){failSecond=false;res.writeHead(503);res.end('{}');return;}res.end(JSON.stringify({data:[{b64_json:png}]}));
  });
  try{
    await new Promise(r=>mock.listen(0,'127.0.0.1',r));
    child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'1',ALLOW_TEXT_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'mock-secret',AI_TEXT_MODEL:'mock-vision',AI_IMAGE_MODEL:'mock-image',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
    base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
    async function api(p,method='GET',body,status=200){const r=await fetch(base+p,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
    async function settled(batchId){for(let i=0;i<100;i++){const s=await api('/api/state');const b=s.batches.find(b=>b.id===batchId);if(b&&!['queued','running'].includes(b.status))return {s,b};await new Promise(r=>setTimeout(r,40));}throw Error('批次超时');}
    const product=await api('/api/assets','POST',{name:'商品原图.png',data:'data:image/png;base64,'+png},201),spec=await api('/api/assets','POST',{name:'参数专用图.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},201);
    let p=await api('/api/projects','POST',{name:'批次测试',product:'杯子',brief:'容量320mL',material:'高硼硅',assetIds:[product.id,spec.id],assetPurposes:{[product.id]:'product',[spec.id]:'spec'},count:2,planningMode:'free',directionCounts:{poster:1,scene:1},executionMode:'confirm',researchEnabled:false,visualReviewEnabled:false,textMode:'live',mode:'live',globalImageModel:'mock-image'},201);
    p=await api(`/api/projects/${p.id}/plan`,'POST',{});assert.equal(textCalls,2);assert.equal(imageCalls,0);assert.equal(p.cards.length,2);assert.ok(p.globalVisualDirection.includes('紫罗兰'));assert.equal(p.cards[1].outputKind,'main');assert.deepEqual(p.cards[0].referenceAssetIds,[product.id]);
    const invalid=structuredClone(p);invalid.cards[0].referenceAssetIds=[spec.id];await api(`/api/projects/${p.id}`,'PUT',invalid,400);
    p.cards[0].imgNum=2;p.cards[0].model='task-model';p.cards[0].quality='high';p.cards[0].prompt+=' 人工编辑';p=await api(`/api/projects/${p.id}`,'PUT',p);
    const submitted=await api(`/api/projects/${p.id}/generate`,'POST',{},202);assert.equal(submitted.jobs.length,3);assert.equal(submitted.jobs[0].model,'task-model');assert.equal(submitted.jobs[2].size,'1024x1536');assert.ok(submitted.jobs.every(j=>j.globalVisualDirection===p.globalVisualDirection));assert.ok(submitted.jobs.every(j=>!j.assetIds.includes(spec.id)));
    await api(`/api/projects/${p.id}/generate`,'POST',{},409);
    p.globalVisualDirection='草稿后改动';p=await api(`/api/projects/${p.id}`,'PUT',p);
    let {s,b}=await settled(submitted.batchId);assert.equal(b.status,'partial');assert.equal(b.counts.succeeded,2);assert.equal(b.counts.failed,1);assert.ok(b.globalVisualDirection.includes('紫罗兰'));assert.ok(!JSON.stringify(b).includes('mock-secret'));
    assert.ok(uploads.every(raw=>!raw.includes(spec.filename)));assert.ok(uploads.every(raw=>!raw.includes('统一侧逆光')));assert.ok(uploads.every(raw=>raw.includes('对应商品参考')));assert.ok(uploads[0].includes('task-model'));assert.ok(uploads[0].includes('人工编辑'));
    const existingSuccess=s.jobs.filter(j=>j.batchId===b.id&&j.status==='succeeded').map(j=>[j.id,j.resultId]);
    const failedJob=s.jobs.find(j=>j.batchId===b.id&&j.status==='failed'),batchCount=s.batches.length,jobCount=s.jobs.length;
    failSecond=true;
    const singleRetry=await api(`/api/jobs/${failedJob.id}/retry`,'POST',{},202);
    assert.equal(singleRetry.job.id,failedJob.id);assert.equal(singleRetry.job.batchId,b.id);assert.equal(singleRetry.job.attempts,2);
    ({s,b}=await settled(b.id));assert.equal(b.status,'partial');assert.equal(s.batches.length,batchCount);assert.equal(s.jobs.length,jobCount);
    const sameJob=s.jobs.find(j=>j.id===failedJob.id);
    for(const key of ['cardIndex','outputIndex','prompt','model','assetIds','globalVisualDirection'])assert.deepEqual(sameJob[key],failedJob[key]);
    for(const [id,result]of existingSuccess)assert.equal(s.jobs.find(j=>j.id===id).resultId,result);
    await api(`/api/jobs/${existingSuccess[0][0]}/retry`,'POST',{},409);
    const retried=await api(`/api/batches/${b.id}/retry`,'POST',{},202);assert.equal(retried.retried,1);({s,b}=await settled(b.id));assert.equal(b.status,'succeeded');assert.equal(imageCalls,5);for(const [id,result]of existingSuccess)assert.equal(s.jobs.find(j=>j.id===id).resultId,result);
    assert.equal(s.jobs.find(j=>j.id===failedJob.id).attempts,3);assert.equal(s.jobs.length,jobCount);assert.equal(s.batches.length,batchCount);
    const restored=await api(`/api/batches/${b.id}/restore`,'POST',{},201);assert.notEqual(restored.id,p.id);assert.equal(restored.cards[0].imgNum,2);assert.equal(restored.material,'高硼硅');assert.ok(restored.globalVisualDirection.includes('紫罗兰'));assert.equal(restored.assetPurposes[spec.id],'spec');
    const bytes=Buffer.from(await(await fetch(base+`/api/batches/${b.id}/export`)).arrayBuffer());assert.equal(bytes.readUInt32LE(0),0x04034b50);assert.ok(bytes.includes(Buffer.from('batch.json')));
    await api('/api/projects','POST',{...restored,executionMode:'quick',planningMode:'smart'},400);
    const quick=await api('/api/projects','POST',{...restored,planningMode:'free',executionMode:'quick',researchEnabled:false,visualReviewEnabled:false,textMode:'live',mode:'demo',directionCounts:{white:1}},201);const qp=await api(`/api/projects/${quick.id}/plan`,'POST',{});assert.equal(textCalls,2);assert.equal(qp.planSource,'quick');assert.equal(qp.autoSubmission.status,'queued');await settled(qp.autoSubmission.batchId);assert.equal(imageCalls,5);
    const auto=await api('/api/projects','POST',{...restored,planningMode:'smart',count:2,executionMode:'auto',researchEnabled:false,visualReviewEnabled:false,textMode:'live',mode:'demo'},201);const ap=await api(`/api/projects/${auto.id}/plan`,'POST',{});assert.equal(textCalls,4);assert.equal(ap.autoSubmission.status,'queued');await settled(ap.autoSubmission.batchId);assert.equal(imageCalls,5);
    const auditJobId=existingSuccess[0][0],beforeImages=imageCalls;
    const report=await api('/api/jobs/'+auditJobId+'/visual-review','POST',{});assert.equal(report.status,'succeeded');assert.deepEqual(report.referenceAssetIds,[product.id]);assert.equal(imageCalls,beforeImages);
    auditBad=true;await api('/api/jobs/'+auditJobId+'/visual-review','POST',{},500);
    const kept=(await api('/api/state')).jobs.find(j=>j.id===auditJobId);assert.equal(kept.visualReview.status,'failed');assert.equal(kept.status,'succeeded');assert.equal(kept.resultId,existingSuccess[0][1]);assert.equal(imageCalls,beforeImages);
    auditBad=false;
    const auditedProject=await api('/api/projects','POST',{...restored,executionMode:'confirm',mode:'live',visualReviewEnabled:true},201);
    const submittedAudit=await api('/api/projects/'+auditedProject.id+'/generate','POST',{},202);
    let auditState;for(let i=0;i<100;i++){auditState=await api('/api/state');const jobs=auditState.jobs.filter(j=>j.batchId===submittedAudit.batchId);if(jobs.length&&jobs.every(j=>j.visualReview?.status==='succeeded'))break;await new Promise(r=>setTimeout(r,40));}
    assert.ok(auditState.jobs.filter(j=>j.batchId===submittedAudit.batchId).every(j=>j.status==='succeeded'&&j.visualReview?.status==='succeeded'));
  }finally{if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}mock.closeAllConnections();await new Promise(r=>mock.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shiguang-gallery-'));await rm(dir,{recursive:true,force:true});}
});

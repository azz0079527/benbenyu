import {commercialVisualFixture,purchaseStrategyFixture} from './helpers/creative-strategy.mjs';
import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test,describe} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
async function setup(t,options={}){
  const {failScene=false,executionMode='confirm',visualReviewEnabled=false,planningMode='free'}=options;
  const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dir=await mkdtemp(path.join(tmpdir(),'shiguang-gallery-'));
  let child,base,auditCalls=0,textCalls=0,imageCalls=0,failSecond=failScene,auditBad=false;const uploads=[];
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
  const mock=http.createServer(async(req,res)=>{
    const chunks=[];
    for await(const c of req)chunks.push(c);
    const raw=Buffer.concat(chunks).toString();
    res.setHeader('Content-Type','application/json');
    if(req.url==='/v1/chat/completions'){
      textCalls++;
      const {content}=JSON.parse(raw).messages[1];
      const prompt=content.find(c=>c.type==='text').text;
      if(prompt.includes('你是电商成图视觉审核员')){
        auditCalls++;
        const images=content.filter(c=>c.type==='image_url');
        assert.equal(images.length,2);
        assert.ok(images.every(i=>i.image_url.url.startsWith('data:image/png;base64,')));
        const out=auditBad?{}:{verdict:'acceptable',summary:'测试图已对照',dimensions:['fidelity','focus','color','composition','typography','theme'].map(key=>({key,status:'pass',evidence:'可见图片证据'})),issues:[],suggestedEdit:''};
        res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));return;
      }
      let out;
      const visual={styleDirections:['色彩呼应','轮廓对照','餐桌叙事'].map((title,i)=>({title,theme:['清新餐桌','光线勾边','相聚时光'][i],visualHook:['原色对比','透光边缘','分享餐盘'][i],concept:'呈现商品特点',palette:'保留商品原色',lighting:'柔光',typography:'简洁',sceneComposition:'自然构图'}))};
      if(prompt.startsWith('本次只生成电商套图策略文案'))out={creativeStrategy:purchaseStrategyFixture()};
      else if(prompt.startsWith('仅生成三个供选择'))out=visual;
      else if(prompt.startsWith('你是电商营销画面审核')){
        const {targets}=JSON.parse(prompt.split('\n').find(line=>line.startsWith('{')&&line.includes('"targets":')));
        out={items:targets.map(({id})=>({id,status:'pass',reason:'可见杯身纹理'}))};
      }else {
        if(!prompt.includes('只返回JSON：')){res.writeHead(400);res.end(JSON.stringify({error:{message:prompt.slice(0,100)}}));return;}
        const template=JSON.parse(prompt.split('只返回JSON：')[1].split('。以上为本次')[0]);
        const items=['海报','场景','细节','手持','展示'].slice(0,planningMode==='smart'?5:2).map((name,i)=>({
          taskId:'T'+(i+1),name,role:planningMode==='smart'?['展示杯身纹理','展示餐桌饮水','呈现把手连接','展示握持方法','展现杯底结构'][i]:template.items[i].role,
          photography:{scene:'纯色台面',props:[],lighting:'侧方柔光',camera:'平视',visibleParts:'完整杯身'},
          prompt:'本任务'+name+'说明\n主标题排版：中粗黑体，字高约占画布宽度7%，深蓝色，左上对齐。',lockedCopy:{headline:'透明杯身'+name,subheadline:'',paramText:''},
          imgRatio:i?'2:3':'1:1',imgNum:1,referenceImageNumbers:[1]
        }));
        out={...commercialVisualFixture(),globalVisualDirection:'全套紫罗兰与暖金，统一侧逆光，保留杯柄形态',items};
      }
      res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));return;
    }
    imageCalls++;uploads.push(raw);if(raw.includes('本任务场景说明')&&failSecond){failSecond=false;res.writeHead(503);res.end('{}');return;}res.end(JSON.stringify({data:[{b64_json:png}]}));
  });
  t.after(async()=>{
    if(child&&child.exitCode===null){
      const done=new Promise(r=>child.once('exit',r));
      child.kill();
      await done;
    }
    mock.closeAllConnections();
    await new Promise(r=>mock.close(r));
    assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));
    assert.ok(path.basename(dir).startsWith('shiguang-gallery-'));
    await rm(dir,{recursive:true,force:true});
  });
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  const endpoint='http://127.0.0.1:'+mock.address().port+'/v1';
  child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{
    ...process.env,PORT:'0',STUDIO_LISTEN_HOST:'127.0.0.1',STUDIO_DATA_DIR:dir,
    ALLOW_MODEL_REQUESTS:'1',ALLOW_TEXT_REQUESTS:'1',
    AI_BASE_URL:endpoint,AI_API_KEY:'mock-secret',AI_TEXT_MODEL:'mock-vision',
    AI_IMAGE_BASE_URL:endpoint,AI_IMAGE_API_KEY:'mock-secret',AI_IMAGE_MODEL:'mock-image'
  },stdio:['ignore','pipe','pipe'],windowsHide:true});
  base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.stderr.resume();child.on('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(Error('测试服务退出 '+code));});});
  async function api(route,method='GET',body,status=200){
    const res=await fetch(base+route,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const data=await res.json();
    assert.equal(res.status,status,route+' '+JSON.stringify(data).slice(0,350));
    return data;
  }
  async function settled(batchId){
    // Ordinary sets stagger image starts by four seconds, including retries.
    const deadline=Date.now()+25000;
    let status;
    do{
      const s=await api('/api/state');
      const b=s.batches.find(b=>b.id===batchId);
      status=b?.status;
      if(b&&!['queued','running'].includes(status))return {s,b};
      await new Promise(r=>setTimeout(r,200));
    }while(Date.now()<deadline);
    throw Error('批次超时 '+batchId+' '+status);
  }
  // Only the temporary server is configured, with loopback model endpoints.
  const {prices}=await api('/api/admin/overview');
  await api('/api/admin/prices','POST',{prices:{...prices,text_visual_direction:0}});
  const product=await api('/api/assets','POST',{name:'商品原图.png',data:'data:image/png;base64,'+png},201),spec=await api('/api/assets','POST',{name:'参数专用图.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},201);
  let p=await api('/api/projects','POST',{kind:'sets',name:'批次测试',product:'杯子',brief:'1. 产品名称\n带把透明杯\n2. 核心卖点\n透亮杯身便于观察饮品\n4. 期望场景\n朋友小聚盛放果茶\n5. 具体参数\n容量：320mL',
    material:'高硼硅',assetIds:[product.id,spec.id],assetPurposes:{[product.id]:'product',[spec.id]:'spec'},
    count:2,mainCount:2,detailCount:0,mainRatio:'2:3',resolution:'1K',planningMode,freeTypes:[{typeId:'poster',count:1},{typeId:'scene',count:1}],executionMode,researchEnabled:false,visualReviewEnabled,textMode:'live',mode:'live',globalImageModel:'mock-image'},201);
  const route='/api/projects/'+p.id;
  async function choose(){
    const strategy=await api(route+'/strategy','POST',{updatedAt:p.updatedAt});
    await api(route+'/select-strategy','POST',{updatedAt:strategy.updatedAt,selectedId:'b'});
  }
  async function plan(){
    if(executionMode!=='quick'){
      await choose();
      const {project}=await api(route+'/visual','POST',{});
      await api(route,'PUT',{...project,selectedStyleDirectionId:project.styleDirections[0].directionUid});
    }
    return api(route+'/plan','POST',{});
  }
  return {api,base,settled,product,spec,route,choose,plan,uploads,
    failAgain(){failSecond=true;},badAudit(){auditBad=true;},images:()=>imageCalls,audits:()=>auditCalls,texts:()=>textCalls};
}
describe('常规套图独立流程',{concurrency:4},()=>{
  test('购买动机和视觉方向分别校验，不提前调用出图',async t=>{
    const {api,route,choose,images,texts}=await setup(t);
    assert.match((await api(route+'/plan','POST',{},409)).error,/购买动机/);
    assert.equal(texts(),0);
    await choose();
    assert.match((await api(route+'/plan','POST',{},409)).error,/视觉方向/);
    assert.equal(images(),0);
  });
  test('套图策划逐图分配拍摄说明，不允许参数图充当参考图',async t=>{
    const {api,route,plan,product,spec,images}=await setup(t);
    const p=await plan();
    assert.equal(images(),0);
    assert.equal(p.cards.length,2);
    assert.match(p.globalVisualDirection,/紫罗兰/);
    assert.equal(p.cards[1].outputKind,'main');
    assert.equal(p.setsPhotography.tasks.length,2);
    for(const card of p.cards)assert.deepEqual(card.referenceAssetIds,[product.id]);
      const invalid=structuredClone(p);invalid.cards[0].referenceAssetIds=[spec.id];
      await api(`/api/projects/${p.id}`,'PUT',invalid,400);
  });

  test('文案过期或主标题缺失不提交，可逐图核对锁定',async t=>{
    const {api,route,plan,images}=await setup(t);
    let p=await plan();
    const reviewedCopy={role:'all',updatedAt:'stale',cards:p.cards.map(c=>({id:c.id,copy:{...c.lockedCopy}}))};
    assert.match((await api(route+'/generate','POST',{reviewedCopy},409)).error,/重新核对/);
    reviewedCopy.updatedAt=p.updatedAt;
    reviewedCopy.cards[0].copy.headline='';
    assert.match((await api(route+'/generate','POST',{reviewedCopy},409)).error,/主标题/);
    reviewedCopy.cards[0].copy.headline='500ML 随行杯';
    assert.match((await api(route+'/generate','POST',{reviewedCopy},400)).error,/未确认规格/);
    for(const c of p.cards)p=await api(route+'/lock-copy','POST',{updatedAt:p.updatedAt,cardId:c.id});
    assert.ok(p.cards.every(c=>c.copyLocked));
    assert.equal(images(),0);
  });
  test('确认生成按卡片参数建立快照，单张与批量重试只处理失败任务',async t=>{
      const {api,plan,uploads,product,spec,images,failAgain,settled}=await setup(t,{failScene:true});
      let p=await plan();
      p.cards[0].imgNum=2;
      p.cards[0].model='task-model';
      p.cards[0].quality='high';
      assert.match(p.cards[0].prompt,/主标题排版：中粗黑体/);
      p.cards[0].prompt=p.cards[0].prompt.replace('中粗黑体','中粗宋体')+' 人工编辑';
      p=await api(`/api/projects/${p.id}`,'PUT',p);
      const submitted=await api(`/api/projects/${p.id}/generate`,'POST',{},202);
      assert.equal(submitted.jobs.length,3);
      assert.equal(submitted.jobs[0].model,'task-model');
      assert.equal(submitted.jobs[2].size,'1024x1536');
      assert.ok(submitted.jobs.every(j=>j.globalVisualDirection===p.globalVisualDirection));
      assert.ok(submitted.jobs.every(j=>!j.assetIds.includes(spec.id)));
      await api(`/api/projects/${p.id}/generate`,'POST',{},409);
      p=(await api('/api/state')).projects.find(x=>x.id===p.id);
      assert.ok(p.cards.every(c=>c.copyLocked));
      p.globalVisualDirection='草稿后改动';
      p=await api(`/api/projects/${p.id}`,'PUT',p);
      let {s,b}=await settled(submitted.batchId);
      assert.equal(b.status,'partial');
      assert.equal(b.counts.succeeded,2);
      assert.equal(b.counts.failed,1);
      assert.ok(b.globalVisualDirection.includes('紫罗兰'));
      assert.ok(!JSON.stringify(b).includes('mock-secret'));
      assert.equal(uploads.length,3);
      assert.equal(uploads.filter(raw=>raw.includes('主标题排版：中粗宋体，字高约占画布宽度7%')).length,2);
      for(const raw of uploads){
        const names=[...raw.matchAll(/filename="([^"]+)"/g)].map(m=>m[1]);
        assert.deepEqual(names,[product.filename]);
        assert.ok(!names.includes(spec.filename));
      }
      assert.ok(uploads.every(raw=>!raw.includes('统一侧逆光')));
      assert.ok(uploads.every(raw=>raw.includes('对应商品参考')));
      assert.ok(uploads[0].includes('task-model'));
      assert.ok(uploads[0].includes('人工编辑'));
      const existingSuccess=s.jobs.filter(j=>j.batchId===b.id&&j.status==='succeeded').map(j=>[j.id,j.resultId]);
      const failedJob=s.jobs.find(j=>j.batchId===b.id&&j.status==='failed'),batchCount=s.batches.length,jobCount=s.jobs.length;
      failAgain();
      const singleRetry=await api(`/api/jobs/${failedJob.id}/retry`,'POST',{},202);
      assert.equal(singleRetry.job.id,failedJob.id);
      assert.equal(singleRetry.job.batchId,b.id);
      assert.equal(singleRetry.job.attempts,2);
      ({s,b}=await settled(b.id));
      assert.equal(b.status,'partial');
      assert.equal(s.batches.length,batchCount);
      assert.equal(s.jobs.length,jobCount);
      const sameJob=s.jobs.find(j=>j.id===failedJob.id);
      for(const key of ['cardIndex','outputIndex','prompt','model','assetIds','globalVisualDirection'])assert.deepEqual(sameJob[key],failedJob[key]);
      for(const [id,result]of existingSuccess)assert.equal(s.jobs.find(j=>j.id===id).resultId,result);
      await api(`/api/jobs/${existingSuccess[0][0]}/retry`,'POST',{},409);
      const retried=await api(`/api/batches/${b.id}/retry`,'POST',{},202);
      assert.equal(retried.retried,1);
      ({s,b}=await settled(b.id));
      assert.equal(b.status,'succeeded');
      assert.equal(images(),5);
      for(const [id,result]of existingSuccess)assert.equal(s.jobs.find(j=>j.id===id).resultId,result);
      assert.equal(s.jobs.find(j=>j.id===failedJob.id).attempts,3);
      assert.equal(s.jobs.length,jobCount);
      assert.equal(s.batches.length,batchCount);
  });

  async function generated(t,options){
    const env=await setup(t,options);
    const {api,route,plan,settled}=env;
    let p=await plan();
    p.cards[0].imgNum=2;
    p=await api(route,'PUT',p);
    const reviewedCopy={updatedAt:p.updatedAt,role:'all',cards:p.cards.map(c=>({id:c.id,copy:c.lockedCopy}))};
    const submitted=await api(route+'/generate','POST',{reviewedCopy},202);
    const {s,b}=await settled(submitted.batchId);
    assert.equal(env.images(),3);
    assert.equal(b.status,'succeeded',JSON.stringify(s.jobs.map(j=>j.error)));
    assert.equal(b.counts.succeeded,3);
    return {...env,p,b,jobs:s.jobs.filter(j=>j.batchId===b.id)};
  }
  test('批次还原保留原始资料与卡片，导出只包含成功图片',async t=>{
    const {api,base,b,p,spec,jobs}=await generated(t);
    const restored=await api(`/api/batches/${b.id}/restore`,'POST',{},201);
      assert.notEqual(restored.id,p.id);
    assert.equal(restored.cards[0].imgNum,2);
    assert.equal(restored.material,'高硼硅');
      assert.ok(restored.globalVisualDirection.includes('紫罗兰'));
    assert.equal(restored.assetPurposes[spec.id],'spec');
    const download=await fetch(base+'/api/batches/'+b.id+'/export');
    assert.equal(download.status,200);
    assert.equal(download.headers.get('content-type'),'application/zip');
    const bytes=Buffer.from(await download.arrayBuffer());
    // Read local headers from the uncompressed batch archive.
    let offset=0;
    const names=[];
    while(bytes.readUInt32LE(offset)===0x04034b50){
      assert.equal(bytes.readUInt16LE(offset+8),0);
      const size=bytes.readUInt32LE(offset+18);
      const nameEnd=offset+30+bytes.readUInt16LE(offset+26);
      names.push(bytes.toString('utf8',offset+30,nameEnd));
      const start=nameEnd+bytes.readUInt16LE(offset+28);
      assert.ok(size>0);
      assert.equal(bytes.readUInt32BE(start),0x89504e47);
      offset=start+size;
    }
    assert.equal(bytes.readUInt32LE(offset),0x02014b50);
    assert.deepEqual(names.sort(),jobs.map(j=>j.id+'.png').sort());
  });
  test('手动审核失败时保留成功结果，不重新出图',async t=>{
    const {api,jobs,images,badAudit,product}=await generated(t);
    const auditJobId=jobs[0].id,beforeImages=images();
    const report=await api('/api/jobs/'+auditJobId+'/visual-review','POST',{});
    assert.equal(report.status,'succeeded');
      assert.deepEqual(report.referenceAssetIds,[product.id]);
    assert.equal(images(),beforeImages);
    badAudit();
      await api('/api/jobs/'+auditJobId+'/visual-review','POST',{},500);
    const kept=(await api('/api/state')).jobs.find(j=>j.id===auditJobId);
    assert.equal(kept.visualReview.status,'failed');
    assert.equal(kept.status,'succeeded');
    assert.equal(kept.resultId,jobs[0].resultId);
    assert.equal(images(),beforeImages);
  });
  test('常规套图不因历史自动审核开关而自行调用审核',async t=>{
    const {jobs,audits}=await generated(t,{visualReviewEnabled:true});
    assert.equal(jobs.length,3);
    assert.ok(jobs.every(j=>j.status==='succeeded'&&!j.visualReview));
    assert.equal(audits(),0);
  });
  for(const executionMode of ['auto','quick'])test(executionMode+' 常规套图只保存方案，等待确认',async t=>{
    const {api,plan,images,texts}=await setup(t,{executionMode,planningMode:executionMode==='auto'?'smart':'free'});
    const p=await plan();
    assert.equal(p.cards.length,executionMode==='quick'?2:5);
    assert.equal(p.planSource,executionMode==='quick'?'quick':'ai');
    assert.equal(p.autoSubmission,undefined);
    assert.equal(images(),0);
    const state=await api('/api/state');
    assert.equal(state.jobs.length,0);
    assert.equal(state.batches.length,0);
    if(executionMode==='quick'){
      assert.equal(texts(),0);
      await api('/api/projects','POST',{...p,executionMode:'quick',planningMode:'smart'},400);
    }
  });
});

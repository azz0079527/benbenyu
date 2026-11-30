import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test('本地商品企划完整流程、重启持久化及模型费用锁',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'shiguang-test-'));
  let child,base;
  const storageKey=randomBytes(32).toString('base64');
  async function start(){
    child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,STUDIO_STORAGE_KEY:storageKey,ALLOW_MODEL_REQUESTS:'0',AI_BASE_URL:'',AI_API_KEY:'',AI_TEXT_MODEL:'',AI_IMAGE_MODEL:'',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
    await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(new Error('服务启动超时')),10000);child.stdout.on('data',chunk=>{log+=chunk;const m=log.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){base=m[0];clearTimeout(timer);resolve();}});child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);if(code)reject(new Error('服务退出 '+code));});});
  }
  async function stop(){if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}}
  async function req(p,method='GET',data,expected=200){const r=await fetch(base+p,{method,headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});const j=await r.json();assert.equal(r.status,expected,JSON.stringify(j));return j;}
  try{
    await start();
    const initial=await req('/api/state');assert.equal(initial.settings.allowed,false);assert.equal(initial.assets.length,1);
    const abandoned=await req('/api/projects','POST',{kind:'sets',assetIds:['sample-product'],product:'仅上传未生图'},201);
    assert.equal(abandoned.style,'');assert.equal(abandoned.selectedStyleDirectionId,null);
    const custom=await req('/api/projects','POST',{kind:'sets',style:'自定义暖光',selectedStyleDirectionId:'custom'},201);
    assert.equal(custom.style,'自定义暖光');assert.equal(custom.selectedStyleDirectionId,'custom');
    await req('/api/project-spaces','POST',{name:' ',projectId:abandoned.id},400);
    const space=await req('/api/project-spaces','POST',{name:'自定义产品项目',projectId:abandoned.id,updatedAt:abandoned.updatedAt},201);
    assert.equal(space.project.projectSpaceId,space.space.id);
    const spaceState=await req('/api/state');assert.equal(spaceState.projectSpaces.find(s=>s.id===space.space.id).name,'自定义产品项目');
    await req('/api/project-spaces/'+space.space.id,'PATCH',{name:'更名项目'});
    assert.equal((await req('/api/state')).projectSpaces.find(s=>s.id===space.space.id).name,'更名项目');
    await req('/api/project-spaces/'+space.space.id,'DELETE');
    assert.ok(!(await req('/api/state')).projectSpaces.some(s=>s.id===space.space.id));
    assert.equal((await req('/api/projects/'+abandoned.id)).projectSpaceId,null);
    assert.deepEqual(await req(`/api/projects/${abandoned.id}/leave`,'POST',{}),{generated:false});
    assert.equal((await req(`/api/projects/${abandoned.id}`)).workspaceClosed,true);
    const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
    const a=await req('/api/assets','POST',{name:'真实上传测试.png',data:'data:image/png;base64,'+png},201);
    const duplicates=await Promise.all([req('/api/assets','POST',{name:'重命名副本.png',data:'data:image/png;base64,'+png},201),req('/api/assets','POST',{name:'并发副本.png',data:'data:image/png;base64,'+png},201)]);assert.ok(duplicates.every(x=>x.id===a.id));assert.equal((await req('/api/state')).assets.filter(x=>x.source==='upload').length,1);assert.equal(a.contentHash.length,64);
    const downloaded=Buffer.from(await (await fetch(base+a.url)).arrayBuffer());assert.deepEqual(downloaded,Buffer.from(png,'base64'));assert.equal(a.diskPath,undefined);
    await req('/api/assets','POST',{name:'伪装.png',data:'data:image/png;base64,'+Buffer.from('this is not an image').toString('base64')},400);
    let p=await req('/api/projects','POST',{name:'测试企划',kind:'sets',assetIds:[a.id],product:'测试商品',brief:'已确认颜色，其他参数待确认',count:2,style:'自然留白',mode:'demo'},201);
    p=await req(`/api/projects/${p.id}/plan`,'POST',{});assert.equal(p.cards.length,2);assert.equal(p.planSource,'demo');
    const stale=structuredClone(p);p.cards[0].title='人工确认的主图';p.cards[0].prompt='保持商品原貌，人工编辑的提示词';p.cards[1].selected=false;
    p=await req(`/api/projects/${p.id}`,'PUT',p);await req(`/api/projects/${p.id}`,'PUT',stale,409);
    const generated=await req(`/api/projects/${p.id}/generate`,'POST',{},202);assert.equal(generated.jobs.length,1);
    await req(`/api/projects/${p.id}/generate`,'POST',{},409);
    let s,j;
    for(let i=0;i<30;i++){s=await req('/api/state');j=s.jobs.find(j=>j.id===generated.jobs[0].id);if(j.status==='succeeded'||j.status==='failed')break;await new Promise(r=>setTimeout(r,100));}
    assert.equal(j.status,'succeeded');assert.match(j.prompt,/人工编辑的提示词/);
    assert.deepEqual(await req(`/api/projects/${p.id}/leave`,'POST',{}),{generated:true});
    assert.notEqual((await req(`/api/projects/${p.id}`)).workspaceClosed,true);
    const output=s.assets.find(a=>a.id===j.resultId);assert.equal(output.source,'demo');assert.match(await(await fetch(base+output.url)).text(),/非 AI 生成/);
    const archive=Buffer.from(await(await fetch(`${base}/api/projects/${p.id}/export`)).arrayBuffer());assert.equal(archive.readUInt32LE(0),0x04034b50);assert.equal(archive.readUInt32LE(archive.length-22),0x06054b50);assert.equal(archive.readUInt16LE(archive.length-12),4);assert.ok(archive.includes(Buffer.from('project.json')));
    const hostile=await fetch(base+'/api/state',{headers:{Origin:'https://evil.example'}});assert.equal(hostile.status,403);
    await req('/api/settings','POST',{baseUrl:'http://127.0.0.1:1/v1',apiKey:'test-secret-never-expose',textModel:'fake-text',imageModel:'fake-image'});
    const publicState=await req('/api/state');assert.equal(publicState.settings.hasKey,true);assert.equal(JSON.stringify(publicState).includes('test-secret-never-expose'),false);
    const live=await req('/api/projects','POST',{...p,id:undefined,mode:'live',textMode:'live'},201);await req(`/api/projects/${live.id}/generate`,'POST',{},500);await req(`/api/projects/${live.id}/plan`,'POST',{},500);
    await stop();await start();
    s=await req('/api/state');assert.equal(s.projects.find(x=>x.id===p.id).cards[0].title,'人工确认的主图');assert.equal(s.jobs.find(x=>x.id===j.id).status,'succeeded');assert.equal(s.assets.find(x=>x.id===a.id).name,'真实上传测试.png');
    assert.ok((await readFile(path.join(dir,'studio.sqlite'))).length>0);
    const video=await req('/api/projects','POST',{kind:'video',product:'测试商品',assetIds:['sample-product'],count:3},201);const storyboard=await req(`/api/projects/${video.id}/plan`,'POST',{});assert.equal(storyboard.cards.length,3);assert.match(storyboard.cards[0].title,/分镜/);await req(`/api/projects/${video.id}/generate`,'POST',{},400);
    t.diagnostic('验证上传字节、方案编辑与冲突保护、任务去重与结果、ZIP 导出、跨站防护、凭证不回显、费用锁、重启恢复和视频能力边界。');
  }finally{await stop();assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shiguang-test-'));await rm(dir,{recursive:true,force:true});}
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {polishReplicaPrompt,draftReplicaPrompt} from '../lib/provider.mjs';

test('replica prompt tools use text service, send selected frames in order and preserve errors',async()=>{
 const calls=[];let content='保留商品外观，采用柔和侧光。';
 const mock=http.createServer(async(req,res)=>{let raw='';for await(const part of req)raw+=part;calls.push({url:req.url,body:JSON.parse(raw)});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content}}]}));});
 await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));
 const dir=await mkdtemp(path.join(tmpdir(),'replica-prompts-'));
 try{
  const config={textAllowed:true,baseUrl:`http://127.0.0.1:${mock.address().port}/v1`,apiKey:'test-only',textModel:'mock-text'};
  await assert.rejects(polishReplicaPrompt({...config,textAllowed:false},'暖光'),/未启用/);assert.equal(calls.length,0);
  await assert.rejects(polishReplicaPrompt(config,''),/补充说明/);
  assert.equal(await polishReplicaPrompt(config,'暖光'),content);assert.equal(calls[0].url,'/v1/chat/completions');assert.equal(calls[0].body.model,'mock-text');assert.equal(calls[0].body.messages[1].content,'暖光');
  await draftReplicaPrompt(config,'generate','干净的电商主图',[]);assert.equal(calls[1].body.messages[1].content.length,1);
  const assets=[];for(let i=0;i<3;i++){const diskPath=path.join(dir,i+'.png');await writeFile(diskPath,Buffer.from('frame-'+i));assets.push({mime:'image/png',diskPath});}
  await draftReplicaPrompt(config,'video','分析侧光',assets);const payload=calls[2].body;assert.match(payload.messages[0].content,/关键帧/);assert.deepEqual(payload.messages[1].content.slice(1).map(v=>v.image_url.url),assets.map((_,i)=>'data:image/png;base64,'+Buffer.from('frame-'+i).toString('base64')));
  content=' ';await assert.rejects(draftReplicaPrompt(config,'image','',assets),/未返回/);
  content='长'.repeat(2001);await assert.rejects(polishReplicaPrompt(config,'暖光'),/未返回/);
 }finally{await new Promise(resolve=>mock.close(resolve));await rm(dir,{recursive:true,force:true});}
});

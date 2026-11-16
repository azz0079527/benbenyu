import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {openStore} from '../lib/store.mjs';

test('桌面资料导入保留原库、重定位图片并加密接口密钥',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'shiguang-desktop-')),source=path.join(root,'source'),dest=path.join(root,'desktop-data');let child;
 try{
  await mkdir(path.join(source,'files'),{recursive:true});await writeFile(path.join(source,'files','a.png'),'fixture');
  const original=openStore(source);original.put('assets',{id:'a',filename:'a.png',diskPath:path.join(source,'files','a.png'),source:'upload'});original.put('settings',{id:'provider',apiKey:'private-test-token',imageModel:'fixture'});original.put('jobs',{id:'job',status:'running'});original.close();
  child=spawn(process.execPath,['desktop/worker.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,STUDIO_IMPORT_DIR:source,STUDIO_DATA_DIR:dest,STUDIO_STORAGE_KEY:randomBytes(32).toString('base64'),PORT:'0',ALLOW_MODEL_REQUESTS:'0'},stdio:['ignore','pipe','pipe']});
  let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error(output||'启动超时')),10000);child.stdout.on('data',()=>{const match=output.match(/127\.0\.0\.1:(\d+)/);if(match){clearTimeout(timer);resolve(match[1]);}});child.once('exit',()=>{clearTimeout(timer);reject(new Error(output));});});
  const state=await fetch(`http://127.0.0.1:${port}/api/state`).then(r=>r.json());assert.equal(state.settings.hasKey,true);assert.equal(state.settings.allowed,false);assert.equal(state.jobs.find(j=>j.id==='job').status,'failed');assert.ok(!JSON.stringify(state).includes('private-test-token'));
  const db=new DatabaseSync(path.join(dest,'studio.sqlite'),{readOnly:true});const settings=JSON.parse(db.prepare("SELECT body FROM records WHERE kind='settings'").get().body);assert.equal(settings.encrypted,true);assert.ok(!JSON.stringify(settings).includes('private-test-token'));const asset=JSON.parse(db.prepare("SELECT body FROM records WHERE kind='assets' AND id='a'").get().body);assert.equal(asset.diskPath,path.join(dest,'files','a.png'));assert.equal(await readFile(asset.diskPath,'utf8'),'fixture');db.close();
  const untouched=openStore(source);assert.equal(untouched.get('jobs','job').status,'running');assert.equal(untouched.get('settings','provider').apiKey,'private-test-token');untouched.close();
 }finally{if(child&&child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}await rm(root,{recursive:true,force:true});}
});

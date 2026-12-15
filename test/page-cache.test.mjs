import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createPageVersion} from '../lib/page-version.mjs';

test('资源版本跨重启稳定，脚本变更时同步更新引用，旧地址不缓存新内容',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'studio-assets-'));
 const write=(name,content)=>writeFile(join(dir,name),content);
 let page;
 t.after(async()=>{page?.close();await rm(dir,{recursive:true,force:true});});
 await write('index.html','<link href="/dep.js"><script src="/boot.js"></script>');
 await write('boot.js',"import './dep.js'; import('/dep.js?v=abc'); fetch('/api/state');");
 await write('dep.js','export default 1');
 const revision=()=>page.asset('index.html').content.toString().match(/dep\.js\?rev=(\w+)/)[1];
 page=await createPageVersion(dir);
 const first=revision(),instance=page.current();
 page.close();
 page=await createPageVersion(dir);
 assert.notEqual(page.current(),instance);
 assert.equal(revision(),first);
 assert.equal(page.asset('index.html',first).cacheControl,'no-store');
 assert.equal(page.asset('boot.js',null).cacheControl,'no-store');
 assert.equal(page.asset('missing.js',first),null);
 assert.equal(page.asset('boot.js',first).content.toString(),"import './dep.js?rev="+first+"'; import('/dep.js?v=abc&rev="+first+"'); fetch('/api/state');");
 await write('dep.js','export default 2');
 for(let i=0;i<80&&revision()===first;i++)await delay(50);
 const next=revision();
 assert.notEqual(next,first);
 assert.equal(page.asset('dep.js',first).cacheControl,'no-store');
 assert.equal(page.asset('dep.js',next).content.toString(),'export default 2');
 assert.match(page.asset('dep.js',next).cacheControl,/private, max-age=86400, immutable/);
});

test('工作台和管理端入口、预加载、动态模块统一版本，保留原有管理模块参数',async t=>{
 const page=await createPageVersion(fileURLToPath(new URL('../public/',import.meta.url)));
 t.after(()=>page.close());
 const html=page.asset('index.html').content.toString();
 const rev=html.match(/boot\.js\?rev=(\w+)/)[1];
 const linked=name=>page.asset(name,rev).content.toString();
 for(const name of ['admin.html','index.html','boot.js','app.js','sets-lab.js','admin.js','auth.js']){
  assert.doesNotMatch(linked(name),/["']\.?\/[\w-]+\.(?:css|js)["']/);
 }
 assert.ok(linked('boot.js').includes('/app.js?rev='+rev));
 assert.ok(html.includes('/app.js?rev='+rev));
 assert.ok(html.includes('href="/brand-icon.svg"'));
 assert.ok(linked('app.js').includes('/brand-icon.svg'));
 assert.ok(linked('auth.js').includes('&rev='+rev));
 assert.ok(linked('admin.js').includes('&rev='+rev));
});

test('HTTP 只有匹配版本的静态文件允许缓存，HTML、会话与未登录状态不缓存',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'studio-static-http-'));
 const child=spawn(process.execPath,['server.mjs'],{
  cwd:new URL('../',import.meta.url),windowsHide:true,stdio:['ignore','pipe','pipe'],
  env:{...process.env,PORT:'0',STUDIO_LISTEN_HOST:'127.0.0.1',STUDIO_DATA_DIR:dir,
   ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0',STUDIO_PUBLIC_URL:'',STUDIO_ADMIN_URL:'',NODE_ENV:'test'}
 });
 const closed=once(child,'close');
 t.after(async()=>{child.kill();await closed;await rm(dir,{recursive:true,force:true});});
 let output='';
 child.stdout.on('data',chunk=>output+=chunk);
 const address=()=>output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
 for(let n=0;n<200&&!address()&&child.exitCode===null;n++)await delay(50);
 assert.ok(address());
 async function check(path,code=200,cache='no-store'){
  const res=await fetch(address()+path);
  assert.equal(res.status,code,path);
  assert.equal(res.headers.get('cache-control'),cache,path);
  return res.text();
 }
 const home=await check('/');
 const rev=home.match(/boot\.js\?rev=(\w+)/)[1];
 for(const file of ['boot.js','style.css']){
  await check('/'+file);
  await check('/'+file+'?rev=old');
  await check('/'+file+'?rev='+rev,200,'private, max-age=86400, immutable');
 }
 await check('/brand-icon.svg');
 await check('/brand-icon.svg?rev='+rev);
 await check('/?rev='+rev);
 const url=address()+'/app.js?rev='+rev;
 const packed=await fetch(url,{headers:{'Accept-Encoding':'gzip'}});
 const plain=await fetch(url,{headers:{'Accept-Encoding':'gzip;q=0'}});
 assert.equal(packed.headers.get('vary'),'Accept-Encoding');
 assert.equal(packed.headers.get('content-encoding'),'gzip');
 assert.equal(plain.headers.get('content-encoding'),null);
 assert.equal(await packed.text(),await plain.text());
 await check('/api/auth/session?rev='+rev);
 await check('/api/state?rev='+rev,401);
 await check('/missing.js?rev='+rev,404);
});

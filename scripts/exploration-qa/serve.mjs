import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const dir=await mkdtemp(path.join(tmpdir(),'exploration-browser-'));
const root=new URL('../../',import.meta.url);
const mock=http.createServer(async(req,res)=>{let raw='';for await(const b of req)raw+=b;const prompt=JSON.parse(raw).messages[1].content[0].text;const out=prompt.includes('你是电商创意审核')?{changes:[],note:'本次以清晨餐桌为切入点，调整主图场景与商品关系。'}:{globalVisualDirection:'传播主题：清晨的一杯。创意概念：以日常早餐与饮品建立生活联想。视觉识别：自然柔光、清浅配色、简洁字体。每屏分工：主图展示清晨饮用关系。',items:[{name:'清晨餐桌主图',role:'杯子与早餐建立生活联想',prompt:'清晨餐桌，一只原图杯子完整展示，搭配早餐盘；不标注未知容量。',referenceImageNumbers:[1]}]};res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));});
await new Promise(r=>mock.listen(0,'127.0.0.1',r));
const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_TEXT_REQUESTS:'1',ALLOW_MODEL_REQUESTS:'0',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'mock',AI_TEXT_MODEL:'mock'},stdio:['ignore','pipe','pipe'],windowsHide:true});
child.stderr.on('data',()=>{});
const base=await new Promise((resolve,reject)=>{let log='';child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m)resolve(m[0]);});child.on('error',reject);});
async function api(route,body){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json();}
let p=await api('/api/projects',{kind:'sets',product:'浏览器测试杯',assetIds:['sample-product'],planningMode:'free',freeTypes:[{id:'poster',typeId:'poster',name:'主图',goal:'展示商品',outputKind:'main',count:1}],mainCount:1,detailCount:0,executionMode:'confirm',textMode:'demo',mode:'demo'});
p=await api(`/api/projects/${p.id}/plan`,{});
await writeFile(new URL('output/exploration-qa.json',root),JSON.stringify({base,id:p.id}));console.log('QA_READY '+base);
process.on('SIGINT',async()=>{child.kill();mock.closeAllConnections();mock.close();await rm(dir,{recursive:true,force:true});process.exit(0);});

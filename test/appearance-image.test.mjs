import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import sharp from 'sharp';
import {prepareAppearanceImage} from '../lib/appearance-image.mjs';
import {textPlan,textPlanTimeoutMs} from '../lib/provider.mjs';
import {analyzeSetsBrief,formatProductBrief} from '../lib/product-brief.mjs';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const appearance={product:'透明直筒杯',sellingPoints:'透明杯身，直筒结构',audience:'家居用户',scenarios:'日常饮水',specs:'容量：999ml'};

test('large appearance uses bounded WebP, preserves alpha and color, small input is byte-identical',async()=>{
 const big=await sharp({create:{width:6144,height:3072,channels:4,background:{r:64,g:120,b:192,alpha:0.5}}}).png().toBuffer();
 const small=await sharp({create:{width:2048,height:1000,channels:3,background:'#4080c0'}}).jpeg().toBuffer();
 for(const [label,bytes] of [['large-first',big],['large-repeat',big],['small',small]]){
  const out=await prepareAppearanceImage(bytes,label==='small'?'image/jpeg':'image/png');
  assert.equal(out.metrics.errorCode,undefined);
  if(label==='small'){assert.equal(hash(out.bytes),hash(bytes));assert.equal(out.mime,'image/jpeg');}
  else{
   const meta=await sharp(out.bytes).metadata();
   assert.equal(out.mime,'image/webp');assert.equal(meta.width,2048);assert.equal(meta.height,1024);assert.equal(meta.hasAlpha,true);
   const {data}=await sharp(out.bytes).raw().toBuffer({resolveWithObject:true});
   for(const [index,value] of [64,120,192,128].entries())assert.ok(Math.abs(data[index]-value)<=3);
   assert.ok(out.bytes.length<big.length);
  }
  console.info('Local image fixture:',JSON.stringify({stage:label,...out.metrics}));
 }
 const corrupt=Buffer.from('not an image');
 const fallback=await prepareAppearanceImage(corrupt,'image/jpeg');
 assert.equal(hash(fallback.bytes),hash(corrupt));assert.equal(fallback.mime,'image/jpeg');assert.equal(fallback.metrics.errorCode,'IMAGE_PREPARE_FAILED');
 const rotated=await sharp({create:{width:3000,height:1500,channels:3,background:'red'}}).jpeg().withMetadata({orientation:6}).toBuffer();
 const oriented=await prepareAppearanceImage(rotated,'image/jpeg');
 assert.equal(oriented.metrics.outputWidth,1024);assert.equal(oriented.metrics.outputHeight,2048);
});

test('normal helper entry sends two parallel POSTs, keeps spec bytes, charges once per execution, rollback sends original',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'sets-appearance-test-'));
 const raw=openStore(dir),context=new AsyncLocalStorage();
 raw.put('wallets',{id:'u',balance:100,reserved:0,totalSpent:0,totalGranted:100});
 raw.put('billingSettings',{id:'prices',values:{text_help:3}});
 const management=createManagement(raw,context);
 const photo=await sharp({create:{width:4096,height:3072,channels:3,background:'#4080c0'}}).jpeg().toBuffer();
 const spec=await sharp({create:{width:3200,height:1000,channels:3,background:'white'}}).png().toBuffer();
 await writeFile(path.join(dir,'photo.jpg'),photo);await writeFile(path.join(dir,'spec.png'),spec);
 const refs=[{id:'photo',mime:'image/jpeg',diskPath:path.join(dir,'photo.jpg')},{id:'spec',mime:'image/png',diskPath:path.join(dir,'spec.png')}];
 const project={kind:'sets',assetIds:['photo','spec'],assetPurposes:{spec:'spec'},brief:'5. 具体参数\n容量：300mL',market:'中国大陆',platform:'淘宝',language:'简体中文'};
 let firstArrival,secondArrival;
 let calls=[],active=0,maxActive=0,mode='normal';
 const server=http.createServer(async(req,res)=>{
  active++;maxActive=Math.max(maxActive,active);
  if(active===2)secondArrival?.();
  if(firstArrival)await firstArrival;
  let body='';for await(const chunk of req)body+=chunk;
  const json=JSON.parse(body),content=json.messages[1].content,images=content.filter(c=>c.type==='image_url');
  const isSpec=content[0].text.includes('这些图片都由用户标为参数图');
  assert.equal(req.url,'/chat/completions');assert.equal(req.method,'POST');assert.equal(images.length,1);
  assert.equal(json.stream,undefined);
  assert.equal(Object.hasOwn(json,'thinking'),false);
  assert.equal(Object.hasOwn(json,'max_completion_tokens'),false);
  const url=images[0].image_url.url,bytes=Buffer.from(url.split(',')[1],'base64');
  const meta=await sharp(bytes).metadata().catch(()=>null);
  calls.push({isSpec,model:json.model,reasoningEffort:json.reasoning_effort,hasReasoningEffort:Object.hasOwn(json,'reasoning_effort'),hash:hash(bytes),mime:url.split(';')[0],width:meta?.width,height:meta?.height,promptHash:hash(content[0].text)});
  await new Promise(resolve=>setTimeout(resolve,5));
  res.writeHead(mode==='http-error'?503:200,{'Content-Type':'application/json'});res.flushHeaders();
  await new Promise(resolve=>setTimeout(resolve,8));
  res.end(mode==='http-error'?'{}':JSON.stringify({choices:[{message:{content:mode==='invalid-json'?'incomplete':JSON.stringify(isSpec?{specs:'容量：285±5mL\n高度：20±1cm',reviewNotes:''}:appearance)}}]}));active--;
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const cfg={textAllowed:true,baseUrl:`http://127.0.0.1:${server.address().port}`,apiKey:'local-test',textModel:'doubao-seed-2-1-pro-260915'};
 const helper=management.billText((settings,p,assets,options)=>analyzeSetsBrief(settings,p,assets,textPlan,options));
 const originalPhotos=[];
 try{
  assert.equal(textPlanTimeoutMs,600000);
  const switchName='STUDIO_SETS_BRIEF_MEDIUM_REASONING';
  const originalSwitch=process.env[switchName];
  const specSwitchName='STUDIO_SETS_BRIEF_SPEC_MEDIUM_REASONING';
  const originalSpecSwitch=process.env[specSwitchName];
  const specEffortName='STUDIO_SETS_BRIEF_SPEC_REASONING_EFFORT';
  const originalSpecEffort=process.env[specEffortName];
  try{
  for(const [label,edge,enabled] of [['control-original',0],['first',2048,true],['repeat',2048,true],['rollback-original',0,false]]){
   if(enabled===undefined)delete process.env[switchName];
   else process.env[switchName]=enabled?'1':'0';
   const specEnabled=label==='repeat';
   process.env[specSwitchName]=specEnabled?'1':'0';
   if(label==='first')process.env[specEffortName]='minimal';
   else delete process.env[specEffortName];
   const expectedSpecEffort=label==='first'?'minimal':specEnabled?'medium':undefined;
   calls=[];maxActive=0;firstArrival=new Promise(resolve=>{secondArrival=resolve;setTimeout(resolve,1000).unref();});const marks={},started=performance.now();
   const ctx={req:{actor:{id:'u'},path:'/api/projects/p/analyze',url:'/api/projects/p/analyze',requestId:label}};
   const runConfig=label==='first'?{...cfg,textModel:'doubao-seed-2-1-lite-260915'}:cfg;
   const result=await context.run(ctx,()=>helper(runConfig,project,refs,{appearanceMaxEdge:edge,onTiming:(stage,event,details)=>{(marks[stage]??={})[event]=performance.now();if(details)Object.assign(marks[stage],details);}}));
   assert.equal(calls.length,2);assert.equal(maxActive,2);calls.sort((a,b)=>Number(a.isSpec)-Number(b.isSpec));assert.equal(calls[0].isSpec,false);assert.equal(calls[1].isSpec,true);
   assert.deepEqual(calls.map(call=>call.model),[runConfig.textModel,runConfig.textModel]);
   assert.equal(calls[1].hash,hash(spec));assert.equal(calls[1].width,3200);
   assert.equal(calls[0].hasReasoningEffort,Boolean(enabled));
   assert.equal(calls[0].reasoningEffort,enabled?'medium':undefined);
   assert.equal(calls[1].hasReasoningEffort,expectedSpecEffort!==undefined);
   assert.equal(calls[1].reasoningEffort,expectedSpecEffort);
   if(edge){assert.equal(calls[0].mime,'data:image/webp');assert.equal(calls[0].width,2048);assert.equal(calls[0].height,1536);}
   else{assert.equal(calls[0].hash,hash(photo));originalPhotos.push(calls[0].hash);}
   assert.ok(marks.appearance.bodyReceivedAt>marks.appearance.headersReceivedAt);
   assert.ok(marks.spec.requestStartedAt<marks.appearance.responseParsedAt && marks.appearance.requestStartedAt<marks.spec.responseParsedAt);
   assert.ok(marks.appearance.requestBytes>0);
   const output=formatProductBrief(result,'','',project,{legacy:true});
   assert.equal(output.specs,'容量：300mL\n高度：20±1CM');assert.equal(output.product,appearance.product);
   assert.equal(ctx.textReservations.length,1);
   const reservations=raw.list('pointReservations').filter(r=>r.reference===label);
   assert.equal(reservations.length,1);assert.equal(reservations[0].feature,'text_help');
   const records=raw.list('modelCosts').filter(r=>r.reference===reservations[0].id);
   assert.deepEqual(records.map(r=>r.recognitionStage).sort(),['appearance','spec']);
   management.settle(ctx.textReservations[0],true);management.settle(ctx.textReservations[0],true);
   assert.equal(raw.get('pointReservations',ctx.textReservations[0]).status,'consumed');
   console.info('Local mock run:',JSON.stringify({stage:label,durationMs:Math.round(performance.now()-started),httpCalls:calls.length,reservations:ctx.textReservations.length}));
  }
  assert.equal(originalPhotos[0],originalPhotos[1]);assert.equal(management.wallet('u').totalSpent,12);
  for(const next of ['invalid-json','http-error']){
   mode=next;calls=[];
   const ctx={req:{actor:{id:'u'},path:'/api/projects/p/analyze',url:'/api/projects/p/analyze',requestId:next}};
   await assert.rejects(context.run(ctx,()=>helper(cfg,project,refs)));
   assert.equal(calls.length,2);assert.equal(ctx.textReservations.length,1);
   assert.equal(raw.get('pointReservations',ctx.textReservations[0]).status,'refunded');
   assert.equal(management.wallet('u').totalSpent,12);
  }
  mode='normal';calls=[];
  const corrupt=Buffer.from('not an image');await writeFile(refs[0].diskPath,corrupt);
  await analyzeSetsBrief(cfg,project,refs,textPlan);
  assert.equal(calls.length,2);assert.equal(calls.find(c=>!c.isSpec).hash,hash(corrupt));assert.equal(calls.find(c=>c.isSpec).hash,hash(spec));
  process.env[switchName]='1';
  calls=[];await textPlan(cfg,'unrelated planner',[refs[1]]);
  assert.equal(calls.length,1);assert.equal(calls[0].hash,hash(spec));
  assert.equal(calls[0].hasReasoningEffort,false);
  }finally{
   if(originalSwitch===undefined)delete process.env[switchName];
   else process.env[switchName]=originalSwitch;
   if(originalSpecSwitch===undefined)delete process.env[specSwitchName];
   else process.env[specSwitchName]=originalSpecSwitch;
   if(originalSpecEffort===undefined)delete process.env[specEffortName];
   else process.env[specEffortName]=originalSpecEffort;
  }
 }finally{await new Promise(resolve=>server.close(resolve));raw.close();assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));await rm(dir,{recursive:true,force:true});}
});



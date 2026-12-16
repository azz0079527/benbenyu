import test from 'node:test';
import assert from 'node:assert/strict';
import {commerceUrl,parseCommerceProducts,boundedCommerceFetch,normalizeCommerceAnalysis,commerceAnalysisPrompt} from '../lib/commerce-references.mjs';
import {searchVisualReferences,researchGuidance,researchKey} from '../lib/web-research.mjs';
import {galleryFields} from '../lib/gallery.mjs';
import {estimatePlan} from '../lib/plan-estimate.mjs';
const page='https://www.1688.com/market/glasses.html',product='https://detail.1688.com/offer/123.html',image='https://cbu01.alicdn.com/img/test.jpg';
const html='<script type="application/ld+json">'+JSON.stringify({'@type':'ItemList',itemListElement:[{item:{'@type':'Product',name:'细长香槟杯',url:product,image}}]})+'</script>';
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(1200)]);
const resolve=async()=>[{address:'23.1.2.3',family:4}];
test('only supported commerce pages and image CDNs are accepted, redirects cannot reach private addresses',async()=>{
 assert.equal(commerceUrl(product),product);for(const u of ['https://baike.baidu.com/item/1','http://item.jd.com/1.html','https://evil.com/1.html','https://item.jd.com.evil.com/1.html','https://user@item.jd.com/1.html','https://item.jd.com:8080/1.html'])assert.equal(commerceUrl(u),'');
 assert.equal(commerceUrl('https://x.alicdn.com/a.jpg',{image:true}),'https://x.alicdn.com/a.jpg');assert.equal(commerceUrl('https://item.jd.com/login'),'');
 await assert.rejects(boundedCommerceFetch(product,{resolve:async()=>[{address:'127.0.0.1'}],fetcher:()=>{throw Error('must not fetch');}}),/不可访问/);
 await assert.rejects(boundedCommerceFetch(product,{resolve,fetcher:async()=>new Response('',{status:302,headers:{location:'https://passport.jd.com/login'}})}),/登录/);
});
test('extracts product identity and images, never accepts articles or arbitrary page decoration',()=>{
 const cases=parseCommerceProducts(html,page);assert.equal(cases.length,1);assert.equal(cases[0].url,product);assert.equal(cases[0].imageScope,'listing-main-image');
 assert.deepEqual(parseCommerceProducts('<img src="'+image+'">',page),[]);
 assert.equal(parseCommerceProducts(html.replace(product,'https://baike.baidu.com/item/1'),page).length,0);
});
test('real collection downloads linked ecommerce images and cannot promote snippets into visual research',async()=>{
 let calls=[];const fetcher=async url=>{calls.push(url);if(url===page)return new Response(html);if(url===image)return new Response(png);throw Error('unexpected request '+url);};
 const p={product:'紫色香槟杯',researchLinks:page};const r=await searchVisualReferences(p,{fetcher,resolve});assert.equal(r.status,'collected');assert.equal(r.sources[0]._imageBytes.length,png.length);assert.deepEqual(calls,[page,image]);assert.match(researchGuidance({...p,webResearch:r}),/没有完成实际商品图片分析/);
 const analyzed=normalizeCommerceAnalysis({items:[{index:1,relevant:true,observation:'白底完整单杯',marketing:'普通陈列，没有场景',takeaway:'只参考轮廓留白'}]},r.sources);
 const saved={...r,status:'succeeded',sources:analyzed.map(s=>({...s,_imageBytes:undefined,imageFile:'a.jpg'}))};assert.match(researchGuidance({...p,webResearch:saved}),/已实际读取并分析/);
 const cached=await searchVisualReferences({...p,webResearch:saved},{fetcher:()=>{throw Error('cache should not fetch');},resolve});assert.equal(cached.cached,true);
 assert.notEqual(researchKey(p),researchKey({...p,researchLinks:product}));assert.match(commerceAnalysisPrompt(p,r.sources),/不能称爆款/);
});
test('invalid image and bad visual analysis remain failures',async()=>{
 const r=await searchVisualReferences({product:'香槟杯',researchLinks:page},{resolve,fetcher:async url=>new Response(url===page?html:'not an image')});assert.equal(r.status,'failed');assert.deepEqual(r.sources,[]);
 assert.throws(()=>normalizeCommerceAnalysis({items:[]},[{url:product}]));assert.throws(()=>normalizeCommerceAnalysis({items:[{index:1,relevant:true,observation:'',marketing:'x',takeaway:'x'}]},[{url:product}]));
});

test('JD listing binds each image to its product, and analysis preserves numbered identity',()=>{
 const jd='<li class="gl-item"><div class="p-img"><a href="//item.jd.com/123.html"><img src="//img14.360buyimg.com/n7/a.jpg"></a></div><div class="p-name"><a><em>香槟杯 &amp; 套装</em></a></div></li>';
 const items=parseCommerceProducts(jd,'https://www.jd.com/chanpin/2012895.html');
 assert.equal(items.length,1);assert.equal(items[0].url,'https://item.jd.com/123.html');assert.equal(items[0].imageScope,'listing-main-image');
 const analysis=index=>({index,relevant:true,observation:'空杯排列',marketing:'普通展示',takeaway:'观察留白'});
 const result=normalizeCommerceAnalysis({items:[analysis(2),analysis(1)]},[{title:'a'},{title:'b'}]);assert.deepEqual(result.map(x=>x.title),['b','a']);
 assert.throws(()=>normalizeCommerceAnalysis({items:[analysis(1),analysis(1)]},items.concat(items)));
});

test('regular sets ignore legacy links, never fetch and never price research',async()=>{
 const config={ratios:['1:1']};
 assert.equal(galleryFields({researchLinks:page},{},config).researchLinks,page);
 for(const researchLinks of ['https://baike.baidu.com/item/1',Array(4).fill(page).join('\n')])assert.throws(()=>galleryFields({researchLinks},{},config));
 const p={kind:'sets',mode:'live',product:'香槟杯',mainCount:1,detailCount:0,researchLinks:page},settings={textReady:true},assets=[{mime:'image/png'}],quote=()=>({cost:5});
 const estimate=x=>estimatePlan(x,settings,assets,quote);
 const legacy={...p,researchEnabled:true,webResearch:{status:'succeeded',scope:'commerce-images',key:researchKey(p),checkedAt:new Date().toISOString(),sources:[{url:product,imageFile:'a.jpg',analysis:{relevant:true,takeaway:'旧案例内容'}}]}};
 const fields=galleryFields({...legacy,researchLinks:'not a URL'},legacy,config);
 assert.equal(fields.researchEnabled,false);assert.equal(fields.researchLinks,'');
 assert.equal(estimate(legacy).researchCalls,0);
 assert.deepEqual(estimate(legacy),estimate({...p,researchEnabled:false}));
 let requests=0;
 for(const project of [p,legacy]){
  assert.deepEqual(await searchVisualReferences(project,{fetcher:async()=>{requests++;}}),{status:'disabled',sources:[]});
  assert.equal(researchGuidance(project),'');
 }
 assert.equal(requests,0);
 const {galleryPrompt}=await import('../lib/gallery.mjs');
 const {planningSources}=await import('../lib/sets-copy.mjs');
 assert.ok(!('visualResearch' in planningSources(legacy)));
 for(const setsCopyWorkflow of [false,true]){
  const prompt=galleryPrompt({...legacy,setsCopyWorkflow,assetIds:['a'],brief:'杯身',planningMode:'smart',count:1});
  assert.doesNotMatch(prompt,/旧案例内容|visualResearch|研究摘要|电商案例参考|历史检索/);
 }
});

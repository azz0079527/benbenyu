import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSearchRss,publicSourceUrl,researchKey,searchVisualReferences,researchGuidance,researchSubject} from '../lib/web-research.mjs';
import {normalizeVisualReview,visualReviewPrompt,productReferenceJob} from '../lib/visual-review.mjs';
import {estimatePlan} from '../lib/plan-estimate.mjs';
const xml='<rss><channel>'+Array.from({length:9},(_,i)=>`<item><title>高脚杯 Glass &amp; design ${i}</title><link>https://example.com/${i}</link><description><![CDATA[<p>Design &amp; photo</p>]]></description></item>`).join('')+'</channel></rss>';
test('research parses actual safe sources and bounds results',()=>{
 const out=parseSearchRss(xml);assert.equal(out.length,6);assert.equal(out[0].title,'高脚杯 Glass & design 0');assert.equal(out[0].snippet,'Design & photo');
 for(const u of ['javascript:alert(1)','http://localhost/a','http://127.0.0.1/a','http://192.168.1.2','https://user:pass@example.com'])assert.equal(publicSourceUrl(u),'');
 assert.equal(parseSearchRss('<rss><item><title>x</title><link>http://localhost</link></item></rss>').length,0);
});
test('search snippets cannot pass as completed ecommerce image research',async()=>{
 const p={product:'高脚杯',platform:'淘宝',market:'中国'};let calls=0;
 const fetcher=async url=>{calls++;assert.match(url,/https:\/\/www.bing.com\/search\?format=rss/);return new Response(xml);};
 const r=await searchVisualReferences(p,{fetcher});assert.equal(r.status,'failed');assert.deepEqual(r.sources,[]);assert.match(researchGuidance({...p,webResearch:r}),/没有完成实际商品图片分析/);assert.equal(calls,3);
 const old={...r,status:'succeeded',scope:'search-snippets',sources:parseSearchRss(xml)};
 await searchVisualReferences({...p,webResearch:old},{fetcher});assert.equal(calls,6);
 const failed=await searchVisualReferences(p,{fetcher:async()=>{throw Error('offline');}});assert.equal(failed.status,'failed');assert.deepEqual(failed.sources,[]);
 assert.notEqual(researchKey(p),researchKey({...p,platform:'亚马逊'}));
});
test('research reduces modifiers and only follows regional Bing redirects',async()=>{
 assert.equal(researchSubject({product:'紫色杯脚细长笛形香槟杯'}),'香槟杯');
 let calls=0;const redirected=await searchVisualReferences({product:'高脚杯'},{fetcher:async()=>++calls===1?new Response('',{status:302,headers:{location:'https://cn.bing.com/search?format=rss&q=x'}}):new Response(xml)});assert.equal(redirected.status,'failed');assert.equal(calls,4);
 calls=0;const bad=await searchVisualReferences({product:'高脚杯'},{fetcher:async()=>{calls++;return new Response('',{status:302,headers:{location:'http://127.0.0.1/private'}});}});assert.equal(bad.status,'failed');assert.equal(calls,1);
});
test('edited image review traces original product references instead of comparing against an earlier generated image',()=>{
 const original={id:'original',projectId:'p',assetIds:['product']},edit={id:'edit',projectId:'p',assetIds:['generated'],textEdit:{sourceJobId:'original'}};
 assert.deepEqual(productReferenceJob(edit,id=>id==='original'?original:null).assetIds,['product']);
 assert.throws(()=>productReferenceJob(edit,()=>null));assert.throws(()=>productReferenceJob(edit,()=>({...original,projectId:'other'})));
});
const report=()=>({verdict:'acceptable',summary:'商品焦点清晰',dimensions:['fidelity','focus','color','composition','typography','theme'].map(key=>({key,status:'pass',evidence:'已观察到图像证据'})),issues:[],suggestedEdit:''});
test('image review rejects incomplete responses and cannot silently pass uncertain fidelity',()=>{
 const r=report();assert.equal(normalizeVisualReview(r).verdict,'acceptable');r.dimensions[0].status='uncertain';assert.equal(normalizeVisualReview(r).verdict,'uncertain');r.issues=[{severity:'major',location:'杯脚',problem:'连接断裂',suggestion:'恢复原图连接'}];assert.equal(normalizeVisualReview(r).verdict,'needs_revision');
 assert.throws(()=>normalizeVisualReview({...report(),dimensions:[]}));const duplicate=report();duplicate.dimensions[1].key='fidelity';assert.throws(()=>normalizeVisualReview(duplicate));
 assert.match(visualReviewPrompt({language:'无文案'},{task:{prompt:'空杯'}}),/第1张是待审生成结果/);
});
test('estimate separates future audits from current planning and honors switch',()=>{
 const p={kind:'sets',mode:'live',mainCount:1,detailCount:3,executionMode:'confirm'},settings={textReady:true};const quote=feature=>({cost:feature==='text_plan'?5:10});
 const e=estimatePlan(p,settings,[{mime:'image/png'}],quote);assert.equal(e.visualReviewCalls,4);assert.equal(e.visualReviewCost,20);assert.equal(e.immediate,e.textCost);assert.equal(e.total,e.textCost+e.imageCost+20);
 assert.equal(estimatePlan({...p,visualReviewEnabled:false},settings,[{mime:'image/png'}],quote).visualReviewCalls,0);
});

test('structural review asks for visible evidence and advisory revision, without new automatic gates',()=>{
 const prompt=visualReviewPrompt({kind:'sets',language:'简体中文'},{task:{prompt:'香烟架在烟槽上'}});
 for(const requirement of ['商品还原（fidelity）','构图与使用关系（composition）','对应项记concern','明确出现烟身弯曲、滤嘴扭曲或粗细不一致时判needs_revision','看不清则对应项标uncertain','不编精确测量','不构成自动验收、确认或重做授权','不自动退款，不改判接口失败'])assert.ok(prompt.includes(requirement));
 // Keep the existing report schema and normalization: no keyword gate or new status.
 const out=report();out.dimensions[0].status='concern';
 const before=structuredClone(out);assert.equal(normalizeVisualReview(out).verdict,'needs_revision');assert.deepEqual(out,before);
 assert.equal(normalizeVisualReview(report()).verdict,'acceptable');
});

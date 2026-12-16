import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {marketCommerceUrl} from '../lib/research-market.mjs';
import {researchKey,researchCacheValid,searchVisualReferences} from '../lib/web-research.mjs';
import {galleryFields} from '../lib/gallery.mjs';
const rows=[],amazon='https://www.amazon.com/dp/B08H8914QR',uk='https://www.amazon.co.uk/dp/B08H8914QR';
const cases=[['中国大陆',amazon,false],['北美',amazon,true],['欧洲',amazon,false],['欧洲',uk,true],['北美',uk,false],['中国大陆','https://item.taobao.com/item.htm?id=123',true],['中国大陆','https://detail.1688.com/offer/123.html',true],['中国大陆','https://www.1688.com/market/glasses.html',true],['中国大陆','https://item.taobao.com/login',false],['中国大陆','https://item.jd.com/123.html',false],['中国大陆','https://detail.tmall.com/item.htm?id=123',false],['中国大陆','https://www.walmart.com/ip/example/123',false]];
for(const [market,url,accepted] of cases)test(market+' '+url,async()=>{
 const p={kind:'setsLab',market,platform:'抖音电商',language:'简体中文',product:'啤酒杯',researchLinks:url};
 assert.equal(!!marketCommerceUrl(url,p),accepted);
 let requests=[];const fetcher=async u=>{requests.push(u);return new Response(u===url?'<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:'啤酒杯 Beer Mug',image:'https://cbu01.alicdn.com/a.jpg'})+'</script>':Buffer.concat([Buffer.from([255,216]),Buffer.alloc(1200)]));};
 const r=await searchVisualReferences(p,{fetcher,resolve:async()=>[{address:'23.1.2.3'}]});assert.equal(r.status,accepted?'collected':'failed');if(!accepted)assert.equal(requests.length,0);
 if(accepted)assert.doesNotThrow(()=>galleryFields(p,{},{ratios:['1:1']}));else assert.throws(()=>galleryFields(p,{},{ratios:['1:1']}));
 assert.equal(galleryFields({...p,kind:'sets'},{},{ratios:['1:1']}).researchLinks,'');
 rows.push({market,url,accepted,status:r.status,error:r.error||'',sources:r.sources.map(({_imageBytes,...s})=>s),requests});
});
test('大陆自动发现剔除跨市场链接，跟随跳转仍不得越市场',async()=>{
 const product='https://detail.1688.com/offer/123.html',calls=[];
 const r=await searchVisualReferences({market:'中国大陆',platform:'抖音电商',language:'简体中文',product:'啤酒杯'},{resolve:async()=>[{address:'23.1.2.3'}],fetcher:async url=>{calls.push(url);if(url.includes('bing.com'))return new Response('<rss><item><title>啤酒杯</title><link>'+amazon+'</link></item><item><title>啤酒杯</title><link>'+product+'</link></item></rss>');if(url===product)return new Response('',{status:302,headers:{location:amazon}});throw Error('不应访问 '+url);}});
 assert.equal(r.status,'failed');assert.ok(!calls.includes(amazon));assert.deepEqual(r.sources,[]);rows.push({case:'跨市场跳转',calls,status:r.status,failures:r.failures});
});
test('旧版与跨市场研究缓存均不可复用',()=>{
 const p={market:'中国大陆',product:'啤酒杯',platform:'抖音电商',researchLinks:''};const old=createHash('sha256').update(JSON.stringify([4,p.product,p.platform,p.market,''])).digest('hex').slice(0,24);assert.notEqual(old,researchKey(p));
 const webResearch={status:'succeeded',scope:'commerce-images',key:researchKey(p),checkedAt:new Date().toISOString(),sources:[{url:amazon,imageFile:'old.jpg',analysis:{relevant:true}}]};assert.equal(researchCacheValid({...p,webResearch}),false);assert.equal(researchCacheValid({...p,webResearch:{...webResearch,key:old}}),false);rows.push({case:'缓存作废',oldKey:old,newKey:researchKey(p),crossMarketReusable:false});
});
if(process.env.RESEARCH_MARKET_REPORT)test.after(()=>writeFile(process.env.RESEARCH_MARKET_REPORT,JSON.stringify(rows,null,2)));

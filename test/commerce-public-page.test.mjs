import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {boundedCommerceFetch,parseCommerceProducts,commercePageFailure} from '../lib/commerce-references.mjs';
const rows=[],page='https://www.amazon.com/dp/B08H8914QR',image='https://m.media-amazon.com/images/I/example.jpg';
const cases=[
 ['JSON-LD',`<script type="application/ld+json">${JSON.stringify({'@type':'Product',name:'公开商品',image})}</script>`,page,true],
 ['og 标签',`<meta property="og:title" content="公开商品"><meta property="og:image" content="${image}">`,page,true],
 ['Amazon 标题与 landingImage',`<span id="productTitle">Beer Mug &amp; Handle</span><img id="landingImage" data-old-hires="${image}" src="https://outside.example/a.jpg">`,page,true],
 ['京东前端壳','<html><title>京东商品详情</title><div id="app"></div><script src="shell.js"></script></html>','https://item.jd.com/123.html',false],
 ['1688 风控',`<title>安全验证</title><div id="baxia-dialog"></div><meta property="og:title" content="伪商品"><meta property="og:image" content="https://cbu01.alicdn.com/a.jpg">`,'https://detail.1688.com/offer/123.html',false],
 ['Amazon 验证码',`<title>Amazon Robot Check</title><input id="captchacharacters"><span id="productTitle">伪商品</span><img id="landingImage" src="${image}">`,page,false],
 ['白名单外页面',`<meta property="og:title" content="商品"><meta property="og:image" content="${image}">`,'https://zhihu.com/dp/123',false],
 ['白名单外主图','<span id="productTitle">商品</span><img id="landingImage" src="https://evil.example/a.jpg">',page,false]
];
for(const [name,html,url,accepted] of cases)test(name,()=>{const sources=parseCommerceProducts(html,url);assert.equal(sources.length>0,accepted);rows.push({name,accepted:sources.length>0,reason:commercePageFailure(html,url)||(sources.length?'标题与白名单主图完整':'无完整商品标题与白名单主图'),sources});});
test('Walmart blocked 跳转拒绝，不取拦截页',async()=>{let requests=0;await assert.rejects(boundedCommerceFetch('https://www.walmart.com/ip/example/123',{resolve:async()=>[{address:'23.1.2.3'}],fetcher:async()=>{requests++;return new Response('',{status:302,headers:{location:'/blocked'}});}}),/登录|不支持/);assert.equal(requests,1);rows.push({name:'Walmart /blocked',accepted:false,status:302,reason:'跳转路径不在现有商品路径规则内，未跟随'});});
test('HTML 适度增至4MiB，图片默认仍为2MiB',async()=>{const body='x'.repeat(2*1024*1024+100);const resolve=async()=>[{address:'23.1.2.3'}],fetcher=async()=>new Response(body);assert.equal((await boundedCommerceFetch(page,{resolve,fetcher})).bytes.length,body.length);await assert.rejects(boundedCommerceFetch(image,{resolve,fetcher,image:true}),/大小限制/);});
test.after(async()=>{if(process.env.PUBLIC_CHECK_DIR){await mkdir(process.env.PUBLIC_CHECK_DIR,{recursive:true});await writeFile(process.env.PUBLIC_CHECK_DIR+'/HTML夹具记录.json',JSON.stringify(rows,null,2));}});

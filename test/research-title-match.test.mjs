import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {researchTitleMatch,searchVisualReferences} from '../lib/web-research.mjs';
import {compileImageExecution} from '../lib/image-execution.mjs';
const product='啤酒杯',rows=[];
const actual='COKTIK 6 Pack Heavy Large Beer Glasses with Handle - 20 Ounce Glass Steins, Classic Beer Mug glasses Set';
for(const [title,expected] of [[actual,true],['Borosilicate Beer Mug 330ml Lead-Free',true],['带把手透明肌理啤酒杯',true],['LED Desk Lamp 330ml',false],['Wine Glasses Set',false],['Coffee Mug with Handle',false],['Beer Glass Coasters Set',false],['啤酒杯清洁刷',false],['Beer Brewing Kit',false]])test(title,()=>{const accepted=researchTitleMatch({product},title);assert.equal(accepted,expected);rows.push({product,title,accepted});});
test('中文商品名通过生产采集链，仅同类进入sources',async()=>{
 const page='https://www.amazon.com/dp/B08H8914QR',image='https://m.media-amazon.com/images/I/example.jpg';
 for(const [title,expected] of [[actual,true],['Office Desk Lamp',false],['带把手啤酒杯',true]]){
 const html='<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:title,image})+'</script>';
 const r=await searchVisualReferences({product,market:'北美',researchLinks:page},{resolve:async()=>[{address:'23.1.2.3'}],fetcher:async url=>new Response(url===page?html:Buffer.concat([Buffer.from([255,216]),Buffer.alloc(1200)]))});
 assert.equal(r.sources.length>0,expected);rows.push({path:'production-collection-fixture',product,title,status:r.status,sources:r.sources.map(({_imageBytes,...s})=>s)});
 }
});
test('英文规格与卖点不能进入锁定文案和编译',()=>{
 const p={kind:'setsLab',product,setsConfirmation:'无色透明，有把手。',material:'',temperatureRange:'',language:'简体中文'};
 for(const headline of ['Borosilicate','Lead-Free','330ml','Food Grade','Heat Resistant']){
 try{compileImageExecution(p,{copyLocked:true,lockedCopy:{headline,sellingLine:'',paramText:''}});assert.fail('应拒绝');}catch(e){assert.equal(e.status,400);rows.push({path:'compile',headline,status:e.status,error:e.message,setsConfirmation:p.setsConfirmation});}
 }
});
test.after(async()=>{await writeFile('D:/电商/APP/codex/4318中文类别匹配-20261117/匹配夹具.json',JSON.stringify(rows,null,2));});

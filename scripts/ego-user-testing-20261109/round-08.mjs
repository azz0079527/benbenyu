import assert from 'node:assert/strict';
const task=await takeOverTaskSpace(1),page=await task.newPage();
try{
 await page.goto('http://127.0.0.1:4318/#sets/260e7d65-9f99-4e58-9fc8-b5ec3b2780ae');
 await page.waitForSelector('.brief-panels');
 console.log((await page.snapshot()).slice(-600));
 const before=await page.evaluate(()=>{const f=document.querySelector('.brief-panels'),r=document.querySelector('#project-results');f.scrollTop=140;r.scrollTop=0;return {left:f.scrollTop,top:f.getBoundingClientRect().top,rightX:r.getBoundingClientRect().x+80,rightY:r.getBoundingClientRect().y+80,pageHeight:document.documentElement.scrollHeight,viewport:innerHeight};});
 await page.mouse.move(before.rightX,before.rightY);
 await page.mouse.wheel(0,550);
 const after=await page.evaluate(()=>({left:document.querySelector('.brief-panels').scrollTop,right:document.querySelector('#project-results').scrollTop,windowScroll:scrollY,leftTop:document.querySelector('.brief-panels').getBoundingClientRect().top,bodyHeight:document.documentElement.scrollHeight,viewport:innerHeight}));
 assert.equal(after.left,before.left);assert.equal(after.leftTop,before.top);assert.ok(after.right>0);assert.equal(after.windowScroll,0);assert.ok(after.bodyHeight<=after.viewport+1);console.log({before,after});
 console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/scripts/ego-user-testing-20261109/scroll-independent.png'}));
}finally{await page.close();await task.handOff();}

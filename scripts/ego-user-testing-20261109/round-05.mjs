import assert from 'node:assert/strict';
const task=await takeOverTaskSpace(2);
const page=await task.newPage();
try{
 await page.goto('http://127.0.0.1:4318/#history');
 await page.waitForSelector('[data-action="edit-image-text"]',{state:'visible'});
 const before=await page.snapshot({scope:'full_page'});
 assert.match(before,/编辑文字/);
 await page.click('[data-action="edit-image-text"] >> nth=0');
 await page.fill('[name="original"]','测试原文字');
 await page.fill('[name="replacement"]','修改后的文字');
 console.log((await page.snapshot()).slice(-2500));
 const layout=await page.evaluate(()=>{const d=document.querySelector('#dialog'),f=document.querySelector('#image-text-edit-form');return {open:d.open,overflow:f.scrollWidth>f.clientWidth,width:Math.round(f.getBoundingClientRect().width),inputCount:f.querySelectorAll('textarea').length};});
 assert.equal(layout.open,true);assert.equal(layout.overflow,false);assert.equal(layout.inputCount,3);console.log(layout);
 console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/scripts/ego-user-testing-20261109/text-editor.png'}));
 await page.click('#dialog [data-action="close-dialog"]');
}finally{await page.close();await task.handOff();}

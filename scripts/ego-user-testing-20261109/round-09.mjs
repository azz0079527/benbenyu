import assert from 'node:assert/strict';
const task=await takeOverTaskSpace(1),page=await task.newPage();
try{
 await page.goto('http://127.0.0.1:4318/#sets/260e7d65-9f99-4e58-9fc8-b5ec3b2780ae');
 await page.waitForSelector('[data-tab="output"]');
 console.log((await page.snapshot()).slice(0,300));
 await page.click('[data-tab="output"]');
 await page.click('[data-action="sets-reset"]');
 console.log((await page.snapshot()).slice(-1700));
 assert.equal(await page.evaluate(()=>document.querySelector('#dialog').open),true);
 assert.equal(await page.evaluate(()=>document.querySelector('#reset-skip-today').checked),false);
 await page.click('.reset-confirm [data-action="close-dialog"]');
 assert.equal(await page.evaluate(()=>document.querySelector('#dialog').open),false);
 console.log('Reset confirmation opens; checkbox defaults off; cancel closes without resetting.');
}finally{await page.close();await task.handOff();}

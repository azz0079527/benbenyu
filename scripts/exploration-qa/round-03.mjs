const task=await taskSpace(31),page=task.page('p1');
await page.click('[data-action="explore-direction"]');
await page.waitForSelector('.exploration-note',{state:'visible'});
console.log(await page.evaluate(()=>({url:location.href,note:document.querySelector('.exploration-note')?.textContent,buttons:[...document.querySelectorAll('.sets-planning-actions button')].map(b=>({text:b.textContent,width:Math.round(b.getBoundingClientRect().width),height:Math.round(b.getBoundingClientRect().height)})),previous:!!document.querySelector('[data-action="open-project"]'),planOpen:!!document.querySelector('#plan-drawer.is-open')})));
await page.click('[data-action="close-plan-drawer"]');
console.log({screenshot:await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/exploration-buttons.png'})});

const task=await taskSpace('sku-scroll-fix-20261111');const page=task.page('p1');
await page.reload();await page.waitForSelector('[data-action="open-sku-drawer"]');await page.click('[data-action="open-sku-drawer"]');
await page.evaluate(()=>document.querySelectorAll('.sku-editor').forEach(d=>d.open=true));
await page.hover('.sku-drawer-scroll');await page.mouse.wheel(0,650);
console.log(await page.evaluate(()=>{const e=document.querySelector('.sku-drawer-scroll');return {scrollTop:e.scrollTop,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,editors:e.querySelectorAll('.sku-editor').length}}));
const moved=await page.evaluate(()=>document.querySelector('.sku-drawer-scroll').scrollTop);if(!moved)throw Error('滚动验证失败');
await task.finish({keep:[]});

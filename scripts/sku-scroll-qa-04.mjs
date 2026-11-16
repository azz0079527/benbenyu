const task=await taskSpace('sku-scroll-fix-20261111');const page=task.page('p1');
await page.evaluate(()=>{document.querySelector('[data-action="open-sku-drawer"]').click();document.querySelectorAll('.sku-editor').forEach(d=>d.open=true)});
await page.hover('.sku-drawer-scroll');await page.mouse.wheel(0,650);
const result=await page.evaluate(()=>{const e=document.querySelector('.sku-drawer-scroll');return {scrollTop:e.scrollTop,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,editors:e.querySelectorAll('.sku-editor').length}});console.log(result);if(!result.scrollTop)throw Error('滚动验证失败');
await task.finish({keep:[]});

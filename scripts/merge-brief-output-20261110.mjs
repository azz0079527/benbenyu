import fs from 'node:fs';
const file='D:/电商/APP/chatGPT/shiguang-studio/public/app.js';
let s=fs.readFileSync(file,'utf8');
let start=s.indexOf('function setsWorkbench(){'),end=s.indexOf('\nfunction workbench()',start);
let part=s.slice(start,end);
part=part.replace(/  const panel=.*\r?\n/,'');
part=part.replace(/\r?\n    <button class="brief-next outline btn full" data-action="brief-tab" data-tab="output">继续，设置出图方案 →<\/button>`;/,'`;');
part=part.replace(/  const visual=.*\r?\n/,'');
const tabStart=part.indexOf('<div class="brief-tabs"');
const tabEnd=part.indexOf('<div class="brief-submit">',tabStart);
if(tabStart<0||tabEnd<0)throw Error('Brief layout changed');
part=part.slice(0,tabStart)+'<div class="brief-panels"><section class="brief-section" aria-label="商品资料">${product}</section><section class="brief-section combined-output-settings" aria-label="出图设置">${output}</section></div>'+part.slice(tabEnd);
s=s.slice(0,start)+part+s.slice(end);
// Removed preferences must not silently constrain planning in existing workspaces.
const needle="draft.executionMode||='auto';prepareModelAction('plan');";
if(!s.includes(needle))throw Error('Plan action changed');
s=s.replace(needle,"draft.executionMode||='auto';if(draft.kind==='sets'){draft.style='';draft.selectedStyleDirectionId=null;markDirty();}prepareModelAction('plan');");
fs.writeFileSync(file,s);
fs.appendFileSync('D:/电商/APP/chatGPT/shiguang-studio/public/style.css','\n.combined-output-settings{margin-top:24px;padding-top:24px;border-top:1px solid var(--line)}\n');

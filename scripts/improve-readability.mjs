import {readFile,writeFile} from 'node:fs/promises';
const file=new URL('../public/style.css',import.meta.url);
let css=await readFile(file,'utf8');
function luminance(rgb){return rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);}
// Strengthen existing foreground colors while retaining each hue.
css=css.replace(/(?<![-\w])color:(#[a-f\d]{6}|#[a-f\d]{3})(?![a-f\d])/gi,(all,hex)=>{
  if(['#fff','#ffffff'].includes(hex.toLowerCase()))return all;
  let rgb=(hex.length===4?hex.slice(1).split('').map(c=>c+c):hex.slice(1).match(/../g)).map(c=>parseInt(c,16));
  while(luminance(rgb)>.145)rgb=rgb.map(v=>Math.max(0,v-3));
  return 'color:#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
});
// Operational text should remain readable at normal browser zoom.
css=css.replace(/font-size:([6-9]|10)px/g,'font-size:12px');
await writeFile(file,css);

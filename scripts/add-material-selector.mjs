import {readFile,writeFile} from 'node:fs/promises';
const f=new URL('../public/app.js',import.meta.url);let s=await readFile(f,'utf8');
const old="${field('商品名称',`<input data-field=\"product\" value=\"${esc(p.product)}\" placeholder=\"例如：晨间随行杯\" maxlength=\"120\">`)}";
if(!s.includes(old))throw Error('未找到商品名称栏');
s=s.replace(old,"<div class=\"two-cols product-identity\">"+old+"${field('材质（可选填）',`<select data-field=\"material\" aria-label=\"材质（可选填）\"><option value=\"\" ${!p.material?'selected':''}>不填写</option>${['纳钙玻璃','高硼硅'].map(m=>`<option value=\"${m}\" ${p.material===m?'selected':''}>${m}</option>`).join('')}</select>`)}</div>");
s=s.replace('current.updatedAt=saved.updatedAt;',"current.updatedAt=saved.updatedAt;if(!dirty&&draft?.id===current.id){draft.brief=saved.brief;draft.material=saved.material;const briefInput=document.querySelector('[data-field=\"brief\"]');if(briefInput)briefInput.value=saved.brief;}");
await writeFile(f,s);

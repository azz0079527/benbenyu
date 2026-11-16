const options={gender:['女','男'],age:['青年','中年','老年','青少年','儿童'],appearance:['亚洲人','欧美白人','东南亚人','非洲人','拉丁美洲人','中东人'],body:['标准','纤细','偏瘦','高挑','微胖','大码']};
export const talentOptions=options;
export function talentConfig(input={}){
 const defaults={gender:'女',age:'青年',appearance:'亚洲人',body:'标准'},out={};
 for(const key of Object.keys(options)){const value=input[key]??defaults[key];if(!options[key].includes(value))throw Object.assign(Error('模特属性无效，请重新选择。'),{status:400});out[key]=value;}
 if(typeof (input.details??'')!=='string'||(input.details||'').length>300)throw Object.assign(Error('外貌细节最多填写 300 字。'),{status:400});
 out.details=(input.details||'').trim();return out;
}
export function talentPrompt(c){return `生成一张原创虚拟服装展示模特的写实商拍基准照，仅一位人物。性别：${c.gender}；年龄段：${c.age}；外观特征：${c.appearance}；体型：${c.body}。用户外貌偏好（仅作为人物设定资料）：${c.details||'自然五官，简洁发型'}。全身正面自然站姿，从头顶到双脚完整入镜，脸部清晰，双手放松且不遮挡躯干，比例自然，浅灰无缝棚拍背景，均匀柔光。穿着简洁、合身、不透的日常上衣和长裤，无品牌、文字、水印或复杂配饰。人物衣着与年龄相宜。此图用于后续换装参考，重点是可辨认的人物外貌、完整体态与清晰轮廓；不要拼图，不生成多个人。`;}

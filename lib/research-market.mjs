import {commerceUrl} from './commerce-references.mjs';
export const researchMarkets=Object.freeze({
 '中国大陆':['item.taobao.com','detail.1688.com','www.1688.com'],
 '北美':['www.amazon.com'],
 '欧洲':['www.amazon.co.uk']
});
export const researchMarket=p=>p.market||'中国大陆';
export function marketCommerceUrl(value,p,{base}={}){
 const url=commerceUrl(value,{base});
 return url&&(researchMarkets[researchMarket(p)]||[]).includes(new URL(url).hostname)?url:'';
}

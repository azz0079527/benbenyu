import {isIP} from 'node:net';

function normalizeIp(raw){
 if(typeof raw!=='string')return '';
 const ip=raw.trim(), version=isIP(ip);
 if(version===4)return ip;
 if(version!==6||ip.includes('%'))return '';
 const canonical=new URL('http://['+ip+']').hostname.slice(1,-1);
 const mapped=canonical.match(/^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/);
 if(!mapped)return canonical;
 const high=parseInt(mapped[1],16),low=parseInt(mapped[2],16);
 return [high>>8,high&255,low>>8,low&255].join('.');
}

function isLoopback(ip){
 return ip==='::1'||ip.startsWith('127.');
}

function readPublicUrl(value){
 if(!value)return null;
 try{
  const url=new URL(value);
  if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash)return url;
 }catch{}
 throw new Error('STUDIO_PUBLIC_URL 必须为有效的 HTTP 或 HTTPS 来源。');
}

export function createWebSecurity(env){
 const publicUrl=readPublicUrl(env.STUDIO_PUBLIC_URL?.trim());
 const adminUrl=readPublicUrl(env.STUDIO_ADMIN_URL?.trim());
 if(adminUrl&&(adminUrl.protocol!=='https:'||adminUrl.host===publicUrl?.host))throw new Error('STUDIO_ADMIN_URL 必须使用独立的 HTTPS 来源。');
 const production=env.NODE_ENV==='production'||!!publicUrl||!!adminUrl;
 const localHosts=req=>['127.0.0.1','localhost'].map(host=>host+':'+req.socket.localPort);
 const requestHost=req=>req.headers.host?.toLowerCase();
 const isLocalHost=req=>localHosts(req).includes(requestHost(req));
 const isPublicHost=req=>!!publicUrl&&requestHost(req)===publicUrl.host;
 const isAdminHost=req=>!!adminUrl&&requestHost(req)===adminUrl.host;
 const trustedProxy=req=>env.STUDIO_TRUST_PROXY==='1'&&isLoopback(normalizeIp(req.socket.remoteAddress));
 function clientIp(req){
  const peer=normalizeIp(req.socket.remoteAddress);
  if(!trustedProxy(req))return peer||'local';
  // A trusted proxy controls the real IP header and appends the last forwarded hop.
  const forwarded=req.headers['x-forwarded-for'];
  return normalizeIp(req.headers['x-real-ip'])||normalizeIp(forwarded?.split(',').at(-1))||peer;
 }
 return {
  production,
  isAdminHost,
  adminOrigin:adminUrl?.origin,
  isDirectLocal:req=>isLocalHost(req)&&isLoopback(normalizeIp(req.socket.remoteAddress))&&!['x-real-ip','x-forwarded-for','x-forwarded-proto'].some(k=>req.headers[k]!==undefined),
  clientIp,
  secureCookie:req=>env.STUDIO_COOKIE_SECURE==='1'||!!req.socket.encrypted||
   (trustedProxy(req)&&req.headers['x-forwarded-proto']?.trim().toLowerCase()==='https'),
  allowsHost:req=>isLocalHost(req)||isPublicHost(req)||isAdminHost(req),
  allowsOrigin(req){
   const origin=req.headers.origin;
   if(origin===undefined)return true;
   if(isAdminHost(req))return origin===adminUrl.origin;
   if(publicUrl&&origin===publicUrl.origin)return true;
   return localHosts(req).some(host=>origin==='http://'+host||origin==='https://'+host);
  },
  allowsSetup(req){
   if(!production)return true;
   const forwarded=trustedProxy(req)&&['x-real-ip','x-forwarded-for','x-forwarded-proto'].some(name=>req.headers[name]!==undefined);
   return isLocalHost(req)&&!isPublicHost(req)&&isLoopback(clientIp(req))&&!forwarded;
  }
 };
}

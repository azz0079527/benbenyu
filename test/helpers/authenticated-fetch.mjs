// Exercise real login in existing workflow tests; never bypass server authentication.
const sessions=new Map();
const nativeFetch=globalThis.fetch;
export async function authenticatedFetch(input,options={}){
  const url=new URL(input);
  if(new Headers(options.headers).has('cookie'))return nativeFetch(input,options);
  if(!['127.0.0.1','localhost'].includes(url.hostname)||(!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/files/'))||url.pathname.startsWith('/api/auth/'))return nativeFetch(input,options);
  let pending=sessions.get(url.origin);
  if(!pending){
    pending=(async()=>{
      const state=await nativeFetch(url.origin+'/api/auth/session').then(r=>r.json());
      const response=await nativeFetch(url.origin+'/api/auth/'+(state.needsSetup?'setup':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'workflow-admin',password:'Workflow-test-password-938!'})});
      if(!response.ok)throw new Error('Workflow test login failed: '+await response.text());
      return response.headers.get('set-cookie').split(';')[0];
    })();sessions.set(url.origin,pending);
  }
  const headers=new Headers(options.headers);if(!headers.has('cookie'))headers.set('cookie',await pending);
  return nativeFetch(input,{...options,headers});
}

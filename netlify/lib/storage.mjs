import { getStore as netlifyGetStore } from '@netlify/blobs';
import { AsyncLocalStorage } from 'node:async_hooks';

const invocation = new AsyncLocalStorage();
export function withDeployStorage(context, action) {
  // The Netlify runtime supplies this context, never headers or request input.
  const production=context?.deploy?.context==='production';
  return invocation.run(production, action);
}
export const scopedStoreName = name => invocation.getStore()===true ? name : name+'-preview';
// Guard the SDK conditional-write path: a failed PUT must never report success,
// even if an upstream error response happens to contain an ETag.
export function checkedFetch(transport = globalThis.fetch) {
  return async (url, init = {}) => {
    const response = await transport(url, init);
    const method=String(init.method || (url instanceof Request ? url.method : 'GET')).toUpperCase();
    if(method==='PUT' && response.status!==200 && response.status!==412) throw new Error('Blob write was not acknowledged');
    return response;
  };
}
export function getStore(options) {
  return netlifyGetStore({...options,name:scopedStoreName(options.name),fetch:checkedFetch(options.fetch || globalThis.fetch)});
}


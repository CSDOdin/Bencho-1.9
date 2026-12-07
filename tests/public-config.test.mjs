import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { INITIAL_CONFIG } from '../netlify/lib/initial-config.mjs';
import { projectPublicConfig } from '../netlify/lib/public-config.mjs';

const fake=structuredClone(INITIAL_CONFIG);
const buckets=new Map();
globalThis.__menuProjectionStore=({name})=>({
  async getWithMetadata(key){
    buckets.set(name,key);
    const data=structuredClone(fake);
    if(name.endsWith('-preview'))data.restaurant.name='Menú de pruebas';
    return {data,etag:'fixture'};
  }
});
registerHooks({resolve(specifier,context,next){
  if(specifier==='@netlify/blobs') return {url:'data:text/javascript,export const getStore=globalThis.__menuProjectionStore;',shortCircuit:true};
  if(specifier==='sharp') return {url:'data:text/javascript,export default null;',shortCircuit:true};
  return next(specifier,context);
}});
const {default:handler}=await import('../netlify/functions/api.mjs');
const {scopedStoreName,withDeployStorage}=await import('../netlify/lib/storage.mjs');
const visible=fake.menuData[0];
const publicItem=visible.items[0];
publicItem.id='visible-fixture';publicItem.outOfStock=true;publicItem.internalNote='No publicar';
visible.items.push({...publicItem,id:'borrador-demo',isHidden:true,name:'Producto oculto'});
fake.menuData.push({category:'Categoría oculta',isHidden:true,items:[{...publicItem,id:'oculto-demo'}]});
fake.restaurant.internalNote='No publicar';
fake.storeStatus.internalNote='No publicar';
fake.theme.primary={internalNote:'No publicar'};
fake.theme.accent='#ffcb05';
const apiGet=kind=>handler(new Request('https://example.test/api/config'),kind?{deploy:{context:kind}}:{});
test('solo la API pública omite borradores, no la carta administrativa',async()=>{
  const r=await apiGet('production');
  assert.equal(r.status,200);
  assert.equal(r.headers.get('cache-control'),'no-store');
  const data=await r.json();
  assert.equal(data.restaurant.name,fake.restaurant.name);
  assert.equal(data.restaurant.internalNote,undefined);
  assert.equal(data.theme.primary,undefined);
  assert.equal(data.theme.accent,'#ffcb05');
  assert.equal(data.storeStatus.internalNote,undefined);
  assert.equal(data.menuData.some(c=>c.category==='Categoría oculta'),false);
  const products=data.menuData.flatMap(c=>c.items);
  assert.equal(products.find(p=>p.id===publicItem.id)?.outOfStock,true);
  assert.equal(products.find(p=>p.id===publicItem.id)?.price,publicItem.price);
  assert.equal(products.find(p=>p.id===publicItem.id)?.internalNote,undefined);
  assert.equal(products.find(p=>p.id==='borrador-demo'),undefined);
  assert.ok(data.legalPages.privacidad.title);
  assert.ok(data.paymentMethods.every(x=>x.name&&x.id));
  assert.ok(fake.menuData.some(c=>c.isHidden));
  assert.ok(fake.menuData[0].items.some(i=>i.isHidden));
  assert.deepEqual(projectPublicConfig({...fake,menuData:[]}).menuData,[]);
});
test('producción conserva su almacén; previews y contexto ausente no comparten datos',async()=>{
  const [live,preview,branch,unknown]=await Promise.all([
    apiGet('production'),apiGet('deploy-preview'),apiGet('branch-deploy'),apiGet()
  ]);
  assert.equal((await live.json()).restaurant.name,fake.restaurant.name);
  for(const response of [preview,branch,unknown]) assert.equal((await response.json()).restaurant.name,'Menú de pruebas');
  assert.ok(buckets.has('bencho19-config'));
  assert.ok(buckets.has('bencho19-config-preview'));
  for(const name of ['bencho19-config','bencho19-images','bencho19-config-backups-v2','bencho19-security-v2']) {
    const result=await Promise.all(['production','deploy-preview'].map(async kind=>withDeployStorage({deploy:{context:kind}},async()=>{
      await Promise.resolve();return scopedStoreName(name);
    })));
    assert.deepEqual(result,[name,name+'-preview']);
  }
});

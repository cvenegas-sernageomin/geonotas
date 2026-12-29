// Service worker offline-first (cache estatico)
const CACHE='geonotas-v234';
const HTML_PLAZO=3500;   // ms que se espera a la red por el HTML antes de usar la copia guardada
// Caches que ESTA app puede purgar al activarse. NO se borra "todo lo que no sea CACHE":
// la Cache API tiene alcance de ORIGEN, no de ruta, y las dos PWAs (completa y light) viven
// en el mismo cvenegas-sernageomin.github.io. Con el filtro viejo, activar una borraba la
// cache de la otra -- y tambien 'transformers-cache', donde Transformers.js guarda el modelo
// de voz (~78 MB) de la light. En terreno eso deja sin offline a la otra app, sin aviso y sin
// forma de recuperarlo. Medido el 2026-08-31 contra el sitio en vivo: abrir la light dejaba
// caches.keys() en ['geonotas-light-9'], con 'geonotas-v108' ya borrada.
// Las dos listas son disjuntas: 'geonotas-v109' no calza en las de la light y viceversa.
const MIAS=[/^geonotas-v\d+$/, /^geoterreno-cdc-v\d+$/];   // la 2a: nombres previos al renombre
const esMia=k=>MIAS.some(re=>re.test(k));
// Cesium (Vista 3D) se baja de su CDN la primera vez que se abre el 3D estando en linea, y de
// ahi queda cache-first: en terreno funciona sin señal. NO va en ASSETS por el mismo motivo que
// gdal3 (ver abajo): son ~15 MB entre Cesium.js, sus Workers, ThirdParty, Assets y Widgets, y el
// install los bajaria en cada dispositivo aunque el geologo nunca abra el 3D. El prefijo de ruta
// cubre TODOS los subrecursos, no solo los dos que inyecta index.html: Cesium pide Workers/*.js,
// Assets/*.json e imagenes de Widgets/ en tiempo de ejecucion.
// CESIUM_CACHE es una CADENA, no un regex, y no calza con MIAS: ninguna de las dos PWAs la purga
// al activarse. Corolario: al subir V3D_CESIUM_VER en index.html la copia vieja NO se borra sola;
// el panel de Vista 3D trae un boton para borrarla.
const CESIUM_CACHE='geonotas-cesium';
const esCesium=u=>u.hostname==='cesium.com' && u.pathname.startsWith('/downloads/cesiumjs/');
const ASSETS=['./','./index.html','./clasificacion.js','./unidades.js','./yacimientos.js','./tutorial_estructural.js','./manifest.json','./icons/icon-192.png','./icons/icon-512.png',
  './vendor/leaflet.css','./vendor/leaflet.js','./vendor/leaflet-rotate.js','./vendor/leaflet.markercluster.js','./vendor/MarkerCluster.css','./vendor/MarkerCluster.Default.css','./vendor/idb.js','./vendor/leaflet.offline.js',
  './vendor/georaster.browser.bundle.min.js','./vendor/georaster-layer-for-leaflet.min.js',
  './vendor/sql-wasm.js','./vendor/sql-wasm.wasm','./vendor/jszip.js','./vendor/shp.js',
  './vendor/images/marker-icon.png','./vendor/images/marker-icon-2x.png','./vendor/images/marker-shadow.png',
  './vendor/images/layers.png','./vendor/images/layers-2x.png'];
// vendor/gdal3.js + gdal3WebAssembly.{data,wasm} quedan FUERA de ASSETS a proposito: pesan
// ~39 MB entre los tres y el install del SW los bajaria en cada dispositivo aunque el geologo
// nunca exporte GDB. Igual quedan cacheados por la rama cache-first de abajo la primera vez
// que se usa la exportacion estando en linea. NO agregarlos aca "para completar la lista".
// gdal3 (~39 MB, exportar GDB) en su PROPIA caché: hasta v138 quedaba en CACHE y se borraba
// con cada versión nueva, así que el teléfono la volvía a bajar entera tras cada actualización (y
// sin señal la GDB dejaba de funcionar). Esta caché no calza con MIAS de ninguna de las dos apps;
// al cambiar los archivos de vendor/gdal3* hay que subir el sufijo -vN, y activate borra las
// versiones viejas de ESTE prefijo.
const GDAL_CACHE='geonotas-gdal-v1';
const esGdalCache=k=>/^geonotas-gdal-v\d+$/.test(k);
const esGdal=u=>/\/vendor\/gdal3[^/]*$/.test(u.pathname);
// Mapeo RA (vendor/ra/: three.js + motor, ~850 KB): mismo criterio que gdal3. Fuera de ASSETS (solo
// lo baja quien abre 📷 RA) y en su PROPIA caché, para que no se borre con cada versión de la app.
// Al cambiar cualquier archivo de vendor/ra/ hay que subir el sufijo -vN (si no, el teléfono sigue
// con el módulo viejo: es cache-first).
const RA_CACHE='geonotas-ra-v6';
const esRaCache=k=>/^geonotas-ra-v\d+$/.test(k);
const esRa=u=>/\/vendor\/ra\//.test(u.pathname);
// La copia anterior NO se borra en activate: quien actualizaba con señal y salía a terreno se quedaba sin RA.
// raAlDia() corre de fondo al abrir la app: baja a la caché nueva lo mismo que había en la vieja y recién
// con todo adentro borra la vieja. Mientras tanto raPedir() responde con ella si no hay señal.
const raViejas=async()=>(await caches.keys()).filter(k=>k!==RA_CACHE&&esRaCache(k));
async function raAlDia(){
  const ks=await raViejas(); if(!ks.length) return;
  const nueva=await caches.open(RA_CACHE);
  for(const k of ks) for(const q of await (await caches.open(k)).keys()){
    if(await nueva.match(q)) continue;
    const r=await fetch(q.url,{cache:'no-cache'});
    if(r.status===404) continue;            // un archivo que ya no existe en la versión nueva
    if(!r.ok) return;
    await nueva.put(q,r);
  }
  await Promise.all(ks.map(k=>caches.delete(k)));
}
async function raPedir(req){
  const nueva=await caches.open(RA_CACHE), r=await nueva.match(req); if(r) return r;
  let vieja; for(const k of await raViejas()) vieja=vieja||await (await caches.open(k)).match(req);
  const red=fetch(req,{cache:'no-cache'}).then(async x=>{ if(x.ok) await nueva.put(req,x.clone()); else if(vieja) return vieja; return x; });
  if(!vieja) return red;
  return Promise.race([red.catch(()=>vieja), new Promise(res=>setTimeout(()=>res(vieja),HTML_PLAZO))]);
}
// Unidades geológicas (unidades/*.json, ~4 MB): solo quien las usa las baja, en su propia caché. Al
// regenerarlas (modelo/generar_unidades.py) subir el sufijo -vN aquí y en unidades.js.
const UNI_CACHE='geonotas-unidades-v1';
const esUniCache=k=>/^geonotas-unidades-v\d+$/.test(k);
const esUni=u=>/\/unidades\/[a-z]+\.json$/.test(u.pathname);
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>(k!==CACHE&&esMia(k))||(k!==GDAL_CACHE&&esGdalCache(k))||(k!==UNI_CACHE&&esUniCache(k))).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  const req=e.request;
  // Cross-origin (tiles satelitales/topo de Esri y OpenTopoMap, export de ArcGIS): NO se
  // cachea aca. Los mapas offline son ZONAS (v132): un .pmtiles por zona en la cache
  // 'geonotas-zonas', que la app escribe y lee directo (nunca pasa por fetch) y que NO calza
  // con MIAS, asi que no se purga al subir de version. Antes de v132 los administraba
  // leaflet.offline en IndexedDB (esas teselas se siguen mostrando). Cachearlos tambien aca
  // duplicaba el almacenamiento y crecia sin techo: este cache solo se limpia al subir de
  // version, asi que cada tile que el usuario mirara al pasar quedaba guardado para siempre.
  // Lo mismo vale para las teselas de elevacion Terrarium del 3D (s3.amazonaws.com): las
  // administra el modulo v3d* en su propia cache 'geonotas-dem'. NO agregar una rama aca para
  // ellas: seria el mismo almacenamiento duplicado que se evito con los tiles satelitales.
  const u=new URL(req.url);
  // El tutorial en PDF lo baja el navegador: por la rama de documento, con señal lenta, entregaría index.html.
  if(u.origin===self.location.origin&&u.pathname.endsWith('.pdf'))return;
  if(u.origin!==self.location.origin){
    if(esCesium(u)){
      e.respondWith(caches.open(CESIUM_CACHE).then(c=>c.match(req).then(r=>r||fetch(req).then(resp=>{
        // se guarda tambien la respuesta opaque (status 0): index.html inyecta Cesium.js con
        // crossorigin="anonymous" para que la mayoria llegue como 'cors' e inspeccionable, pero
        // los subrecursos que Cesium pide solo se guardan asi. Sin esto no habria 3D offline.
        if(resp.ok||resp.type==='opaque'){const cp=resp.clone();c.put(req,cp);}
        return resp;
      }))));
    }
    return;
  }
  const esDoc = req.mode==='navigate' || req.destination==='document' || req.url.endsWith('/') || req.url.endsWith('index.html');
  if(esDoc){   // network-first para el HTML: siempre la última versión estando en línea
    // solo se cachea si resp.ok: un 404 (ej. deploy a medio subir) quedaba cacheado para
    // siempre y la app seguía rota offline hasta la próxima versión de CACHE.
    // 2026-11-08: con señal muy débil el fetch no falla, se queda colgado, y la app tardaba en abrir
    // (o al volver de otra pantalla). Si la red no contesta en HTML_PLAZO se entrega la copia
    // guardada; la red sigue y deja la versión nueva para la próxima vez.
    const red=fetch(req).then(resp=>{if(resp.ok){const cp=resp.clone();caches.open(CACHE).then(c=>c.put(req,cp));}return resp;});
    const guardada=()=>caches.match(req).then(r=>r||caches.match('./index.html'));
    e.respondWith(new Promise(res=>{
      let listo=false; const dar=r=>{ if(!listo&&r){ listo=true; res(r); } };
      const t=setTimeout(()=>guardada().then(dar),HTML_PLAZO);
      red.then(r=>{ clearTimeout(t); dar(r); }).catch(()=>{ clearTimeout(t); guardada().then(r=>dar(r||Response.error())); });
    }));
    e.waitUntil(red.catch(()=>{}));
    e.waitUntil(raAlDia().catch(()=>{}));
    return;
  }
  if(esGdal(u)){
    e.respondWith(caches.open(GDAL_CACHE).then(c=>c.match(req).then(r=>r||fetch(req).then(resp=>{
      if(resp.ok){const cp=resp.clone();c.put(req,cp);}return resp;}))));
    return;
  }
  if(esUni(u)){
    e.respondWith(caches.open(UNI_CACHE).then(c=>c.match(req).then(r=>r||fetch(req).then(resp=>{
      if(resp.ok){const cp=resp.clone();c.put(req,cp);}return resp;}))));
    return;
  }
  if(esRa(u)){
    e.respondWith(raPedir(req));
    return;
  }
  // cache-first para assets. Sin fallback a index.html: devolver el HTML cuando falla una
  // imagen o un .wasm no arregla nada y disfraza el error real de un fallo de red.
  e.respondWith(caches.match(req).then(r=>r||fetch(req).then(resp=>{
    // mismo criterio que la rama de documento: no cachear respuestas con error.
    if(resp.ok){const cp=resp.clone();caches.open(CACHE).then(c=>c.put(req,cp));}return resp;
  })));});

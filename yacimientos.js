// v225: capa de yacimientos en el mapa del proyecto (panel Capas). Datos del visor de Unidades Geológicas
// (unidades/yacimientos.json, generado por modelo/generar_unidades.py): GDB de Recursos Minerales, USGS MRDS,
// Maksaev et al. (2007) y Camus (2003). El canvas no recibe toques (no tapa líneas ni el dibujo): el toque
// en el mapa busca el rombo más cercano.
(function(){
  const LS='geonotas-yac';
  let cfg={on:false,off:[],nm:false};
  try{ Object.assign(cfg,JSON.parse(localStorage.getItem(LS)||'{}')); }catch(e){}
  const guardarCfg=()=>{ try{ localStorage.setItem(LS,JSON.stringify(cfg)); }catch(e){} };
  let datos=null, cargando=null, mapa=null, capa=null, render=null, visibles=[];
  function cargar(){
    if(datos) return Promise.resolve(datos);
    return cargando||(cargando=fetch('unidades/yacimientos.json').then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(d=>(datos=d)).catch(e=>{ cargando=null; throw e; }));
  }
  const filtrar=(d,c)=>d.r.filter(r=>(c.nm||!r.nm)&&!c.off.includes(r.t));
  const Rombo=L.CircleMarker.extend({_updatePath(){
    const R=this._renderer; if(!R._drawing||this._empty()) return;
    const p=this._point, c=R._ctx, s=Math.max(this._radius,1);
    c.beginPath(); c.moveTo(p.x,p.y-s); c.lineTo(p.x+s,p.y); c.lineTo(p.x,p.y+s); c.lineTo(p.x-s,p.y); c.closePath();
    R._fillStroke(c,this);
  }});
  const radio=()=>{ const z=mapa.getZoom(); return z<7?3:z<10?4.5:6.5; };

  // Solo los de la vista (con margen): 10 mil marcadores de una vez traban el teléfono
  function dibujar(){
    if(!capa||!mapa._loaded||!datos) return;
    capa.clearLayers();
    const b=mapa.getBounds().pad(0.2), rad=radio(), col=Object.fromEntries(datos.tipos.map(t=>[t[0],t[2]]));
    visibles=filtrar(datos,cfg).filter(r=>b.contains([r.y,r.x]));
    for(const r of visibles) new Rombo([r.y,r.x],{renderer:render,interactive:false,radius:rad,weight:1,color:'#2b2420',
      fillColor:col[r.t]||'#bdc3c7',fillOpacity:0.95,dashArray:r.ap?'2 2':null}).addTo(capa);
  }
  const EF={dep:'edad del depósito',asoc:'edad de la roca o evento asociado, no del depósito',cinturon:'edad del cinturón metalogénico, no medida aquí',sup:'edad supérgena'};
  function ficha(r){
    const t=datos.tipos.find(x=>x[0]===r.t);
    const box=el('div',{class:'yac-pop'},el('b',{},r.n));
    const par=(k,v)=>{ if(v) box.append(el('div',{},el('strong',{},k+': '),v)); };
    par('Tipo',t?t[1]:''); par('Sustancia',(r.s||[]).join(', ')||(r.nm?'no metálico':'')); par('Forma',r.fo);
    if(r.mx!=null) par('Edad',(r.mx===r.mn?r.mx:r.mx+'–'+r.mn)+' Ma'+(EF[r.ef]?' ('+EF[r.ef]+')':''));
    par('Roca de caja',r.cu||r.cl); par('Región',r.re); par('Fuente',r.fu);
    if(r.ap) box.append(el('div',{class:'muted'},'Ubicación aproximada.'));
    return box;
  }
  function tocar(ev){
    if(dibujando||midiendo||editandoVertices||agregandoPunto||agregandoNota) return;
    const p=mapa.latLngToContainerPoint(ev.latlng);
    let mejor=null, dist=Math.max(14,radio()+8);
    for(const r of visibles){ const d=mapa.latLngToContainerPoint([r.y,r.x]).distanceTo(p); if(d<dist){ dist=d; mejor=r; } }
    if(mejor) L.popup({maxWidth:260}).setLatLng([mejor.y,mejor.x]).setContent(ficha(mejor)).openOn(mapa);
  }
  function quitar(){
    if(mapa&&capa){ try{ mapa.off('moveend zoomend',dibujar); mapa.off('click',tocar); mapa.removeLayer(capa); mapa.removeLayer(render); }catch(e){} }
    capa=null; visibles=[];
  }
  async function poner(map){
    quitar(); mapa=map;
    try{ await cargar(); }
    catch(e){ console.warn('Yacimientos:',e); toast('No se pudieron cargar los yacimientos: actívalos una vez con señal'); cfg.on=false; guardarCfg(); return; }
    if(!cfg.on||mapa!==map||capa) return;
    // sobre las cartas (overlayPane) y bajo los puntos; en mapas girables el pane va dentro de rotatePane
    if(!map.getPane('yacPane')){ const p=map.createPane('yacPane',map.getPane('rotatePane')||undefined); p.style.zIndex=450; p.style.pointerEvents='none'; }
    render=L.canvas({pane:'yacPane',padding:0.3}).addTo(map);
    capa=L.layerGroup().addTo(map);
    map.on('moveend zoomend',dibujar); map.on('click',tocar); dibujar();
  }
  async function activar(map,on){
    cfg.on=on; guardarCfg();
    if(on) await poner(map); else quitar();
    capasRefrescar(map);
  }
  function seccion(map,cuerpo,fila){
    cuerpo.append(fila('checkbox',cfg.on,'◆ Yacimientos',async v=>{ await activar(map,v); capasPintar(); }));
    if(!cfg.on||!datos) return;
    const sub=el('div',{class:'capas-sub'});
    const cambia=()=>{ guardarCfg(); dibujar(); capasPintar(); };
    sub.append(fila('checkbox',cfg.nm,'Incluir no metálicos',v=>{ cfg.nm=v; cambia(); }));
    for(const [k,nombre,color] of datos.tipos){
      if(!datos.r.some(r=>r.t===k&&(cfg.nm||!r.nm))) continue;
      sub.append(fila('checkbox',!cfg.off.includes(k),'<i class="yac-rombo" style="background:'+color+'"></i>'+esc(nombre),
        v=>{ cfg.off=v?cfg.off.filter(x=>x!==k):[...cfg.off,k]; cambia(); }));
    }
    cuerpo.append(sub);
  }
  window.YACIMIENTOS={get on(){ return cfg.on; }, cargar, filtrar, activar, seccion,
    reponer(map){ capa=null; visibles=[]; if(cfg.on) poner(map); else mapa=map; }};
})();

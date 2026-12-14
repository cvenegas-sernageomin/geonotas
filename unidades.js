// v224: sugerir la unidad geológica según la posición del punto. Datos recortados del visor de Unidades
// Geológicas de Chile (unidades/indice.json y celdas.json, generados por modelo/generar_unidades.py).
// Nunca llena el campo solo: la persona elige. El SW guarda los datos en su propia caché (sirve sin señal).
(function(){
  const R=6378137, S3=Math.sqrt(3), CERCA_M=2000, LT_M=10000;
  let datos=null, cargando=null;
  const leer=u=>fetch(u).then(r=>{ if(!r.ok) throw new Error(u+': '+r.status); return r.json(); });
  function cargar(){
    if(datos) return Promise.resolve(datos);
    return cargando||(cargando=Promise.all([leer('unidades/indice.json'),leer('unidades/celdas.json')])
      .then(([i,c])=>(datos={u:i.unidades,cartas:i.cartas,s:c.s,c:c.u}))
      .catch(e=>{ cargando=null; throw e; }));
  }
  // para «Mapas offline»: asegura la copia aunque ya estuvieran en memoria o el SW no controlara la primera carga
  async function guardar(){
    const c=await caches.open('geonotas-unidades-v1');
    for(const u of ['unidades/indice.json','unidades/celdas.json','unidades/yacimientos.json']) if(!await c.match(u)) await c.add(u);
  }
  const merc=(lat,lon)=>[R*lon*Math.PI/180, R*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))];

  // Celdas hexagonales en Web Mercator (misma geometría que tools/extension.py del visor)
  function celdaDe(x,y,s){
    const q=(S3/3*x-y/3)/s, r=(2/3*y)/s, t=-q-r;
    let rq=Math.round(q), rr=Math.round(r); const rt=Math.round(t);
    const dq=Math.abs(rq-q), dr=Math.abs(rr-r), dt=Math.abs(rt-t);
    if(dq>dt&&dq>dr) rq=-rt-rr; else if(dt<=dr) rr=-rq-rt;
    return [rq,rr];
  }
  // {aqui, cerca, localidad, carta} para una posición
  function buscar(d,lat,lon){
    const [x,y]=merc(lat,lon), k=Math.cos(lat*Math.PI/180), s=d.s;   // k: metros Mercator -> metros de terreno
    const [q0,r0]=celdaDe(x,y,s), margen=Math.ceil(CERCA_M/k/(1.5*s))+1;
    const aqui=[], cerca=[], localidad=[], carta=[];
    const enCarta=new Set(Object.keys(d.cartas).filter(id=>{ const b=d.cartas[id].b; return lat>=b[0]&&lat<=b[1]&&lon>=b[2]&&lon<=b[3]; }));
    for(const u of d.u){
      const c=d.c[u.i];
      let dentro=0, dist=Infinity;
      if(c) for(let i=0;i<c.length;i+=3){
        const q=c[i], r=c[i+1];
        if(Math.abs(r-r0)>margen || Math.abs(q-q0)>2*margen) continue;
        if(q===q0&&r===r0){ dentro=c[i+2]; dist=0; break; }
        const m=Math.hypot(s*S3*(q+r/2)-x, 1.5*s*r-y)*k;
        if(m<dist) dist=m;
      }
      if(dentro){ aqui.push({u,orden:-dentro}); continue; }
      if(dist<=CERCA_M){ cerca.push({u,m:dist,orden:dist}); continue; }
      if(u.lt){
        const m=Math.hypot((u.lt[0]-lon)*111320*k,(u.lt[1]-lat)*110570);
        if(m<=LT_M){ localidad.push({u,m,orden:m}); continue; }
      }
      // sin extensión digital: solo se sabe que la describe una carta que cubre el punto
      if(!c && u.c.some(id=>enCarta.has(id))) carta.push({u,orden:u.mx==null?1e9:u.mx});
    }
    const ord=(a,b)=>a.orden-b.orden||a.u.n.localeCompare(b.u.n,'es');
    return {aqui:aqui.sort(ord),cerca:cerca.sort(ord),localidad:localidad.sort(ord),carta:carta.sort(ord)};
  }

  const dist=m=>m<950?Math.max(100,Math.round(m/100)*100)+' m':(m/1000).toFixed(1).replace('.',',')+' km';
  function fila(d,it,detalle,usar,cerrar){
    const u=it.u;
    const mas=el('div',{class:'un-mas',style:'display:none'});
    const par=(t,v)=>{ if(v) mas.append(el('div',{},el('b',{},t+': '),v)); };
    par('Litología',u.l); par('Edad',u.e); par('Sigla',u.s); par('Localidad tipo',u.loc);
    par('Cartas',u.c.map(id=>(d.cartas[id]?d.cartas[id].t:id)).join('; '));
    if(!u.rev) mas.append(el('div',{class:'muted'},'Ficha extraída automáticamente, sin revisar.'));
    return el('div',{class:'un-item'},
      el('div',{class:'un-cab'},
        el('button',{type:'button',class:'un-nom',onclick:()=>{ mas.style.display=mas.style.display?'':'none'; }},
          el('b',{},u.n), el('span',{class:'muted'},[u.e,detalle].filter(Boolean).join(' · '))),
        usar?el('button',{type:'button',class:'btn mini',onclick:()=>{ usar(u.n); cerrar(); }},'Usar'):''),
      mas);
  }

  // usar: función(nombre) o null en solo lectura
  async function abrir({lat,lon,usar}){
    lat=parseFloat(lat); lon=parseFloat(lon);
    if(!isFinite(lat)||!isFinite(lon)){ toast('El punto no tiene coordenadas'); return; }
    const ov=el('div',{class:'fmov un-ov',onclick:e=>{ if(e.target===ov) ov.remove(); }});
    const cuerpo=el('div',{},el('div',{class:'muted'},'Cargando unidades…'));
    ov.append(el('div',{class:'card un-card'},
      el('h2',{},'🗺 Unidades de esta zona'), cuerpo,
      el('button',{type:'button',class:'btn sec modal-close un-cerrar',onclick:()=>ov.remove()},'Cerrar')));
    document.body.append(ov);
    let d;
    try{ d=await cargar(); }
    catch(e){ console.warn('Unidades:',e); cuerpo.textContent='No se pudieron cargar las unidades. Ábrelas una vez con señal (o descarga «Mapas offline») para usarlas en terreno.'; return; }
    const r=buscar(d,lat,lon), cerrar=()=>ov.remove();
    cuerpo.innerHTML='';
    cuerpo.append(el('div',{class:'muted'},'Orientativo: la extensión está generalizada desde las cartas digitales (~1 km). La unidad la decides tú en el afloramiento.'));
    const grupo=(titulo,lista,det)=>{ if(!lista.length) return;
      cuerpo.append(el('h4',{},titulo), ...lista.map(it=>fila(d,it,det(it),usar,cerrar))); };
    grupo('Cartografiadas en este sector',r.aqui,()=>'');
    grupo('A menos de 2 km',r.cerca,it=>'a '+dist(it.m));
    grupo('Localidad tipo a menos de 10 km',r.localidad,it=>'localidad tipo a '+dist(it.m)+(it.u.lt[2]==='exacta'?'':' (aprox.)'));
    if(r.carta.length){
      const det=el('details',{},el('summary',{},'Sin extensión digital, descritas en cartas de esta zona ('+r.carta.length+')'));
      r.carta.forEach(it=>det.append(fila(d,it,'',usar,cerrar)));
      cuerpo.append(det);
    }
    if(!(r.aqui.length||r.cerca.length||r.localidad.length||r.carta.length))
      cuerpo.append(el('p',{},'No hay unidades registradas para esta posición.'));
  }

  window.UNIDADES={abrir, cargar, guardar, buscar};
})();

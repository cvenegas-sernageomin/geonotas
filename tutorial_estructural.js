// Tutorial de medidas estructurales: plano, falla con estrías, notación de Aki & Richards y rake.
// Las figuras se calculan con la misma geometría con que la app calcula el rake (ejesPlano,
// lineaDeRake de index.html), así el dibujo no puede contradecir a la ficha.
(function(){
'use strict';
const R=Math.PI/180;
const suma=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const por=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const punto3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const f1=n=>n.toFixed(1);
const txt=(x,y,t,cls='tu-t',ancla='middle')=>`<text x="${f1(x)}" y="${f1(y)}" class="${cls}" style="text-anchor:${ancla}">${t}</text>`;
const pol=(pts,cls)=>`<polygon class="${cls}" points="${pts.map(p=>f1(p[0])+','+f1(p[1])).join(' ')}"/>`;
const lin=(pts,cls)=>`<polyline class="${cls}" points="${pts.map(p=>f1(p[0])+','+f1(p[1])).join(' ')}"/>`;
function flecha(a,b,cls){
  const ang=Math.atan2(b[1]-a[1],b[0]-a[0]), p=d=>[b[0]-9*Math.cos(ang+d),b[1]-9*Math.sin(ang+d)];
  return lin([a,b],cls)+pol([b,p(.42),p(-.42)],cls+' tu-punta');
}

// ---------- Bloque en perspectiva ----------
// Cámara mirando contra la dirección de manteo (algo girada), 32° sobre la horizontal: se ve la
// cara superior del plano y el rumbo apunta a la derecha.
function bloque({az=30,dip=50,rake=null,rotulos=true,telefono=null,estrias=false,flechaTecho=false}={}){
  const {s,U}=ejesPlano(az,dip);
  const mira=(az-90-28)*R, el=32*R;
  const der=[Math.cos(mira),-Math.sin(mira),0];
  const arr=[Math.sin(mira)*Math.sin(el),Math.cos(mira)*Math.sin(el),Math.cos(el)];  // cámara arriba: «arriba» se inclina hacia adelante
  const P=p=>[170+punto3(p,der)*82, 128-punto3(p,arr)*82];
  const en=(a,b)=>suma(por(s,a),U,b);                        // punto del plano: a = rumbo, b = subiendo
  const h=[Math.cos(az*R),-Math.sin(az*R),0];                // horizontal hacia donde mantea
  const sh=(a,b)=>suma(por(s,a),h,b);                        // punto del plano horizontal
  let o='';
  o+=pol([sh(-1.45,-1.15),sh(1.45,-1.15),sh(1.45,1.15),sh(-1.45,1.15)].map(P),'tu-horiz');
  o+=pol([en(-1.2,-1),en(1.2,-1),en(1.2,1),en(-1.2,1)].map(P),'tu-plano');
  o+=lin([P(por(s,-1.45)),P(por(s,1.2))],'tu-rumbo')+flecha(P(por(s,1.2)),P(por(s,1.55)),'tu-rumbo');
  if(rake==null && !telefono){                               // línea de máxima pendiente y manteo
    o+=flecha(P([0,0,0]),P(por(U,-.95)),'tu-manteo');
    const arco=[];
    for(let t=0;t<=dip+.1;t+=dip/20) arco.push(P(suma(por(h,.5*Math.cos(t*R)),[0,0,-1],.5*Math.sin(t*R))));
    o+=lin([P([0,0,0]),P(por(h,.8))],'tu-guia')+lin(arco,'tu-manteo');
    if(rotulos){
      const m=P(suma(por(h,.68*Math.cos(dip/2*R)),[0,0,-1],.68*Math.sin(dip/2*R))), f=P(por(U,-1.05));
      o+=txt(m[0]+4,m[1]+4,'δ manteo','tu-t tu-rojo','start')+txt(f[0],f[1]+13,'dirección de manteo','tu-t tu-rojo');
    }
  }
  const v=rake==null?null:suma(por(s,Math.cos(rake*R)),U,Math.sin(rake*R));
  if(estrias && v){
    const w=suma(por(s,-Math.sin(rake*R)),U,Math.cos(rake*R));   // perpendicular a la estría, en el plano
    for(const k of [-.62,-.31,0,.31,.62]) o+=lin([P(suma(por(w,k),v,-.62)),P(suma(por(w,k),v,.62))],'tu-estria');
  }
  if(v && !telefono){
    const arco=[];
    for(let i=0;i<=40;i++){ const t=rake*i/40*R; arco.push(P(en(.52*Math.cos(t),.52*Math.sin(t)))); }
    o+=lin(arco,'tu-rake');
    o+=flechaTecho?flecha(P([0,0,0]),P(por(v,1.05)),'tu-linea'):lin([P(por(v,-1)),P(por(v,1))],'tu-linea');
    if(rotulos){
      const m=P(en(.72*Math.cos(rake/2*R),.72*Math.sin(rake/2*R))), e=P(por(v,1.18));
      o+=txt(m[0],m[1]+4,'λ rake','tu-t tu-azul')+txt(e[0],e[1]+4,flechaTecho?'movimiento del techo':'estría','tu-t');
    }
  }
  if(telefono){
    // teléfono apoyado en el plano; su eje largo en la dirección `telefono.eje` (grados desde el rumbo)
    const t=telefono.eje*R, l=suma(por(s,Math.cos(t)),U,Math.sin(t)), c=suma(por(s,-Math.sin(t)),U,Math.cos(t));
    const q=(a,b)=>P(suma(por(l,a),c,b));
    o+=pol([q(-.55,-.28),q(.55,-.28),q(.55,.28),q(-.55,.28)],'tu-fono');
    o+=pol([q(-.45,-.23),q(.43,-.23),q(.43,.23),q(-.45,.23)],'tu-pantalla');
    o+=flecha(q(-.3,0),q(.34,0),'tu-ejefono');
  }
  if(rotulos){
    const r=P(por(s,1.6));
    o+=txt(Math.min(r[0],300),r[1]+15,'rumbo (azimut)','tu-t tu-verde');
  }
  const n0=[34,46], n1=P([0,.55,0]), c0=P([0,0,0]);
  o+=flecha(n0,[n0[0]+n1[0]-c0[0],n0[1]+n1[1]-c0[1]],'tu-norte')+txt(n0[0],n0[1]+14,'N');
  return `<svg class="tu-svg" viewBox="0 0 340 240" role="img" aria-label="Plano inclinado en perspectiva">${o}</svg>`;
}

// ---------- Plano visto de frente (desde el techo) ----------
function dial(rake){
  const c=[170,135], q=(ang,r)=>[c[0]+r*Math.cos(ang*R),c[1]-r*Math.sin(ang*R)];
  let o=`<circle class="tu-plano" cx="${c[0]}" cy="${c[1]}" r="88"/>`;
  o+=lin([q(180,100),q(0,88)],'tu-rumbo')+flecha(q(0,88),q(0,106),'tu-rumbo')+lin([q(90,88),q(270,88)],'tu-guia');
  o+=txt(c[0]+108,c[1]-7,'0°','tu-t','start')+txt(c[0]+108,c[1]+9,'rumbo','tu-t tu-verde','start')+txt(c[0]+108,c[1]+23,'sinistral','tu-t tu-mudo','start');
  o+=txt(c[0]-106,c[1]-7,'±180°','tu-t','end')+txt(c[0]-106,c[1]+9,'dextral','tu-t tu-mudo','end');
  o+=txt(c[0],c[1]-100,'+90° · inversa (techo sube)');
  o+=txt(c[0],c[1]+108,'−90° · normal (techo baja)');
  o+=txt(...q(45,106),'+45°','tu-t tu-mudo')+txt(...q(135,106),'+135°','tu-t tu-mudo')+txt(...q(-45,106),'−45°','tu-t tu-mudo')+txt(...q(-135,106),'−135°','tu-t tu-mudo');
  const arco=[]; for(let i=0;i<=48;i++) arco.push(q(rake*i/48,36));
  o+=lin(arco,'tu-rake')+flecha(c,q(rake,80),'tu-linea');
  o+=txt(...q(rake/2,52),'λ','tu-t tu-azul');
  return `<svg class="tu-svg" viewBox="0 0 340 260" role="img" aria-label="Rake en el plano de falla, visto desde el techo">${o}</svg>`;
}

// Fibras minerales en escalones, en corte. El piso es una escalera que baja hacia donde se movió
// el techo: al desplazarse horizontalmente, en cada escalón se abre un hueco y ahí crece la fibra.
function escalones(){
  const x=[20,105,190,275,320], y=[0,14,28,42], d=32;
  const perfil=(y0,dx,fin)=>{ const q=[[x[0]+dx,y0]]; for(let k=1;k<4;k++) q.push([x[k]+dx,y0+y[k-1]],[x[k]+dx,y0+y[k]]); q.push([fin,y0+y[3]]); return q; };
  const fibras=(y0,n)=>{ let o=''; for(let k=1;k<=n;k++){ const a=y0+y[k-1], b=y0+y[k];
    o+=pol([[x[k],a],[x[k]+d,a],[x[k]+d,b],[x[k],b]],'tu-vena');
    for(let h=a+3.5;h<b;h+=3.5) o+=lin([[x[k],h],[x[k]+d,h]],'tu-fibra'); } return o; };
  const svg=(alto,rot,o)=>`<svg class="tu-svg" viewBox="0 0 340 ${alto}" role="img" aria-label="${rot}">${o}</svg>`;
  // 1: los dos bloques durante el movimiento
  const piso=perfil(78,0,320), techo=perfil(78,d,340);
  let a=txt(8,14,'1. Mientras se mueve la falla','tu-t tu-fuerte','start');
  a+=pol([[x[0]+d,32],[340,32],...techo.slice().reverse()],'tu-techo');
  a+=pol([...piso,[320,146],[20,146]],'tu-plano')+fibras(78,3);
  a+=flecha([95,50],[215,50],'tu-linea')+txt(155,66,'bloque de arriba');
  a+=flecha([215,134],[95,134],'tu-linea')+txt(155,124,'bloque de abajo');
  a+=lin([[113,86],[60,162]],'tu-guia')+txt(20,174,'hueco que se abre en el escalón: ahí crecen las fibras','tu-t tu-verde','start');
  // 2: lo que queda a la vista
  const q=perfil(66,0,320);
  let b=txt(8,14,'2. Lo que ves: el bloque de arriba ya no está','tu-t tu-fuerte','start');
  b+=pol([...q,[320,132],[20,132]],'tu-plano')+fibras(66,3);
  b+=flecha([95,38],[245,38],'tu-linea')+txt(170,30,'hacia allá se fue el bloque que falta','tu-t tu-azul');
  b+=lin([[196,88],[206,146]],'tu-guia')+txt(210,157,'escalón','tu-t tu-verde');
  b+=txt(170,176,'Al pasar la mano en el sentido de la flecha se siente');
  b+=txt(170,190,'suave; en el contrario, la mano topa con los escalones.');
  return svg(182,'Fibras que crecen en los escalones mientras se mueve la falla',a)+svg(196,'Escalones con fibras en el bloque que queda: indican hacia dónde se movió el bloque que falta',b);
}

// nombre del movimiento según el rake (los 10° de tolerancia son solo orientativos)
function nombreRake(r){
  const dip=Math.sin(r*R), rumbo=Math.cos(r*R), T=Math.sin(10*R);
  const v=dip>0?'inversa':'normal', h=rumbo>0?'sinistral':'dextral';
  if(Math.abs(dip)<=T) return 'de rumbo '+h;
  if(Math.abs(rumbo)<=T) return v;
  return Math.abs(dip)>=Math.abs(rumbo)?v+' con componente '+h:'de rumbo '+h+' con componente '+v;
}

// ---------- Pasos ----------
const p=t=>`<p>${t}</p>`, ul=l=>'<ul>'+l.map(i=>`<li>${i}</li>`).join('')+'</ul>';
const PASOS=[
  {id:'plano',t:'Qué se mide en un plano',h:()=>bloque({})+
    p('Un plano (estrato, foliación, falla, diaclasa) queda definido con dos ángulos:')+
    ul(['<b>Azimut del rumbo</b> (0–360°): dirección de la línea horizontal contenida en el plano, medida desde el norte hacia el este.',
        '<b>Manteo δ</b> (0–90°): ángulo entre el plano y la horizontal, medido perpendicular al rumbo.'])+
    p('<b>Regla de la mano derecha</b>: el azimut se anota en el sentido en que el manteo queda <b>a tu derecha</b>. Un plano inclinado tiene así una sola notación (en los verticales valen los dos rumbos opuestos).')+
    p('Ejemplo: <b>030/50</b> = rumbo 030°, mantea 50° hacia el 120° (ESE). No se anota 210/50, que sería un plano manteando al ONO.')},
  {id:'medir',t:'Medir un plano',h:()=>bloque({telefono:{eje:65},rotulos:false})+
    '<h4>Con el teléfono (botón «📐 Medir plano»)</h4>'+
    ul(['Elige una superficie representativa y limpia. Si es irregular, apoya encima una tabla o libreta rígida.',
        'Evita que la cámara sobresaliente o la funda lo dejen inclinado; retira fundas o soportes con imán.',
        'Apoya la <b>espalda del teléfono</b> plana sobre la superficie, sin balancearlo. La orientación del teléfono sobre el plano no importa.',
        'Toca «📐 Medir plano» y no lo muevas hasta que termine la cuenta. Si la app tiene tu posición, corrige la declinación magnética: revisa el mensaje bajo el botón.',
        'Aléjalo del martillo, imanes, vehículos y estructuras metálicas. En rocas magnéticas, comprueba con otra referencia.',
        'Bajo un techo o cara colgante también sirve: apoya la espalda contra la roca.'])+
    '<h4>Con brújula</h4>'+
    ul(['Antes de medir, ajusta la declinación magnética en la brújula (rumbos y trends respecto del norte geográfico).',
        '<b>Rumbo:</b> apoya el canto de la brújula en el plano, nivélala y lee el azimut según la mano derecha.',
        '<b>Manteo:</b> perpendicular al rumbo, en la línea de máxima pendiente (por donde correría una gota de agua), lee el clinómetro.'])+
    p('<b>Control:</b> mide dos o tres veces. Si las lecturas difieren varios grados, la superficie no es plana o hay interferencia.')},
  {id:'falla',t:'Falla con estrías: plano y línea',h:()=>bloque({rake:-60,telefono:{eje:-60},estrias:true,rotulos:false})+
    p('Se miden <b>dos cosas del mismo punto</b>: el plano de falla y la línea de las estrías contenida en él.')+
    '<h4>Con el teléfono (botón «📏 Plano + línea»)</h4>'+
    ul(['Ubica estrías claras en el plano principal de falla.',
        'Apoya la espalda del teléfono sobre el plano, con su <b>eje largo paralelo a las estrías</b>. Da igual cuál extremo apunte hacia abajo.',
        'Toca «📏 Plano + línea» y mantenlo quieto: quedan el azimut, el manteo y el trend/plunge de la estría, y se calcula el rake.'])+
    '<h4>Con brújula</h4>'+
    ul(['Mide primero el plano (azimut y manteo).',
        '<b>Trend:</b> con la brújula horizontal sobre la estría, el azimut de su proyección, hacia donde la línea <b>baja</b>.',
        '<b>Plunge:</b> ángulo entre la estría y la horizontal, en el plano vertical que la contiene.',
        'Alternativa: con un transportador sobre el plano, mide el ángulo β (0–180°) desde el azimut del rumbo (mano derecha) hasta el extremo de la estría que baja. Si el techo bajó (componente normal), λ = −β; si subió (componente inversa), λ = 180° − β. Anótalo en el campo del rake.'])+
    p('Con brújula, comprueba que el plunge no supere al manteo. La app solo avisa si la línea queda a más de 20° del plano: en ese caso repite la medida.')},
  {id:'sentido',t:'Sentido de movimiento',h:()=>escalones()+
    p('Las <b>estrías</b> dan la dirección del movimiento, <b>no el sentido</b>. El sentido se determina con otros indicadores:')+
    ul(['<b>Fibras minerales de falla</b> (slickenfibers): indican dirección y sentido. Suelen formar escalones cuyas caras abruptas miran hacia donde se movió el bloque que falta. En la ficha: «Veta fibrosa de falla».',
        '<b>Marcadores desplazados</b>: un rasgo lineal, o dos planos no paralelos, correlacionables a ambos lados. Una sola capa, dique o veta da solo la separación aparente.',
        'Pliegues de arrastre y fracturas secundarias asociadas.'])+
    p('Usa más de un indicador y anótalo en el criterio cinemático. Los escalones formados por disolución por presión o por fracturas secundarias pueden dar el sentido contrario.')+
    p('En la ficha elige la <b>categoría y el tipo de falla</b> según el componente principal del movimiento: la app los usa para dar el signo al rake. Sin esa elección supone componente normal (λ negativo) y, con estrías casi horizontales, dextral o sinistral puede quedar mal: revísalo.')},
  {id:'aki',t:'Notación de Aki & Richards',h:()=>dial(60)+
    p('Describe una falla con tres ángulos: <b>azimut / manteo / rake</b> (φ / δ / λ).')+
    ul(['<b>φ</b> (0–360°): azimut del rumbo, con la regla de la mano derecha.',
        '<b>δ</b> (0–90°): manteo.',
        '<b>λ</b> (−180° a +180°): dirección en que se movió el <b>bloque colgante</b> (techo) respecto del yacente (piso), medida sobre el plano desde el rumbo. Positivo hacia arriba, negativo hacia abajo.'])+
    p('En una falla vertical se toma como techo el bloque a la derecha del azimut; anota el rake coherente con ese azimut.')+
    '<table class="tu-tabla"><tr><th>λ</th><th>Falla</th></tr>'+
    [['0°','de rumbo sinistral'],['±180°','de rumbo dextral'],['+90°','inversa'],['−90°','normal'],['0° a +90°','inversa sinistral'],
     ['+90° a +180°','inversa dextral'],['0° a −90°','normal sinistral'],['−90° a −180°','normal dextral']]
     .map(([a,b])=>`<tr><td>${a}</td><td>${b}</td></tr>`).join('')+'</table>'+
    p('Ejemplos: <b>030/50/90</b> es una falla inversa pura; <b>030/50/−90</b>, normal pura; <b>000/90/180</b>, de rumbo dextral.')+
    p('Fuente: Aki y Richards (1980), <i>Quantitative Seismology</i>.')},
  {id:'rake',t:'Qué es el rake',h:()=>bloque({rake:50,estrias:false})+
    p('El <b>rake</b> es el ángulo, <b>medido dentro del plano de falla</b>, entre la dirección del rumbo y la línea de movimiento.')+
    ul(['<b>Rake:</b> se mide sobre el plano inclinado.',
        '<b>Plunge:</b> se mide en un plano vertical, desde la horizontal.',
        '<b>Trend:</b> es un azimut, visto en planta.'])+
    p('Se relacionan así: <b>sen(plunge) = |sen λ| · sen δ</b>. Una estría con rake 0° o 180° es horizontal; con ±90° corre por la línea de máxima pendiente y su plunge es igual al manteo.')+
    p('El <i>pitch</i> (cabeceo) es el ángulo de la línea dentro del plano medido desde la horizontal, de 0 a 90°, indicando hacia qué extremo del rumbo baja (p. ej., 40° S); a menudo se usa como sinónimo de rake. El rake de Aki &amp; Richards (−180° a +180°) agrega además el sentido de movimiento.')},
  {id:'practica',t:'Practica',h:()=>'<div class="tu-juego"></div>'}
];

function h(tag,attrs,...hijos){
  const e=document.createElement(tag);
  for(const k in attrs||{}){ if(k.startsWith('on')) e.addEventListener(k.slice(2),attrs[k]); else if(k==='html') e.innerHTML=attrs[k]; else e.setAttribute(k,attrs[k]); }
  hijos.forEach(c=>{ if(c!=null) e.append(c); });
  return e;
}

function practica(caja){
  const vista=h('div'), res=h('div',{class:'tu-res'}), campos=[['az','Azimut del rumbo',0,359,30],['dip','Manteo',5,90,50],['rake','Rake',-180,180,50]];
  const val={};
  const pintar=()=>{
    const l=lineaDeRake(val.az,val.dip,val.rake), tres=n=>String(Math.round(n)%360).padStart(3,'0');
    vista.innerHTML=bloque({az:val.az,dip:val.dip,rake:val.rake,flechaTecho:true,rotulos:false})+dial(val.rake);
    res.innerHTML=`<b>${tres(val.az)}/${val.dip}/${val.rake}</b> · falla ${nombreRake(val.rake)}<br>`+
      `Línea: trend ${tres(l.trend)}, plunge ${Math.round(l.plunge)}°`;
  };
  caja.append(h('p',{},'Mueve los controles y observa el movimiento del techo.'),res);
  campos.forEach(([k,nombre,min,max,ini])=>{
    val[k]=ini;
    const num=h('b',{},String(ini)+'°');
    const r=h('input',{type:'range',min,max,step:'1','data-k':k,oninput:()=>{ val[k]=Number(r.value); num.textContent=r.value+'°'; pintar(); }});
    r.value=ini;
    caja.append(h('label',{class:'tu-control'},h('span',{},nombre+': ',num),r));
  });
  caja.append(vista); pintar();
}

function abrir(id){
  let i=Math.max(0,PASOS.findIndex(x=>x.id===id));
  const titulo=h('h3',{}), cuerpo=h('div',{class:'modal-body ayuda-mod tu-cuerpo'}), cuenta=h('span',{class:'tu-cuenta'});
  const ov=h('div',{class:'modal ayuda-ov tutor',style:'display:flex'});
  const cerrar=()=>ov.remove();
  const ant=h('button',{type:'button',class:'btn sec tu-ant',onclick:()=>ir(i-1)},'← Anterior');
  const sig=h('button',{type:'button',class:'btn tu-sig',onclick:()=>i===PASOS.length-1?cerrar():ir(i+1)});
  function ir(n){
    i=n;
    titulo.textContent=PASOS[i].t;
    cuerpo.innerHTML=PASOS[i].h();
    const juego=cuerpo.querySelector('.tu-juego'); if(juego) practica(juego);
    cuenta.textContent=(i+1)+' / '+PASOS.length;
    ant.style.visibility=i?'visible':'hidden';
    sig.textContent=i===PASOS.length-1?'✓ Listo':'Siguiente →';
    cuerpo.scrollTop=0;
  }
  ov.addEventListener('click',e=>{ if(e.target===ov) cerrar(); });
  ov.append(h('div',{class:'modal-content',role:'dialog','aria-label':'Tutorial de medidas estructurales'},
    h('div',{class:'modal-header'},titulo,h('button',{type:'button',class:'modal-close','aria-label':'Cerrar',onclick:cerrar},'×')),
    cuerpo, h('div',{class:'tu-pie'},ant,cuenta,sig)));
  document.body.append(ov);
  ir(i);
}

window.TUTORIAL={abrir,pasos:PASOS,nombreRake};
})();

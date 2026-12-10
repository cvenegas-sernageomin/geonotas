// Diagramas de clasificación de rocas (CDC SERNAGEOMIN 2016), redibujados en SVG con calculadora.
// Un campo ternario se define por semiplanos homogéneos sobre las tres componentes (v·x >= 0):
// la MISMA definición dibuja el polígono (recortando el triángulo) y clasifica el punto, así la
// figura y el nombre no pueden contradecirse. Para agregar un diagrama: solo datos, más abajo.
// «Pág.» = página del PDF del CDC.
(function(){
'use strict';

// ---------- Semiplanos (i, j, k = 0 vértice superior, 1 izquierdo, 2 derecho; v en %) ----------
const vec=f=>[0,1,2].map(f);
const ge =(i,v)=>vec(k=>(k===i?1:0)-v/100);                 // x_i >= v % del total
const le =(i,v)=>ge(i,v).map(n=>-n);
const rge=(i,j,v)=>vec(k=>(k===i?1-v/100:k===j?-v/100:0));  // x_i/(x_i+x_j) >= v %
const rle=(i,j,v)=>rge(i,j,v).map(n=>-n);
const C=(n,c,extra)=>Object.assign({n:[].concat(n),c},extra||{});

// ---------- Datos ----------
const D=[];
const IV='CDC 2016, Vol. IV';

// QAP / FAP: bandas por Q (o F) y razón P/(A+P)
const banda=(qlo,qhi,plo,phi)=>[ge(0,qlo),le(0,qhi),rge(2,1,plo),rle(2,1,phi)];
const GAB=['Diorita','Gabro','Anortosita'];
const notaGab='Anortosita si M < 10 %. Con M ≥ 10 %: diorita si la plagioclasa es An0–50, gabro si es An50–100.';
const notaMz='Monzodiorita si la plagioclasa es An0–50; monzogabro si es An50–100.';
D.push({id:'qap',tipo:'Intrusiva',titulo:'QAP · plutónicas con cuarzo',ejes:['Q','A','P'],
  nombres:['Cuarzo','Feldespato alcalino','Plagioclasa'],
  uso:'Rocas faneríticas con menos de 90 % de minerales máficos (M). Estima Q, A y P; la app los recalcula a 100 %.',
  fuente:IV+', pág. 79, Fig. 1 (Streckeisen, 1976; Le Maitre et al., 2002)',
  marcas:[[90,'Q'],[60,'Q'],[20,'Q'],[5,'Q'],[10,'P'],[35,'P'],[65,'P'],[90,'P']],
  campos:[
    C('Cuarzolita',[ge(0,90)]),
    C('Granitoide cuarcífero',[ge(0,60),le(0,90)]),
    C('Granito de feldespato alcalino',banda(20,60,0,10)),
    C(['Sienogranito','Granito'],banda(20,60,10,35),{nota:'Subcampo del granito.'}),
    C(['Monzogranito','Granito'],banda(20,60,35,65),{nota:'Subcampo del granito.'}),
    C('Granodiorita',banda(20,60,65,90)),
    C('Tonalita',banda(20,60,90,100),{nota:'Si M < 10 %, en texto y leyenda puede llamarse trondhjemita o plagiogranito.'}),
    C('Sienita cuarcífera de feldespato alcalino',banda(5,20,0,10)),
    C('Sienita cuarcífera',banda(5,20,10,35)),
    C('Monzonita cuarcífera',banda(5,20,35,65)),
    C(['Monzodiorita cuarcífera','Monzogabro cuarcífero'],banda(5,20,65,90),{nota:notaMz}),
    C(GAB.map(n=>n+(n==='Gabro'?' cuarcífero':' cuarcífera')),banda(5,20,90,100),{nota:notaGab}),
    C('Sienita de feldespato alcalino',banda(0,5,0,10)),
    C('Sienita',banda(0,5,10,35)),
    C('Monzonita',banda(0,5,35,65)),
    C(['Monzodiorita','Monzogabro'],banda(0,5,65,90),{nota:notaMz}),
    C(GAB,banda(0,5,90,100),{nota:notaGab})
  ]});

const cf=' con feldespatoides';
D.push({id:'fap',tipo:'Intrusiva',titulo:'FAP · plutónicas con feldespatoides',ejes:['F','A','P'],invertido:true,
  nombres:['Feldespatoides','Feldespato alcalino','Plagioclasa'],
  uso:'Rocas faneríticas subsaturadas en sílice (con feldespatoides, sin cuarzo).',
  fuente:IV+', pág. 81, Fig. 2 (Streckeisen, 1976; Le Maitre et al., 2002)',
  marcas:[[10,'Q'],[60,'Q'],[10,'P'],[35,'P'],[65,'P'],[90,'P']],
  campos:[
    C('Foidolita',[ge(0,60)]),
    C('Sienita feldespatóidica',banda(10,60,0,10)),
    C('Monzosienita feldespatóidica',banda(10,60,10,50)),
    C(['Monzodiorita feldespatóidica','Monzogabro feldespatóidico'],banda(10,60,50,90),{nota:notaMz}),
    C(['Diorita feldespatóidica','Gabro feldespatóidico'],banda(10,60,90,100),{nota:'Diorita si la plagioclasa es An0–50; gabro si es An50–100.'}),
    C('Sienita de feldespato alcalino'+cf,banda(0,10,0,10)),
    C('Sienita'+cf,banda(0,10,10,35)),
    C('Monzonita'+cf,banda(0,10,35,65)),
    C(['Monzodiorita'+cf,'Monzogabro'+cf],banda(0,10,65,90),{nota:notaMz}),
    C(GAB.map(n=>n+cf),banda(0,10,90,100),{nota:notaGab})
  ]});

// Gábricas
const gabUso='Rocas con 10 a 90 % de máficos y plagioclasa cálcica (An50–100). Porcentajes modales de la roca.';
const gabFte=IV+', págs. 82–84, Fig. 3 (Streckeisen, 1976; Le Maitre et al., 2002)';
const bandaPl=[ge(0,10),le(0,90)];
D.push({id:'gab-ol',tipo:'Intrusiva',titulo:'Gábricas · Plag–Px–Ol',ejes:['Plag','Px','Ol'],
  nombres:['Plagioclasa','Piroxeno (opx + cpx)','Olivino'],uso:gabUso,fuente:gabFte,
  marcas:[[90,'Q'],[65,'Q'],[35,'Q'],[10,'Q']],
  campos:[
    C('Anortosita',[ge(0,90)]),
    C('Rocas ultramáficas ricas en plagioclasa',[le(0,10)],{nota:'Ver los diagramas de rocas ultramáficas.',ir:'um-opx'}),
    C(['Gabro','Gabronorita','Norita'],[...bandaPl,le(2,5)],{nota:'Define cuál con la proporción de ortopiroxeno y clinopiroxeno.',ir:'gab-px'}),
    C('Troctolita',[...bandaPl,le(1,5),ge(2,5)]),
    C(['Gabro de olivino','Gabronorita de olivino','Norita de olivino'],[...bandaPl,ge(1,5),ge(2,5)],{nota:'Define cuál con la proporción de ortopiroxeno y clinopiroxeno.',ir:'gab-px-ol'})
  ]});
D.push({id:'gab-hbl',tipo:'Intrusiva',titulo:'Gábricas · Plag–Px–Hbl',ejes:['Plag','Px','Hbl'],
  nombres:['Plagioclasa','Piroxeno (opx + cpx)','Hornblenda'],uso:gabUso,fuente:gabFte,
  marcas:[[90,'Q'],[65,'Q'],[35,'Q'],[10,'Q']],
  campos:[
    C('Anortosita',[ge(0,90)]),
    C('Piroxenita rica en plagioclasa',[le(0,10),le(2,5)]),
    C('Hornblendita rica en plagioclasa',[le(0,10),le(1,5)]),
    C('Piroxenita de hornblenda rica en plagioclasa',[le(0,10),ge(2,5),ge(1,5),rge(1,2,50)]),
    C('Hornblendita de piroxeno rica en plagioclasa',[le(0,10),ge(2,5),ge(1,5),rle(1,2,50)]),
    C(['Gabro','Gabronorita','Norita'],[...bandaPl,le(2,5)],{nota:'Define cuál con la proporción de ortopiroxeno y clinopiroxeno.',ir:'gab-px'}),
    C('Gabro de hornblenda',[...bandaPl,le(1,5),ge(2,5)]),
    C(['Gabro de hornblenda-piroxeno','Gabronorita de hornblenda-piroxeno','Norita de hornblenda-piroxeno'],
      [...bandaPl,ge(1,5),ge(2,5)],{nota:'Define cuál con la proporción de ortopiroxeno y clinopiroxeno.',ir:'gab-px-hbl'})
  ]});
// Subdivisión según Opx/Cpx: tres variantes de la misma geometría
[['gab-px','sin olivino ni hornblenda (< 5 %)',
    ['Norita','Gabro','Norita de clinopiroxeno','Gabro de ortopiroxeno','Gabronorita']],
 ['gab-px-ol','con más de 5 % de olivino',
    ['Norita de olivino','Gabro de olivino','Norita de olivino-clinopiroxeno','Gabro de olivino-ortopiroxeno','Gabronorita de olivino']],
 ['gab-px-hbl','con más de 5 % de hornblenda',
    ['Norita de hornblenda-ortopiroxeno','Gabro de hornblenda-clinopiroxeno','Norita de hornblenda-clinopiroxeno','Gabro de hornblenda-ortopiroxeno','Gabronorita de hornblenda']]
].forEach(([id,sub,n])=>D.push({id,tipo:'Intrusiva',titulo:'Gábricas · Plag–Opx–Cpx, '+sub,ejes:['Plag','Opx','Cpx'],
  nombres:['Plagioclasa','Ortopiroxeno','Clinopiroxeno'],uso:'Solo separa según ortopiroxeno y clinopiroxeno. Antes confirma en Plag–Px–Ol o Plag–Px–Hbl, con la roca total, que Plag esté entre 10 y 90 % y cuánto olivino u hornblenda hay: aquí los tres vértices se recalculan sin ellos. Gabronorita: opx y cpx en proporciones similares.',fuente:gabFte,
  marcas:[[90,'Q'],[10,'Q']],
  campos:[
    C('Anortosita',[ge(0,90)]),
    C('Rocas ultramáficas ricas en plagioclasa',[le(0,10)],{ir:'um-opx'}),
    C(n[0],[...bandaPl,le(2,5)]),
    C(n[1],[...bandaPl,le(1,5)]),
    C([n[2],n[4]],[...bandaPl,ge(1,5),ge(2,5),rge(1,2,50)],{nota:'Opx > cpx. Si son similares, gabronorita.'}),
    C([n[3],n[4]],[...bandaPl,ge(1,5),ge(2,5),rle(1,2,50)],{nota:'Cpx > opx. Si son similares, gabronorita.'})
  ]}));

// Ultramáficas (porcentajes recalculados sobre los máficos)
const umUso='Rocas con más de 90 % de máficos (menos de 10 % de plagioclasa). Porcentajes sobre el total de máficos.';
const umFte=IV+', págs. 85–86, Fig. 4 (Streckeisen, 1973; Le Maitre et al., 2002)';
const per=[ge(0,40),le(0,90)], pxn=[ge(0,5),le(0,40)];
D.push({id:'um-opx',tipo:'Intrusiva',titulo:'Ultramáficas · Ol–Opx–Cpx',ejes:['Ol','Opx','Cpx'],
  nombres:['Olivino','Ortopiroxeno','Clinopiroxeno'],uso:umUso+' Con menos de 5 % de hornblenda.',fuente:umFte,
  marcas:[[90,'Q'],[40,'Q']],
  campos:[
    C('Dunita',[ge(0,90)]),
    C('Harzburgita',[...per,le(2,5)]),
    C('Wehrlita',[...per,le(1,5)]),
    C('Lherzolita',[...per,ge(1,5),ge(2,5)]),
    C('Ortopiroxenita',[ge(1,90)]),
    C('Clinopiroxenita',[ge(2,90)]),
    C('Ortopiroxenita de olivino',[...pxn,le(2,5),le(1,90)]),
    C('Clinopiroxenita de olivino',[...pxn,le(1,5),le(2,90)]),
    C('Websterita de olivino',[...pxn,ge(1,5),ge(2,5)]),
    C('Websterita',[le(0,5),le(1,90),le(2,90)])
  ]});
const px40=[le(0,40),le(1,90),le(2,90)];
D.push({id:'um-hbl',tipo:'Intrusiva',titulo:'Ultramáficas · Ol–Px–Hbl',ejes:['Ol','Px','Hbl'],
  nombres:['Olivino','Piroxeno','Hornblenda'],uso:umUso,fuente:umFte,
  marcas:[[90,'Q'],[40,'Q']],
  campos:[
    C('Dunita',[ge(0,90)]),
    C('Peridotita de piroxeno',[...per,le(2,5)]),
    C('Peridotita de hornblenda',[...per,le(1,5)]),
    C('Peridotita de hornblenda-piroxeno',[...per,ge(1,5),ge(2,5)]),
    C('Piroxenita',[ge(1,90)]),
    C('Hornblendita',[ge(2,90)]),
    C('Piroxenita de olivino',[...pxn,le(2,5),le(1,90)]),
    C('Hornblendita de olivino',[...pxn,le(1,5),le(2,90)]),
    C('Piroxenita de hornblenda-olivino',[...pxn,ge(1,5),ge(2,5),rge(1,2,50)]),
    C('Hornblendita de piroxeno-olivino',[...pxn,ge(1,5),ge(2,5),rle(1,2,50)]),
    C('Piroxenita de hornblenda',[...px40,le(0,5),rge(1,2,50)]),
    C('Hornblendita de piroxeno',[...px40,le(0,5),rle(1,2,50)])
  ]});

// ---------- Volcánicas ----------
const LAVA=['Lava'], PIRO=['Rocas piroclásticas'];
const sub=(grupo,datos)=>D.push(Object.assign({sub:grupo},datos));
const P=(n,pts,extra)=>Object.assign({n:[].concat(n),pts},extra||{});
sub(LAVA,{id:'tas',tipo:'Volcánica',clase:'xy',titulo:'TAS · álcalis total vs. sílice',
  uso:'Lavas frescas, sin alteración ni metamorfismo, con análisis químico. Según IUGS (Le Maitre et al., 2002) los óxidos se recalculan a 100 % sin volátiles.',
  fuente:IV+', pág. 10, Fig. 1 (Le Bas et al., 1986; Le Maitre et al., 2002)',
  entradas:[['SiO2','SiO₂ %'],['Na2O','Na₂O %'],['K2O','K₂O %']],
  ejeX:{t:'SiO₂ %',min:37,max:77,marcas:[41,45,52,57,63,69,77]},
  ejeY:{t:'Na₂O + K₂O %',min:0,max:16,marcas:[1,3,5,7,9,11,13,15]},
  punto:v=>[v[0],v[1]+v[2]], detalle:v=>'SiO2 '+fmt(v[0])+' · Na2O+K2O '+fmt(v[1]+v[2]),
  extra:(v,f)=>{
    const sodico=v[1]-2>=v[2], t={'Traquibasalto':['Hawaiita','Traquibasalto potásico'],
      'Traquiandesita basáltica':['Mugearita','Shoshonita'],'Traquiandesita':['Benmoreita','Latita']}[f.n[0]];
    if(t) return [t[sodico?0:1]];
    if(f.n[0]==='Andesita') return [v[0]<=60?'Andesita intermedia':'Andesita silícea'];
    return [];
  },
  campos:[
    P('Picrobasalto',[[41,0],[41,3],[45,3],[45,0]],{nota:'Con MgO > 12 % se clasifica como roca de alto Mg.'}),
    P('Basalto',[[45,0],[45,5],[52,5],[52,0]]),
    P('Andesita basáltica',[[52,0],[52,5],[57,5.9],[57,0]]),
    P('Andesita',[[57,0],[57,5.9],[63,7],[63,0]]),
    P('Dacita',[[63,0],[63,7],[69,8],[77,0]]),
    P('Riolita',[[77,0],[69,8],[69,16],[80,16],[80,0]]),
    P(['Traquita','Traquidacita'],[[63,7],[57.6,11.7],[61,13.5],[64,16],[69,16],[69,8]],{nota:'Traquita con cuarzo normativo < 20 % del total félsico; traquidacita con > 20 %. Sobre 13,5 % de álcalis los límites de la figura están prolongados.'}),
    P('Fonolita',[[49,16],[52.5,14],[57.6,11.7],[61,13.5],[64,16]]),
    P('Tefrifonolita',[[48.4,11.5],[52.5,14],[57.6,11.7],[53,9.3]]),
    P('Fonotefrita',[[45,9.4],[48.4,11.5],[53,9.3],[49.4,7.3]]),
    P(['Tefrita','Basanita'],[[41,3],[41,7],[45,9.4],[49.4,7.3],[45,5],[45,3]],{nota:'Tefrita con olivino normativo < 10 %; basanita con > 10 % (según la Fig. 1; el texto de la pág. 14 los invierte).'}),
    P('Foidita',[[35,0],[35,16],[49,16],[52.5,14],[48.4,11.5],[45,9.4],[41,7],[41,0]]),
    P('Traquibasalto',[[45,5],[49.4,7.3],[52,5]]),
    P('Traquiandesita basáltica',[[52,5],[49.4,7.3],[53,9.3],[57,5.9]]),
    P('Traquiandesita',[[57,5.9],[53,9.3],[57.6,11.7],[63,7]])
  ]});

const L=Math.log10, coma=v=>String(v).replace('.',',');
sub(LAVA,{id:'zrti',tipo:'Volcánica',clase:'xy',titulo:'Zr/TiO₂ vs. Nb/Y · lavas alteradas',
  uso:'Lavas alteradas o con metamorfismo hasta facies de esquistos verdes (elementos inmóviles). Calcula cada razón con ambos elementos en la misma unidad: Zr/TiO₂ = Zr (ppm) / [TiO₂ (%) × 10 000]; Nb/Y en ppm. La figura del CDC no indica unidades. Límites digitalizados de la figura: son aproximados.',
  fuente:IV+', pág. 12, Fig. 3 (Pearce, 1996)',
  entradas:[['NbY','Nb/Y'],['ZrTi','Zr/TiO₂']],
  ejeX:{t:'Nb/Y',min:-2,max:2,marcas:[-2,-1,0,1,2],rot:v=>coma(10**v)},
  ejeY:{t:'Zr/TiO₂',min:-3,max:0,marcas:[-3,-2,-1,0],rot:v=>coma(10**v)},
  punto:v=>v[0]>0&&v[1]>0?[L(v[0]),L(v[1])]:null, detalle:v=>'Nb/Y '+coma(v[0])+' · Zr/TiO2 '+coma(v[1]),
  campos:[
    P('Basalto',[[-2,-3],[-2,-2.07],[-.12,-1.59],[-.12,-3]]),
    P('Traquibasalto',[[-.12,-3],[-.12,-1.59],[.5,-1.43],[.5,-3]]),
    P('Foidita',[[.5,-3],[.5,-1.43],[2,-1.05],[2,-3]]),
    P(['Andesita','Andesita basáltica'],[[-2,-2.07],[-2,-1.51],[-.12,-1.03],[-.12,-1.59]]),
    P('Traquiandesita',[[-.12,-1.59],[-.12,-1.03],[.5,-.87],[.5,-1.43]]),
    P('Tefrifonolita',[[.5,-1.43],[.5,-.87],[2,-.49],[2,-1.05]]),
    P(['Riolita','Dacita'],[[-2,-1.51],[-2,0],[-.87,0],[-.12,-.7],[-.12,-1.03]]),
    P('Riolita alcalina',[[-.87,0],[-.12,-.7],[.5,0]]),
    P('Traquita',[[-.12,-1.03],[-.12,-.7],[.5,0],[.5,-.87]]),
    P('Fonolita',[[.5,-.87],[.5,0],[2,0],[2,-.49]])
  ]});

sub(LAVA,{id:'altomg',tipo:'Volcánica',clase:'tabla',titulo:'Volcánicas de alto Mg',
  uso:'Se clasifican aparte del TAS porque requieren MgO y TiO₂.',
  fuente:IV+', pág. 13, Fig. 4 (Le Bas, 2000; Le Maitre et al., 2002)',
  filas:[
    {cond:'SiO₂ > 52 %, MgO > 8 % y TiO₂ < 0,5 %',n:['Boninita']},
    {cond:'SiO₂ 30–52 %, con MgO 12–18 % y Na₂O+K₂O < 3 %, o MgO > 18 % y Na₂O+K₂O 2–3 %',n:['Picrita']},
    {cond:'SiO₂ 30–52 %, MgO > 18 %, Na₂O+K₂O < 2 % y TiO₂ < 1 %',n:['Komatiita']},
    {cond:'SiO₂ 30–52 %, MgO > 18 %, Na₂O+K₂O < 2 % y TiO₂ > 1 %',n:['Meimechita']}
  ]});

// Piroclásticas por tamaño: bloques/bombas (>64 mm), lapilli (2–64 mm), ceniza (<2 mm)
const piro=(id,titulo,fig,pag,n)=>{
  const lap=[1,2,50], cen=[2,1,50];
  sub(PIRO,{id,tipo:'Volcánica',titulo,ejes:['Bl','Lp','Cz'],nombres:['Bloques y bombas','Lapilli','Ceniza'],
    uso:'Porcentaje en volumen. Bloques: angulosos; bombas: formas fluidas. Bloques y bombas > 64 mm, lapilli 2–64 mm, ceniza < 2 mm.',
    fuente:IV+', pág. '+pag+', Fig. '+fig+' (Le Maitre et al., 2002; '+(fig==='6'?'Gillespie y Styles, 1999; ':'')+'Schmid, 1981)',
    marcas:[[75,'Q'],[50,'Q'],[25,'Q'],[50,'P']],
    campos:[
      C(n[0],[ge(0,75)]),
      C(n[1],[ge(0,50),le(0,75),rge(...lap)]), C(n[2],[ge(0,50),le(0,75),rge(...cen)]),
      C(n[3],[ge(0,25),le(0,50),rge(...lap)]), C(n[4],[ge(0,25),le(0,50),rge(...cen)]),
      C(n[5],[le(0,25),ge(1,75)]), C(n[6],[le(0,25),le(1,75),rge(...lap)]),
      C(n[7],[le(0,25),le(2,75),rge(...cen)]), C(n[8],[le(0,25),ge(2,75)])
    ]});
};
piro('piro-roca','Rocas piroclásticas · tamaño','7',21,[['Brecha piroclástica','Aglomerado'],
  ['Brecha tobácea de bloques y lapilli','Aglomerado tobáceo de bombas y lapilli'],['Brecha tobácea de bloques y ceniza','Aglomerado tobáceo de bombas y ceniza'],
  ['Toba brechosa de lapilli y bloques','Toba aglomerádica de lapilli y bombas'],['Toba brechosa de ceniza y bloques','Toba aglomerádica de ceniza y bombas'],
  'Toba de lapilli','Toba de lapilli y ceniza','Toba de ceniza y lapilli','Toba de ceniza']);
piro('tefra','Tefras (sin litificar) · tamaño','6',19,[['Tefra de bloques','Tefra de bombas'],
  ['Tefra de bloques y lapilli','Tefra de bombas y lapilli'],['Tefra de bloques y ceniza','Tefra de bombas y ceniza'],
  ['Tefra de lapilli y bloques','Tefra de lapilli y bombas'],['Tefra de ceniza y bloques','Tefra de ceniza y bombas'],
  'Lapilli','Tefra de lapilli y ceniza','Tefra de ceniza y lapilli','Ceniza']);
const may=(i,j)=>vec(k=>k===i?1:k===j?-1:0);   // x_i >= x_j
sub(PIRO,{id:'vcl',tipo:'Volcánica',titulo:'Tobas, lapilli y ceniza · vítrea, cristalina o lítica',ejes:['Vd','Cr','Li'],
  nombres:['Vidrio, pómez y escoria','Cristales','Fragmentos de roca'],
  uso:'Calificativo según el componente predominante (toba, lapilli o ceniza).',
  fuente:IV+', pág. 23, Fig. 8 (Schmid, 1981)',
  campos:[C(['Vítrea','Pumícea','Escoriácea'],[may(0,1),may(0,2)]), C('Cristalina',[may(1,0),may(1,2)]), C('Lítica',[may(2,0),may(2,1)])]});

// ---------- Sedimentarias ----------
const III='CDC 2016, Vol. III';
const SIL=['Siliciclástico','Volcanosedimentario','Mixto'];
const masc=s=>s.replace(/osa\b/g,'oso');
const gv=a=>a?['Grava '+a,'Conglomerado '+masc(a),'Brecha '+a+' sedimentaria']:['Grava','Conglomerado','Brecha sedimentaria'];
const ar=a=>['Arena'+(a?' '+a:''),'Arenisca'+(a?' '+a:'')];
const fg=a=>['Fango'+(a?' '+masc(a):''),'Fangolita'+(a?' '+a:''),'Lutita'+(a?' '+a:'')];
const li=a=>['Limo'+(a?' '+masc(a):''),'Limolita'+(a?' '+a:'')];
const ac=a=>['Arcilla'+(a?' '+a:''),'Arcillolita'+(a?' '+a:'')];
const unir=(...l)=>[].concat(...l);
// traza = 0,01 % de grava
const tr=ge(0,.01), noTr=le(0,.01);
const af=(lo,hi)=>[rge(2,1,lo),rle(2,1,hi)];   // % de arena en arena + fango
const notaMega='Se usa «megaclástico» en lugar de grava o conglomerado si grava + megaclastos (> 4,1 m) superan 30 % en volumen y los megaclastos son más que la grava (Vol. III, pág. 24).';
sub(SIL,{id:'gfa',tipo:'Sedimentaria',titulo:'Siliciclásticas · grava–arena–fango',ejes:['G','F','A'],
  nombres:['Grava (> 2 mm)','Fango (< 0,0625 mm)','Arena (0,0625–2 mm)'],
  uso:'Primer paso para depósitos y rocas siliciclásticas. Fango = limo + arcilla. El eje de grava no está a escala (como en la figura del CDC). En depósitos volcanosedimentarios agrega «volcanosedimentario/a» al nombre (Vol. III, Tabla 3).',
  fuente:III+', pág. 21, Fig. 1 y Tabla 2 (modificada de Folk, 1980)',
  marcas:[[80,'Q'],[30,'Q'],[5,'Q'],[.01,'Q'],[10,'P'],[50,'P'],[90,'P']],
  escala:[[0,0],[.0001,.09],[.05,.19],[.3,.42],[.8,.8],[1,1]],
  campos:[
    C(gv(),[ge(0,80)],{nota:notaMega}),
    C(unir(gv('fangosa'),gv('limosa'),gv('arcillosa')),[ge(0,30),le(0,80),rle(2,1,50)],{nota:notaMega,ir:'asl-g30'}),
    C(unir(gv('arenosa y fangosa'),gv('arenosa y limosa'),gv('arenosa y arcillosa')),[ge(0,30),le(0,80),...af(50,90)],{nota:notaMega,ir:'asl-g30'}),
    C(gv('arenosa'),[ge(0,30),le(0,80),rge(2,1,90)],{nota:notaMega}),
    C(fg('gravosa'),[ge(0,5),le(0,30),rle(2,1,50)],{ir:'asl-g5'}),
    C(unir(ar('fangosa y gravosa'),ar('limosa y gravosa'),ar('arcillosa y gravosa')),[ge(0,5),le(0,30),...af(50,90)],{ir:'asl-g5'}),
    C(ar('gravosa'),[ge(0,5),le(0,30),rge(2,1,90)]),
    C(fg('ligeramente gravosa'),[tr,le(0,5),rle(2,1,10)],{ir:'asl-lg'}),
    C(fg('arenosa y ligeramente gravosa'),[tr,le(0,5),...af(10,50)],{ir:'asl-lg'}),
    C(unir(ar('fangosa y ligeramente gravosa'),ar('limosa y ligeramente gravosa'),ar('arcillosa y ligeramente gravosa')),[tr,le(0,5),...af(50,90)],{ir:'asl-lg'}),
    C(ar('ligeramente gravosa'),[tr,le(0,5),rge(2,1,90)]),
    C(fg(),[noTr,rle(2,1,10)],{ir:'asl'}),
    C(fg('arenosa'),[noTr,...af(10,50)],{ir:'asl'}),
    C(unir(ar('fangosa'),ar('limosa'),ar('arcillosa')),[noTr,...af(50,90)],{ir:'asl'}),
    C(ar(),[noTr,rge(2,1,90)])
  ]});
const are=(lo,hi)=>[ge(0,lo),le(0,hi)], lr=(lo,hi)=>[rge(2,1,lo),rle(2,1,hi)];   // % de arena; % de limo en limo + arcilla
const aslBase={tipo:'Sedimentaria',ejes:['A','Ar','L'],nombres:['Arena (0,0625–2 mm)','Arcilla (< 0,004 mm)','Limo (0,004–0,0625 mm)'],
  fuente:III+', pág. 21, Fig. 1 y Tabla 2 (modificada de Folk, 1980)'};
sub(SIL,Object.assign({id:'asl',titulo:'Arena–limo–arcilla · sin grava',
  uso:'Matriz recalculada a 100 % sin la grava. Sin grava o con menos de traza (0,01 %).',
  marcas:[[90,'Q'],[50,'Q'],[10,'Q'],[25,'P'],[50,'P'],[75,'P']],
  campos:[
    C(ar(),[ge(0,90)]),
    C(ar('arcillosa'),[...are(50,90),...lr(0,50)]), C(ar('limosa'),[...are(50,90),...lr(50,100)]),
    C(ac('arenosa'),[...are(10,50),...lr(0,25)]), C(ac('arenosa y limosa'),[...are(10,50),...lr(25,50)]),
    C(li('arenosa y arcillosa'),[...are(10,50),...lr(50,75)]), C(li('arenosa'),[...are(10,50),...lr(75,100)]),
    C(ac(),[le(0,10),...lr(0,25)]), C(ac('limosa'),[le(0,10),...lr(25,50)]), C(li('arcillosa'),[le(0,10),...lr(50,75)]), C(li(),[le(0,10),...lr(75,100)])
  ]},aslBase));
sub(SIL,Object.assign({id:'asl-lg',titulo:'Arena–limo–arcilla · ligeramente gravosos (traza a 5 % de grava)',
  uso:'Matriz recalculada a 100 % sin la grava.',
  marcas:[[90,'Q'],[50,'Q'],[10,'Q'],[25,'P'],[50,'P'],[75,'P']],
  campos:[
    C(ar('ligeramente gravosa'),[ge(0,90)]),
    C(ar('arcillosa y ligeramente gravosa'),[...are(50,90),...lr(0,50)]), C(ar('limosa y ligeramente gravosa'),[...are(50,90),...lr(50,100)]),
    C(ac('arenosa y ligeramente gravosa'),[...are(10,50),...lr(0,25)]), C(ac('arenosa, limosa y ligeramente gravosa'),[...are(10,50),...lr(25,50)]),
    C(li('arenosa, arcillosa y ligeramente gravosa'),[...are(10,50),...lr(50,75)]), C(li('arenosa y ligeramente gravosa'),[...are(10,50),...lr(75,100)]),
    C(ac('ligeramente gravosa'),[le(0,10),...lr(0,25)]), C(ac('limosa y ligeramente gravosa'),[le(0,10),...lr(25,50)]), C(li('arcillosa y ligeramente gravosa'),[le(0,10),...lr(50,75)]), C(li('ligeramente gravosa'),[le(0,10),...lr(75,100)])
  ]},aslBase));
sub(SIL,Object.assign({id:'asl-g5',titulo:'Arena–limo–arcilla · 5 a 30 % de grava',uso:'Matriz recalculada a 100 % sin la grava.',
  marcas:[[90,'Q'],[50,'Q'],[25,'P'],[50,'P'],[75,'P']],
  campos:[
    C(ar('gravosa'),[ge(0,90)]),
    C(ar('arcillosa y gravosa'),[...are(50,90),...lr(0,50)]), C(ar('limosa y gravosa'),[...are(50,90),...lr(50,100)]),
    C(ac('gravosa'),[le(0,50),...lr(0,25)]), C(ac('limosa y gravosa'),[le(0,50),...lr(25,50)]),
    C(li('arcillosa y gravosa'),[le(0,50),...lr(50,75)]), C(li('gravosa'),[le(0,50),...lr(75,100)])
  ]},aslBase));
sub(SIL,Object.assign({id:'asl-g30',titulo:'Arena–limo–arcilla · 30 a 80 % de grava',uso:'Matriz recalculada a 100 % sin la grava.',
  marcas:[[90,'Q'],[50,'Q'],[50,'P']],
  campos:[
    C(gv('arenosa'),[ge(0,90)]),
    C(gv('arenosa y arcillosa'),[...are(50,90),...lr(0,50)]), C(gv('arenosa y limosa'),[...are(50,90),...lr(50,100)]),
    C(gv('arcillosa'),[le(0,50),...lr(0,50)]), C(gv('limosa'),[le(0,50),...lr(50,100)])
  ]},aslBase));

const CC={campo:'COMPOSICION_CLASTICA',tipo:'Sedimentaria'};
sub(SIL,Object.assign({id:'qfl',titulo:'Areniscas y limolitas · cuarzo–feldespato–líticos',ejes:['Q','F','L'],
  nombres:['Cuarzo','Feldespatos','Líticos'],uso:'Calificativo composicional de depósitos arenosos y limosos.',
  fuente:III+', pág. 48, Fig. 3A (Folk et al., 1970)',marcas:[[95,'Q'],[75,'Q'],[25,'P'],[50,'P'],[75,'P']],
  campos:[
    C('Cuarcífera',[ge(0,95)]),
    C('Subarcósica',[ge(0,75),le(0,95),rle(2,1,50)]), C('Sublítica',[ge(0,75),le(0,95),rge(2,1,50)]),
    C('Arcósica',[le(0,75),...lr(0,25)]), C('Arcósica y lítica',[le(0,75),...lr(25,50)]),
    C('Lítica y feldespática',[le(0,75),...lr(50,75)]), C('Lítica',[le(0,75),...lr(75,100)],{ir:'liticos'})
  ]},CC));
sub(SIL,Object.assign({id:'liticos',titulo:'Areniscas líticas · tipo de líticos',ejes:['Ls','Li','Lm'],
  nombres:['Líticos sedimentarios','Líticos ígneos','Líticos metamórficos'],uso:'Subdivide las arenas y limos líticos.',
  fuente:III+', pág. 48, Fig. 3B (modificada de Folk et al., 1970)',
  campos:[
    C(['Sedimentolítica','Chertlítica','Arenolítica','Fangolítica','Calcilítica'],[ge(0,50)],{nota:'Calcilítica: líticos calcáreos > 50 % de los líticos, sin superar 50 % de la roca.'}),
    C(['Igneolítica','Volcanolítica','Plutonolítica'],[ge(1,50)]),
    C('Filolítica',[ge(2,50)]),
    C('Lítica',[le(0,50),le(1,50),le(2,50)])
  ]},CC));
const mon=a=>['Monomíctica '+a,'Oligomíctica '+a,'Polimíctica '+a];
const notaMon='Monomíctica: clastos de una litología; oligomíctica: 2 o 3; polimíctica: 4 o más.';
const notaPoli={nota:'La figura rotula «polimíctica» estos campos; con 2 o 3 litologías de clastos el término estricto es «oligomíctica».'};
sub(SIL,Object.assign({id:'gravas',titulo:'Gravas y conglomerados · composición de clastos',ejes:['Ls','Li','Lm'],
  nombres:['Líticos sedimentarios','Líticos ígneos','Líticos metamórficos'],uso:notaMon,
  fuente:III+', pág. 48, Fig. 4 (modificada de Folk et al., 1970; Stow, 2005; Boggs, 2009)',marcas:[[95,'Q']],
  campos:[
    C(mon('sedimentolítica'),[ge(0,95)],{nota:notaMon}),
    C(mon('volcanolítica').concat(mon('plutonolítica')),[ge(1,95)],{nota:notaMon}),
    C(mon('filolítica'),[ge(2,95)],{nota:notaMon}),
    C('Polimíctica sedimentolítica',[ge(0,50),le(0,95)],notaPoli),
    C(['Polimíctica volcanolítica','Polimíctica plutonolítica'],[ge(1,50),le(1,95)],notaPoli),
    C('Polimíctica filolítica',[ge(2,50),le(2,95)],notaPoli),
    C('Polimíctica',[le(0,50),le(1,50),le(2,50)],notaPoli)
  ]},CC));

// Carbonatos y fosfatos: misma geometría (límite de 10 % y razón 1:1)
const clast=(grupo,pre,titulo,fte,ejes1,nom1,n1,ejes2,nom2,n2)=>{
  sub(grupo,{id:pre+'1',tipo:'Sedimentaria',titulo:titulo+' · grava–arena–fango',ejes:ejes1,nombres:nom1,fuente:fte,
    uso:'Depósitos y rocas clásticas. Primero el tamaño; después el soporte y la matriz.',marcas:[[10,'Q'],[10,'P']],
    campos:[C(n1[0],[ge(0,10)]), C(n1[1],[le(0,10),ge(2,10)]), C(n1[2],[le(0,10),le(2,10)],{ir:pre+'2'})]});
  sub(grupo,{id:pre+'2',tipo:'Sedimentaria',titulo:titulo+' · arena–micrita–limo',ejes:ejes2,nombres:nom2,fuente:fte,
    uso:'Depósitos con menos de 10 % de grava.',marcas:[[10,'Q'],[50,'P']],
    campos:[C(n2[0],[ge(0,10)]), C(n2[1],[le(0,10),rle(2,1,50)]), C(n2[2],[le(0,10),rge(2,1,50)])]});
};
clast(['Carbonato'],'carb','Carbonatos',III+', pág. 33, Fig. 4',
  ['Cg','Cf','Ca'],['Calcigrava (> 2 mm)','Calcifango (< 0,0625 mm)','Calcarena (0,0625–2 mm)'],
  [['Calcirudita','Calcigrava'],['Calcarenita','Calcarena'],['Calcifangolita','Calcifango']],
  ['Ca','Mi','Cl'],['Calcarena (0,0625–2 mm)','Micrita (< 0,004 mm)','Calcilimo (0,004–0,0625 mm)'],
  [['Calcarenita','Calcarena'],['Micrita','Sedimento de micrita'],['Calcilimolita','Calcilimo']]);
sub(['Carbonato'],{id:'dunham',tipo:'Sedimentaria',clase:'tabla',titulo:'Calizas · Dunham y Embry–Klovan',
  uso:'Autóctonas (unidas orgánicamente al acumularse) y alóctonas (según tamaño, soporte y matriz).',
  fuente:III+', págs. 31–32, Tabla 5 (Dunham, 1962; Embry y Klovan, 1971, modificada)',
  filas:[
    {cond:'Autóctona: organismos que construyen una estructura rígida',n:['Framestone']},
    {cond:'Autóctona: organismos que incrustan y unen el sedimento',n:['Bindstone']},
    {cond:'Autóctona: organismos que frenan el movimiento del agua',n:['Bafflestone']},
    {cond:'Autóctona: cemento micrítico producido por microbios',n:['Biocementstone']},
    {cond:'Autóctona sin distinguir el modo de unión',n:['Boundstone']},
    {cond:'Grava > 10 %, grano-soportada',n:['Rudstone','Sedimento de rudstone']},
    {cond:'Grava > 10 %, matriz-soportada',n:['Floatstone','Sedimento de floatstone']},
    {cond:'Grava < 10 %, granos > 0,03 mm sobre 10 %, grano-soportada, sin calcifango',n:['Grainstone','Sedimento de grainstone']},
    {cond:'Grava < 10 %, granos > 0,03 mm sobre 10 %, grano-soportada, con calcifango',n:['Packstone','Sedimento de packstone']},
    {cond:'Grava < 10 %, granos > 0,03 mm sobre 10 %, matriz-soportada',n:['Wackestone','Sedimento de wackestone']},
    {cond:'Grava < 10 %, granos > 0,03 mm bajo 10 %, matriz-soportada',n:['Calcilimolita','Micrita']}
  ]});
clast(['Fosfato'],'fosf','Fosfatos',III+', pág. 39, Fig. 6 (Cook y Shergold, 1986; Trappe, 2001)',
  ['Gf','Ff','Af'],['Grava de fosfato (> 2 mm)','Fango de fosfato (< 0,0625 mm)','Arena de fosfato (0,0625–2 mm)'],
  [['Fosforudita','Grava de fosfato'],['Fosfoarenita','Arena de fosfato'],['Fosfofangolita','Fango de fosfato']],
  ['Af','Mf','Lf'],['Arena de fosfato (0,0625–2 mm)','Microsforita (< 0,004 mm)','Limo de fosfato (0,004–0,0625 mm)'],
  [['Fosfoarenita','Arena de fosfato'],['Microsforita','Sedimento de microsforita'],['Fosfolimolita','Limo de fosfato']]);

// ---------- Metamórficas ----------
const metaUso='Rocas de protolito sedimentario (composición modal).';
const metaF=p=>IV+', pág. '+p+' (Robertson, 1999)';
D.push({id:'meta1',tipo:'Metamórfica',titulo:'Metasedimentarias · menos de 10 % de carbonatos',ejes:['Q','Fd','Fi'],
  nombres:['Cuarzo','Feldespato','Filosilicatos, aluminosilicatos y otros'],uso:metaUso+' Con menos de 10 % de carbonatos y minerales calcosilicatados.',
  fuente:metaF(156)+', Fig. 1',marcas:[[80,'Q'],[20,'P'],[40,'P']],
  campos:[C('Cuarcita',[ge(0,80)],{nota:'El texto del CDC la llama «cuarcita metamórfica».'}), C('Metasamita',[le(0,80),le(2,20)]), C('Metasemipelita',[le(0,80),ge(2,20),le(2,40)]), C('Metapelita',[le(0,80),ge(2,40)])]});
const f10=[ge(0,10),le(0,50)];
D.push({id:'meta2',tipo:'Metamórfica',titulo:'Metasedimentarias calcáreas · 10 a 50 % de carbonatos',ejes:['Cb','QF','Fi'],
  nombres:['Carbonatos y calcosilicatados','Cuarzo y feldespato','Filosilicatos, aluminosilicatos y otros'],uso:metaUso,
  fuente:metaF(157)+', Fig. 2',marcas:[[50,'Q'],[10,'Q'],[20,'P'],[40,'P']],
  campos:[C('Con 50 % o más de carbonatos',[ge(0,50)],{ir:'meta3',sinUso:true}), C('Con menos de 10 % de carbonatos',[le(0,10)],{ir:'meta1',sinUso:true}),
    C('Metasamita calcárea',[...f10,rle(2,1,20)]), C('Metasemipelita calcárea',[...f10,rge(2,1,20),rle(2,1,40)]), C('Metapelita calcárea',[...f10,rge(2,1,40)])]});
D.push({id:'meta3',tipo:'Metamórfica',titulo:'Carbonáticas y calcosilicatadas · 50 % o más',ejes:['Cb','Si','Cs'],
  nombres:['Carbonatos','Cuarzo, feldespato, filosilicatos y otros','Minerales calcosilicatados'],uso:metaUso,
  fuente:metaF(157)+', Fig. 3',marcas:[[95,'Q'],[50,'Q'],[50,'P']],
  campos:[C('Mármol',[ge(0,95)]), C('Con 50 % o más de silicatos',[ge(1,50)],{ir:'meta2',sinUso:true}),
    C('Roca metacarbonatada',[le(0,95),le(1,50),may(0,2)]),
    C('Roca calcosilicatada',[le(0,95),le(1,50),may(2,0)],{nota:'Paranfibolita si el anfíbol es > 50 % de los minerales calcosilicatados.'})]});

// ---------- Tectónicas ----------
const V5='CDC 2016, Vol. V';
D.push({id:'fragil',tipo:'Tectónica',clase:'tabla',titulo:'Rocas de cizalle frágil (cataclasitas)',
  uso:'Según cohesión, proporción de matriz (< 0,1 mm) y tamaño de los fragmentos.',
  fuente:V5+', pág. 71 (modificada de Sibson, 1977; Brodie et al., 2007; Twiss y Moores, 2007)',
  filas:[
    {cond:'No cohesiva · matriz < 50 % · fragmentos > 500 mm',n:['Megabrecha no cohesiva de falla']},
    {cond:'No cohesiva · matriz < 50 % · fragmentos 1–500 mm',n:['Brecha no cohesiva de falla']},
    {cond:'No cohesiva · matriz < 50 % · fragmentos 0,1–1 mm',n:['Microbrecha no cohesiva de falla']},
    {cond:'No cohesiva · matriz 50–90 %',n:['Mesocataclasita no cohesiva']},
    {cond:'No cohesiva · matriz > 90 %',n:['Salbanda de falla']},
    {cond:'Cohesiva · matriz < 50 % · fragmentos > 500 mm',n:['Megabrecha cohesiva de falla']},
    {cond:'Cohesiva · matriz < 50 % · fragmentos 1–500 mm',n:['Brecha cohesiva de falla']},
    {cond:'Cohesiva · matriz < 50 % · fragmentos 0,1–1 mm',n:['Microbrecha cohesiva de falla']},
    {cond:'Cohesiva · matriz 50–90 %',n:['Mesocataclasita cohesiva']},
    {cond:'Cohesiva · matriz > 90 %',n:['Ultracataclasita cohesiva']},
    {cond:'Cohesiva · compuesta de material vítreo',n:['Pseudotaquilita']}
  ]});
D.push({id:'ductil',tipo:'Tectónica',clase:'tabla',titulo:'Rocas de cizalle dúctil (milonitas)',
  uso:'Según la proporción de matriz (reducción del tamaño de grano).',
  fuente:V5+', pág. 72 (Sibson, 1977; Brodie et al., 2007)',
  filas:[
    {cond:'Matriz < 50 %',n:['Protomilonita']},{cond:'Matriz 50–90 %',n:['Mesomilonita']},{cond:'Matriz > 90 %',n:['Ultramilonita']},
    {cond:'Porfiroclastos gruesos y conspicuos',n:['Milonita de augen']},
    {cond:'Crecimiento del grano durante o después de la deformación',n:['Blastomilonita']},
    {cond:'Rica en filosilicatos, de aspecto similar a una filita',n:['Filonita']}
  ]});

// ---------- Geometría ----------
const porId=id=>D.find(d=>d.id===id);
const dot=(v,x)=>v[0]*x[0]+v[1]*x[1]+v[2]*x[2];
// recorta un polígono (en coordenadas ternarias) por el semiplano v·x >= 0
function recortar(pol,v){
  const out=[];
  pol.forEach((a,i)=>{
    const b=pol[(i+1)%pol.length], fa=dot(v,a), fb=dot(v,b);
    if(fa>=-1e-12) out.push(a);
    if((fa>1e-12&&fb<-1e-12)||(fa<-1e-12&&fb>1e-12)){ const t=fa/(fa-fb); out.push(a.map((q,k)=>q+t*(b[k]-q))); }
  });
  return out;
}
const poligono=campo=>campo.c.reduce(recortar,[[1,0,0],[0,1,0],[0,0,1]]);
// Campos que contienen el punto (fracciones que suman 1). Más de uno = el punto está en un límite.
const campoEn=(d,x)=>d.campos.filter(f=>f.c.every(v=>dot(v,x)>=-1e-9));
// punto dentro de un polígono X-Y, contando el borde
function dentro(p,pts){
  let adentro=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const a=pts[i], b=pts[j], dx=b[0]-a[0], dy=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)<1e-6) return true;
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<a[0]+(p[1]-a[1])/dy*dx) adentro=!adentro;
  }
  return adentro;
}
function clasificar(id,valores){
  const d=porId(id);
  if(d.clase==='xy'){
    const p=valores.every(n=>n>=0)&&d.punto(valores);
    if(!p) return null;
    const hit=d.campos.filter(f=>dentro(p,f.pts));
    return hit.length?{p,campo:hit[0],limite:hit.slice(1),extra:d.extra?d.extra(valores,hit[0]):[]}:null;
  }
  const s=valores.reduce((a,b)=>a+b,0);
  if(!(s>0)||valores.some(n=>!(n>=0))) return null;
  const x=valores.map(n=>n/s), hit=campoEn(d,x);
  return {x,campo:hit[0],limite:hit.slice(1)};
}

// ---------- Dibujo ----------
const W=340, LADO=272, ALTO=LADO*Math.sqrt(3)/2, MX=(W-LADO)/2, MY=22;
// escala por tramos del eje superior (solo dibujo): conserva las razones entre los otros dos vértices
function tramo(pares,v,de,a){
  for(let i=1;i<pares.length;i++){ const p=pares[i-1], q=pares[i];
    if(v<=q[de]||i===pares.length-1) return p[a]+(v-p[de])/(q[de]-p[de])*(q[a]-p[a]); }
}
function reescalar(d,x,de,a){
  if(!d.escala||x[0]>=1) return x;
  const t=tramo(d.escala,x[0],de,a), k=(1-t)/(1-x[0]);
  return [t,x[1]*k,x[2]*k];
}
function aXY(d,x){
  const [t,l,r]=reescalar(d,x,0,1);
  const px=MX+LADO*(r+t/2), py=d.invertido ? MY+ALTO*t : MY+ALTO*(1-t);
  return [px,py];
}
function deXY(d,px,py){
  const t=d.invertido ? (py-MY)/ALTO : 1-(py-MY)/ALTO;
  const r=(px-MX)/LADO-t/2;
  return reescalar(d,[t,1-t-r,r],1,0);
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const COLORES=['#8fbf9f','#d9c37f','#9fc3d9','#d9a38f','#b7a9d4','#c9d98f','#e0b3c4','#a9d4cc'];
// ancho horizontal disponible dentro del polígono a la altura cy
function cuerda(pts,cy){
  const xs=[];
  pts.forEach((a,i)=>{ const b=pts[(i+1)%pts.length];
    if((a[1]>cy)!==(b[1]>cy)) xs.push(a[0]+(cy-a[1])/(b[1]-a[1])*(b[0]-a[0])); });
  return xs.length<2?0:Math.max(...xs)-Math.min(...xs);
}
function centro(pts){
  let a=0,cx=0,cy=0;
  pts.forEach((p,i)=>{ const q=pts[(i+1)%pts.length], f=p[0]*q[1]-q[0]*p[1]; a+=f; cx+=(p[0]+q[0])*f; cy+=(p[1]+q[1])*f; });
  return [cx/(3*a),cy/(3*a)];
}
// parte un nombre en líneas de a lo más n caracteres
function lineas(s,n){
  const out=[''];
  s.split(' ').forEach(p=>{ const u=out[out.length-1];
    if(!u) out[out.length-1]=p; else if((u+' '+p).length<=n) out[out.length-1]=u+' '+p; else out.push(p); });
  return out;
}
function rotulo(nombre,num,pts){
  const [cx,cy]=centro(pts), ys=pts.map(p=>p[1]), h=Math.max(...ys)-Math.min(...ys);
  for(const n of [14,10]){
    const L=lineas(nombre.toLowerCase(),n), w=Math.max(...L.map(s=>s.length))*4.7;
    const cabe=[-1,0,1].every(k=>cuerda(pts,cy+k*L.length*4.5)>w) && h>L.length*10+6;
    if(cabe) return L.map((s,i)=>`<text x="${cx.toFixed(1)}" y="${(cy+(i-(L.length-1)/2)*10+3).toFixed(1)}" class="cl-nom">${esc(s)}</text>`).join('');
  }
  return `<text x="${cx.toFixed(1)}" y="${(cy+3.5).toFixed(1)}" class="cl-num">${num}</text>`;
}
function svgTernario(d){
  const H=ALTO+MY+30;
  let s=`<svg class="cl-svg" viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="${esc(d.titulo)}">`, txt='';
  d.campos.forEach((f,i)=>{
    const pts=poligono(f).map(x=>aXY(d,x));
    s+=`<polygon class="cl-campo" data-i="${i}" fill="${COLORES[i%COLORES.length]}" points="${pts.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')}"/>`;
    txt+=rotulo(f.n.length>1 && f.n[0].length<9 ? f.n.join(' / ') : f.n[0], i+1, pts);
  });
  // marcas de los límites: 'Q' = % del vértice superior (a ambos lados); 'P' = razón sobre la base
  (d.marcas||[]).forEach(([v,eje])=>{
    const t=v/100;
    if(eje==='Q'){
      const a=aXY(d,[t,1-t,0]), b=aXY(d,[t,0,1-t]);
      txt+=`<text x="${a[0]-4}" y="${a[1]+3}" class="cl-marca" text-anchor="end">${fmt2(v)}</text><text x="${b[0]+4}" y="${b[1]+3}" class="cl-marca" text-anchor="start">${fmt2(v)}</text>`;
    } else {
      const p=aXY(d,[0,1-t,t]);
      txt+=`<text x="${p[0]}" y="${p[1]+(d.invertido?-4:11)}" class="cl-marca">${v}</text>`;
    }
  });
  const V=[[1,0,0],[0,1,0],[0,0,1]].map(x=>aXY(d,x));
  const dy=d.invertido?[16,-8,-8]:[-7,16,16];
  const ax=['middle','end','start'], dx=[0,-3,3];
  d.ejes.forEach((e,i)=>{ txt+=`<text x="${V[i][0]+dx[i]}" y="${V[i][1]+dy[i]}" class="cl-eje" text-anchor="${ax[i]}">${esc(e)}</text>`; });
  return s+txt+'<circle class="cl-punto" r="5.5" cx="-20" cy="-20"/></svg>';
}

// Diagrama X-Y (TAS, Zr/TiO2 vs Nb/Y)
function escalaXY(d){
  const X=d.ejeX, Y=d.ejeY, lim=(v,e)=>Math.min(e.max,Math.max(e.min,v));
  return p=>[34+(lim(p[0],X)-X.min)/(X.max-X.min)*296, 262-(lim(p[1],Y)-Y.min)/(Y.max-Y.min)*250];
}
function svgXY(d){
  const e=escalaXY(d), X=d.ejeX, Y=d.ejeY;
  let s=`<svg class="cl-svg" viewBox="0 0 ${W} 296" role="img" aria-label="${esc(d.titulo)}">`, txt='';
  d.campos.forEach((f,i)=>{
    const pts=f.pts.map(e);
    s+=`<polygon class="cl-campo" data-i="${i}" fill="${COLORES[i%COLORES.length]}" points="${pts.map(p=>p.map(n=>n.toFixed(1)).join(',')).join(' ')}"/>`;
    txt+=rotulo(f.n[0],i+1,pts);
  });
  X.marcas.forEach(v=>{ const p=e([v,Y.min]); txt+=`<text x="${p[0]}" y="${p[1]+11}" class="cl-marca">${X.rot?X.rot(v):v}</text>`; });
  Y.marcas.forEach(v=>{ const p=e([X.min,v]); txt+=`<text x="${p[0]-3}" y="${p[1]+3}" class="cl-marca" style="text-anchor:end">${Y.rot?Y.rot(v):v}</text>`; });
  txt+=`<text x="182" y="290" class="cl-eje">${esc(X.t)}</text><text transform="translate(9 137) rotate(-90)" class="cl-eje">${esc(Y.t)}</text>`;
  return s+txt+'<circle class="cl-punto" r="5.5" cx="-20" cy="-20"/></svg>';
}

// ---------- Interfaz ----------
function h(tag,attrs,...hijos){
  const e=document.createElement(tag);
  for(const k in attrs||{}){ if(k.startsWith('on')) e.addEventListener(k.slice(2),attrs[k]); else if(k==='html') e.innerHTML=attrs[k]; else e.setAttribute(k,attrs[k]); }
  hijos.forEach(c=>{ if(c!=null) e.append(c); });
  return e;
}
// 'grupo' (lava/piroclástica o subtipo sedimentario) estrecha la lista; si no calza, quedan todos los del tipo
const deTipo=(tipo,grupo)=>{
  const l=D.filter(d=>!tipo||tipo==='*'||d.tipo===tipo), g=grupo?l.filter(d=>(d.sub||[]).includes(grupo)):[];
  return g.length?g:l;
};
const fmt2=n=>String(n).replace('.',',');
const fmt=n=>(Math.round(n*10)/10).toString().replace('.',',');

// usar(nombre, nota, campo) lo entrega la ficha de litología; sin él (ayuda «?») solo se consulta.
function filaNombre(d,n,usar,detalle){
  const fila=h('div',{class:'cl-fila'},h('b',{},n));
  if(usar) fila.append(h('button',{type:'button',class:'btn sec cl-usar',
    onclick:()=>usar(n,'Clasificación '+d.titulo+(detalle?' ('+detalle+')':'')+': '+n+'.',d.campo||'NOMBRE_ROCA')},'Usar este nombre'));
  return fila;
}
function pintarTabla(cuerpo,d,usar){
  cuerpo.append(h('p',{},d.uso));
  d.filas.forEach(f=>{
    const caja=h('div',{class:'cl-regla'},h('div',{class:'cl-detalle'},f.cond));
    f.n.forEach(n=>caja.append(filaNombre(d,n,usar,f.cond)));
    cuerpo.append(caja);
  });
  cuerpo.append(h('p',{class:'cl-fuente'},'Fuente: '+d.fuente));
}
function pintar(cuerpo,d,usar,ir){
  if(d.clase==='tabla') return pintarTabla(cuerpo,d,usar);
  const xy=d.clase==='xy';
  const res=h('div',{class:'cl-res'}), inputs=[];
  const marco=h('div',{class:'cl-marco',html:xy?svgXY(d):svgTernario(d)});
  const svg=marco.querySelector('svg');
  const punto=svg.querySelector('.cl-punto');
  const resaltar=idx=>svg.querySelectorAll('.cl-campo').forEach(p=>p.classList.toggle('sel',idx.includes(+p.dataset.i)));
  function mostrar(campo,limite,detalle,extra){
    res.textContent='';
    if(!campo) return;
    resaltar([campo,...limite].map(f=>d.campos.indexOf(f)));
    if(detalle) res.append(h('div',{class:'cl-detalle'},detalle));
    campo.n.concat(extra||[]).forEach(n=>res.append(campo.sinUso?h('div',{class:'cl-fila'},h('b',{},n)):filaNombre(d,n,usar,detalle)));
    if(campo.nota) res.append(h('p',{class:'cl-nota'},campo.nota));
    if(limite.length) res.append(h('p',{class:'cl-nota'},'En el límite con: '+limite.map(f=>f.n[0]).join(', ')+'.'));
    if(campo.ir) res.append(h('button',{type:'button',class:'btn sec cl-ir',onclick:()=>ir(campo.ir)},'→ '+porId(campo.ir).titulo));
  }
  const poner=(px,py)=>{ punto.setAttribute('cx',px.toFixed(1)); punto.setAttribute('cy',py.toFixed(1)); };
  const borrar=()=>{ res.textContent=''; resaltar([]); poner(-20,-20); };
  function calcular(){
    // en X-Y hacen falta todos los datos; en un ternario un vértice vacío vale 0
    if(inputs.every(i=>i.value==='') || (xy&&inputs.some(i=>i.value===''))) return borrar();
    const v=inputs.map(i=>Number(i.value));
    const r=clasificar(d.id,v);
    if(!r) return borrar();
    if(xy){ poner(...escalaXY(d)(r.p)); mostrar(r.campo,r.limite,d.detalle(v),r.extra); }
    else { poner(...aXY(d,r.x)); mostrar(r.campo,r.limite,d.ejes.map((e,i)=>e+' '+fmt(r.x[i]*100)).join(' · ')); }
  }
  const entradas=h('div',{class:'cl-entradas'});
  (xy?d.entradas:d.ejes.map((e,i)=>[e,d.nombres[i]+' ('+e+') %'])).forEach(([eje,texto])=>{
    const inp=h('input',{type:'number',inputmode:'decimal',min:'0',step:'any','data-eje':eje,oninput:calcular});
    inputs.push(inp);
    entradas.append(h('label',{},h('span',{},texto),inp));
  });
  if(!xy) svg.addEventListener('click',ev=>{
    const m=svg.getScreenCTM(); if(!m) return;
    const p=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(m.inverse());
    const x=deXY(d,p.x,p.y);
    if(x.some(n=>n<-0.02)) return;
    x.forEach((n,i)=>{ const p=n*100; inputs[i].value=p>0&&p<1?p.toFixed(2):Math.max(0,Math.round(p)); });
    calcular();
  });
  const leyenda=h('ol',{class:'cl-leyenda'});
  d.campos.forEach((f,i)=>leyenda.append(h('li',{onclick:()=>{ poner(-20,-20); mostrar(f,[],''); res.scrollIntoView({block:'nearest'}); }},
    h('span',{class:'cl-color',style:'background:'+COLORES[i%COLORES.length]}),h('span',{},f.n.join(' / ')))));
  cuerpo.append(h('p',{},d.uso), marco,
    h('button',{type:'button',class:'btn sec cl-zoom',onclick:()=>marco.classList.toggle('grande')},'⤢ Ampliar'),
    h('p',{class:'cl-nota'},xy?'Escribe los datos del análisis.':'Escribe los porcentajes o toca el diagrama.'), entradas, res,
    h('h4',{},'Campos'), leyenda, h('p',{class:'cl-fuente'},'Redibujado a partir de: '+d.fuente));
}

// abrir({tipo}) muestra la lista de diagramas del tipo de roca; abrir({id}) va directo a uno.
function abrir({tipo,grupo,id,usar}={}){
  const lista=deTipo(tipo,grupo);
  const titulo=h('h3'), cuerpo=h('div',{class:'modal-body ayuda-mod cl-cuerpo'});
  const volver=h('button',{type:'button',class:'btn sec cl-volver',onclick:()=>ir(null)},'← Diagramas');
  const ov=h('div',{class:'modal ayuda-ov clasif',style:'display:flex'});
  const cerrar=()=>ov.remove();
  const usarYCerrar=usar && ((...a)=>{ usar(...a); cerrar(); });
  function ir(destino){
    const d=destino&&porId(destino);
    cuerpo.textContent='';
    titulo.textContent=d?d.titulo:'Diagramas de clasificación';
    volver.style.display=d&&lista.length>1?'':'none';
    if(d) pintar(cuerpo,d,usarYCerrar,ir);
    else if(!lista.length) cuerpo.append(h('p',{},'Todavía no hay diagramas para este tipo de roca.'));
    else lista.forEach(x=>cuerpo.append(h('button',{type:'button',class:'btn sec cl-item','data-id':x.id,onclick:()=>ir(x.id)},x.titulo)));
    cuerpo.scrollTop=0;
  }
  ov.addEventListener('click',e=>{ if(e.target===ov) cerrar(); });
  ov.append(h('div',{class:'modal-content',role:'dialog','aria-label':'Diagramas de clasificación de rocas'},
    h('div',{class:'modal-header'},titulo,h('button',{type:'button',class:'modal-close','aria-label':'Cerrar',onclick:cerrar},'×')),
    volver,cuerpo));
  document.body.append(ov);
  ir(id||null);
}

window.CLASIF={diagramas:D,deTipo,porId,poligono,campoEn,clasificar,abrir};
})();

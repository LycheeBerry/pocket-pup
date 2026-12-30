/* Recolor any pup by part. Each breed says which drawn colors are its main fur, its markings and its inner lines. */
const ROLES={
 golden:{n:'Golden retriever',m:['#ecba7a','#d3934b','#e3a865'],k:['#f5d3a0'],l:['#6b452b'],tint:1},
 chowlab:{n:'Chow chow x lab',m:['#433a35','#241c19','#322a27','#2a221f','#352c28','#5d5049'],k:['#7a6254','#6e584b','#8a7061','#5f5048'],l:['#1f1714'],tint:1,nose:'own'},
 frenchie:{n:'French bulldog',m:['#d9c0a3','#ad8c6b'],k:['#7a6355'],l:['#6a4c36']},
 shepherd:{n:'German shepherd',m:['#cf9a62','#8d5f38','#e3b98a'],k:['#5a4a42'],l:['#4e3222']},
 dachshund:{n:'Dachshund',m:['#a8653f','#7b4426','#8a4e2e'],k:['#cf9264'],l:['#53290f']},
 poodle:{n:'Poodle',m:['#f3e2cb','#cdb193','#ead3b5'],k:[],l:['#8a6a4e'],nose:'m'},
 beagle:{n:'Beagle',m:['#d59b66','#a87449','#6f4628'],k:['#fdf6ea','#dccbb4'],l:['#6b452b'],body:'k'},
 corgi:{n:'Corgi',m:['#d99a5b','#ab6c34'],k:['#fdf4e6'],l:['#6b4128']},
 pom:{n:'Pomeranian',m:['#e8ab6d','#c17f42'],k:['#fbe3bf','#f6cf9c','#f8dfbb'],l:['#c98a50','#8a5630'],tint:1},
 husky:{n:'Husky',m:['#7f8791','#565d67'],k:['#fdf8f0'],l:['#3c4049'],eye:'k'},
 pug:{n:'Pug',m:['#e6cba0','#b8966a'],k:['#6d5a50','#5a4a42'],l:['#6a4c36'],eye:'k'},
 shihtzu:{n:'Shih tzu',m:['#b88a62','#8a5f3d','#cfa57d','#e2c4a2'],k:['#fbf1e2','#d3bea2'],l:['#8a6a4e'],body:'k'},
 rottie:{n:'Rottweiler',m:['#463c38','#2a2320','#3a312d','#2f2724'],k:['#c98850'],l:['#241b18']},
 lab:{n:'Labrador',m:['#efd3a2','#c9a469','#e0bd85'],k:['#f8e6c4'],l:['#7a5a38'],tint:1},
 yorkie:{n:'Yorkshire terrier',m:['#dba566','#ae7638','#eec48c'],k:['#6f737c','#545861'],l:['#7a4b24','#b98246'],nose:'m'},
 chihuahua:{n:'Chihuahua',m:['#e6c08c','#bb8d53'],k:['#fdf4e6'],l:['#75522f']},
 aussie:{n:'Australian shepherd',m:['#8b929c','#5c636e','#5f6570'],k:['#fdf8f0'],l:['#3f434c'],eyes:'#7fb8dd'},
 shiba:{n:'Shiba inu',m:['#e2a066','#bd7436'],k:['#fdf2df'],l:['#6b4128']},
 spotty:{n:'Dalmatian',m:['#fdf9f2','#d9cfc4'],k:['#5b4c46'],l:['#6b452b'],nose:'m'},
 curly:{n:'Cockapoo',m:['#b98a63','#8d5f3c','#b07f58'],k:[],l:['#5a3822'],nose:'m'},
 fluffy:{n:'Curly black mix',m:['#5c524c','#3a322e','#544a45'],k:['#85776d'],l:['#2b211d'],tint:1}};
/* OKLab, so lighter and darker shades keep the same feel in any color */
const toLab=h=>{const c=[1,3,5].map(i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}),l=Math.cbrt(.4122214708*c[0]+.5363325363*c[1]+.0514459929*c[2]),m=Math.cbrt(.2119034982*c[0]+.6806995451*c[1]+.1073969566*c[2]),s=Math.cbrt(.0883024619*c[0]+.2817188376*c[1]+.6299787005*c[2]);return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]};
const toHex=([L,a,b])=>{const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;return'#'+[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(v=>{v=Math.min(1,Math.max(0,v));v=v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;return Math.round(v*255).toString(16).padStart(2,'0')}).join('')};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lift=(h,d)=>{const c=toLab(h);return toHex([clamp(c[0]+d,.14,.985),c[1],c[2]])};
const wearEdge=h=>{const c=toLab(h);return toHex([clamp(c[0]*.62,.25,.6),c[1]*.9,c[2]*.9]).toUpperCase()};
const NECKFUR={chowlab:{c:'#433a35',ink:'#17100d',tint:'#6e584b',strand:'#8a7061'},pom:{c:'#e8ab6d',ink:'#33231b',tint:'#fbe3bf',strand:'#c98a50'},aussie:{c:'#fdf8f0',ink:'#33231b',tint:'#fdf8f0',strand:'#b9b2aa'}};
/* p = {breed, fur, marks, wear:'collar'|'bandana'|'bow'|'none', wearColor, eyes: color | [left,right] | ''} */
function pupCustom(p,o={}){const R=ROLES[p.breed],main=p.fur||R.m[0],shift=(list,to)=>list.map(h=>{const b=toLab(list[0]),c=toLab(h),t=toLab(to);return[h,h===list[0]?to:(r=>toHex([clamp(t[0]+c[0]-b[0],.14,.985),t[1]*r,t[2]*r]))(clamp(Math.hypot(c[1],c[2])/(Math.hypot(b[1],b[2])||.01),.45,1.25))]});
 const map=new Map();if(p.fur)shift(R.m,p.fur).forEach(x=>map.set(...x));
 if(R.k.length){if(p.marks)shift(R.k,p.marks).forEach(x=>map.set(...x));else if(p.fur&&R.tint)shift([R.m[0],...R.k],p.fur).slice(1).forEach(x=>map.set(...x));else if(p.fur){const f=toLab(p.fur)[0],g=toLab(R.k[0])[0];if(f<.6&&Math.abs(f-g)<.13)shift(R.k,lift(p.fur,.2)).forEach(x=>map.set(...x))}}
 const now=h=>map.get(h)||h,mk=R.k.length?now(R.k[0]):main,body=R.body==='k'?mk:main;
 if(p.fur||p.marks)R.l.forEach(h=>{const t=toLab(body);map.set(h,toHex([t[0]>.52?clamp(t[0]*.55,.34,.52):clamp(t[0]-.17,.15,.3),t[1]*.8,t[2]*.8]))});
 const eyeOn=R.eye==='k'?mk:main,noseOn=R.nose==='m'?main:mk,dark=toLab(eyeOn)[0]<.52,wc=(p.wearColor||'#f48fb4').toUpperCase(),we=wearEdge(wc);seed=7;
 if(p.patch)map.set('#5b4a42',p.patch);
 const custom=d=>{d={...d,face:{...d.face}};
  if(p.ears&&p.ears!==p.breed){let q;DOGS[p.ears]({custom:x=>(q=x)});['ears','ear','earin','upE','upIn','inn','earl','earmask','furear'].forEach(f=>d[f]=q[f]);d.earl=undefined;d.maskc=d.maskc||d.c;if(!d.earc)d.earc=[d.c,d.c]}
  if(p.plain){d.top='';d.behind=''}const art=p.breed==='golden'||p.breed==='corgi'?bone:heart;
  if(p.wear){const none=p.wear==='none',nf=NECKFUR[p.breed];
   if(nf){const extra=p.wear==='collar'?tagAt(150,215):p.wear==='bow'?at('translate(0 24)',()=>WEAR.bow(wc,we).replace(/<path[^>]*>/,'')):p.wear==='bandana'?at('translate(0 22)',()=>WEAR.bandana(wc,we,art)):'';d.neck=neck({...nf,band:none?'':wc,edge:we,shine:lift(wc,.1).toUpperCase(),extra})}
   else d.wear=none?'':WEAR[p.wear](wc,we,art)}
  if(p.outfit)dress(d,p,o); // outfits.js, storybook pups only
  const iris=p.eyes||R.eyes;if(iris){d.face.iris=iris;d.face.ink='#140c09';d.face.rim=''}
  else if(dark){d.face.rim=lift(eyeOn,.2).toUpperCase();d.face.shine=1;d.face.ink='#0c0706'}else{d.face.rim='';d.face.shine=0;d.face.ink='#2a1912'}
  if(R.nose==='own'?toLab(main)[0]<.52:toLab(noseOn)[0]<.44){d.face.ink='#0c0706';if(R.nose!=='own')d.top=(d.top||'')+soft(142,146,34,17,lift(noseOn,.13).toUpperCase(),.8)}
  if(dark)d.face.bo=.34;d.face.browc=dark?lift(eyeOn,.3).toUpperCase():lift(eyeOn,-.45).toUpperCase();return d};
 return DOGS[p.breed]({...o,custom}).replace(/#[0-9a-f]{6}/g,now)}

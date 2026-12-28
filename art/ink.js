/* Hand-inked puppies: heavier uneven outer line, thin tapering inner lines, muted warm color. Original drawings. */
const INK='#33231b',f1=n=>n.toFixed(1);
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
/* points -> dense polyline. a third value of 1 marks a sharp corner (fur tips, folds) */
function line(P,closed){const seg=[];let Q=P.slice();
 if(closed){const c=Q.findIndex(p=>p[2]);if(c>=0){Q=[...Q.slice(c),...Q.slice(0,c),Q[c]];closed=false}}
 const n=Q.length,out=[],at=i=>closed?Q[(i+n)%n]:Q[Math.max(0,Math.min(n-1,i))];
 for(let i=0;i<(closed?n:n-1);i++){const b=at(i),c=at(i+1),a=b[2]?b:at(i-1),d=c[2]?c:at(i+2);
  for(let k=0;k<14;k++){const t=k/14,u=t*t,v=u*t;out.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*u+(3*b[j]-a[j]-3*c[j]+d[j])*v)))}}
 if(!closed)out.push(Q[n-1].slice(0,2));return out}
const D=p=>'M'+p.map(a=>f1(a[0])+' '+f1(a[1])).join('L');
/* uneven curls along a shape */
function curls(P,size=17,depth=3.4){const p=line(P,true);p.push(p[0]);const L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const T=L.at(-1);
 let A=0;p.forEach((a,i)=>{const b=p[(i+1)%p.length];A+=a[0]*b[1]-b[0]*a[1]});const sg=A>0?1:-1;
 const at=s=>{s=((s%T)+T)%T;let i=L.findIndex(x=>x>s);const t=(s-L[i-1])/(L[i]-L[i-1]||1);return[p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t,(p[i][1]-p[i-1][1])/(L[i]-L[i-1]||1),-(p[i][0]-p[i-1][0])/(L[i]-L[i-1]||1)]};
 const cuts=[];let s=0;while(s<T-size*.6){cuts.push(s);s+=size*(.7+.6*rnd())}const o=[];
 cuts.forEach((a,i)=>{const b=i+1<cuts.length?cuts[i+1]:T,d=depth*(.75+.5*rnd())*Math.min(1.25,(b-a)/size);for(let k=0;k<7;k++){const t=k/7,q=at(a+(b-a)*t),h=d*Math.pow(Math.sin(Math.PI*t),.62);o.push([q[0]+q[2]*h*sg,q[1]+q[3]*h*sg])}});return o}
/* long soft locks of fur: each one swells, then tucks under the next, falling downward on both sides */
function locks(P,size=34,depth=6,calm=-99){const p=line(P,true);p.push(p[0]);const L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const T=L.at(-1);
 let A=0;p.forEach((a,i)=>{const b=p[(i+1)%p.length];A+=a[0]*b[1]-b[0]*a[1]});const sg=A>0?1:-1;
 const at=s=>{s=((s%T)+T)%T;const i=Math.max(1,L.findIndex(x=>x>s)),h=L[i]-L[i-1]||1,t=(s-L[i-1])/h;return[p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t,(p[i][1]-p[i-1][1])/h,-(p[i][0]-p[i-1][0])/h]};
 const o=[];let s=0;while(s<T-1){let e=s+size*(.75+.5*rnd());if(T-e<size*.6)e=T;const down=at((s+e)/2)[2]>=0,d=depth*(.8+.4*rnd())*Math.min(1.2,(e-s)/size)*(at((s+e)/2)[1]<calm?.3:1);
  for(let k=0;k<14;k++){const t=k/14,u=down?t:1-t,q=at(s+(e-s)*t),h=d*Math.pow(Math.sin(Math.PI*Math.pow(u,1.75)),.8);o.push([q[0]+q[2]*h*sg,q[1]+q[3]*h*sg])}s=e}return o}
/* ink ribbon with changing thickness */
function ribbon(p,w,{closed=false,taper=0,vary=.28}={}){if(closed)p=[...p,p[0]];const n=p.length,L=[],R=[],ph=rnd()*6.3,ph2=rnd()*6.3;let s=0;const S=[0];for(let i=1;i<n;i++)S.push(s+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
 const k1=closed?2*Math.PI*Math.max(2,Math.round(s/95))/s:.05,k2=closed?2*Math.PI*Math.max(3,Math.round(s/38))/s:.13;
 for(let i=0;i<n;i++){const a=p[i?i-1:(closed?n-2:0)],b=p[i<n-1?i+1:(closed?1:n-1)],h=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/h,ny=(b[0]-a[0])/h;let t=S[i]/s,q=w/2*(1+vary*(.65*Math.sin(S[i]*k1+ph)+.35*Math.sin(S[i]*k2+ph2)));
  if(taper===2)q*=Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,t))),.55)+.08;if(taper===1)q*=Math.pow(1-t,.6)+.08;if(taper===-1)q*=Math.pow(t,.6)+.08;
  L.push([p[i][0]+nx*q,p[i][1]+ny*q]);R.push([p[i][0]-nx*q,p[i][1]-ny*q])}
 return closed?D(L)+'Z'+D(R.reverse())+'Z':D([...L,...R.reverse()])+'Z'}
/* outline that fades out where the fur runs into the body: open(point) is true where there should be no line */
function openEdge(s,w,ink){const n=s.p.length,k=s.p.findIndex((a,i)=>s.open(s.p[(i+n-1)%n])&&!s.open(a)),run=[];for(let i=0;i<n;i++){const a=s.p[(k+i)%n];if(s.open(a))break;run.push(a)}return `<path d="${ribbon(run,w*1.15,{taper:2,vary:.2})}" fill="${ink}"/>`}
let uid=0;
/* one layer: shapes share a single outer outline, then color, shading and inner lines sit on top */
function layer(shapes,{ink=INK,w=5.4,over='',lines=[],cls='',line2='#6d4a33',defs=''}={}){const id='k'+(++uid);
 const ps=shapes.map(s=>({p:s.fur?locks(s.p,s.fur,s.depth,s.calm):s.curl?curls(s.p,s.curl,s.depth):line(s.p,true),c:s.c,open:s.open}));const all=ps.map(s=>D(s.p)+'Z').join('');
 layer.sil=(layer.sil||'')+`<path transform="${layer.tf||''}" d="${all}"/>`;
 return `<g class="${cls}">${ps.map(s=>s.open?openEdge(s,w,ink):`<path d="${ribbon(s.p,w,{closed:true})}" fill="${ink}" fill-rule="evenodd"/><path d="${D(s.p)}Z" fill="none" stroke="${ink}" stroke-width="${w*.5}" stroke-linejoin="round"/>`).join('')}${ps.map(s=>`<path d="${D(s.p)}Z" fill="${s.c}"/>`).join('')}<clipPath id="${id}">${ps.map(s=>`<path d="${D(s.p)}Z"/>`).join('')}</clipPath><g clip-path="url(#${id})">${over}</g>${lines.map(l=>`<path d="${ribbon(line(l.p),l.w||2.6,{taper:l.t??2,vary:.15})}" fill="${l.c||line2}"/>`).join('')}</g>`}
const soft=(x,y,rx,ry,c,o=.5,r=0)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" opacity="${o}" filter="url(#sf)" transform="rotate(${r} ${x} ${y})"/>`;
const at=(tf,fn)=>{layer.tf=tf;const r=fn();layer.tf='';return `<g transform="${tf}">${r}</g>`};
const wide=(x,y,rx,ry,c,o=.3)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" opacity="${o}" filter="url(#sf2)"/>`;
const flat=(P,c,o=1)=>`<path d="${D(line(P,true))}Z" fill="${c}" opacity="${o}"/>`;
const flip=(P,x=150)=>P.map(p=>[2*x-p[0],...p.slice(1)]);const shift=(P,x,y)=>P.map(p=>[p[0]+x,p[1]+y,...p.slice(2)]);
function face({x=142,y=122,gap=34,eyes='open',mouth='open',blush='#f0958a',bo=.42,ink='#2a1912',tongue='#e88a86',rim='',shine=0,lip='',iris='',brow='',browc=''}={}){
 const e=(dx,kind)=>kind==='open'?iris?`<g class="eye"><ellipse cx="${x+dx}" cy="${y}" rx="7.700" ry="9.200" fill="${Array.isArray(iris)?iris[dx<0?0:1]:iris}" stroke="${ink}" stroke-width="2"/><ellipse cx="${x+dx}" cy="${y+.4}" rx="4.700" ry="6.100" fill="${ink}"/><circle cx="${x+dx+2.200}" cy="${y-3.400}" r="2.200" fill="#fffaf3"/></g>`:`<g class="eye"><ellipse cx="${x+dx}" cy="${y}" rx="7.300" ry="8.900" fill="${ink}" transform="rotate(${dx<0?4:-3} ${x+dx} ${y})"${rim?` stroke="${rim}" stroke-width="1.800"`:''}/>${shine?`<circle cx="${x+dx+2.200}" cy="${y-3.400}" r="2.100" fill="#fffaf3"/>`:''}</g>`:kind==='wink'||kind==='happy'?`<path d="${ribbon(line([[x+dx-9,y+3],[x+dx-1,y-4],[x+dx+9,y+2]]),3.6,{taper:2,vary:.1})}" fill="${ink}"/>`:`<path d="${ribbon(line([[x+dx-9,y-1],[x+dx,y+5],[x+dx+9,y-1]]),3.6,{taper:2,vary:.1})}" fill="${ink}"/>`;
 const k=eyes==='wink'?['open','wink']:[eyes,eyes],ny=y+11;
 const lipP=mouth==='flat'?[[x-10,ny+14.500],[x-5,ny+14.500],[x,ny+12.500,1],[x+5,ny+14.500],[x+10,ny+14.500]]:mouth==='sad'?[[x-12,ny+20],[x-7,ny+15.500],[x,ny+13],[x+7,ny+15.500],[x+12,ny+20]]:[[x-12,ny+12],[x-7.500,ny+15.500],[x-2.500,ny+14],[x,ny+10,1],[x+2.500,ny+14],[x+7.500,ny+15.500],[x+12,ny+12]];
 const brows=brow?[-1,1].map(s=>`<path d="${ribbon(line(brow==='sad'?[[x+s*(gap+9),y-13],[x+s*gap,y-19],[x+s*(gap-10),y-25]]:[[x+s*(gap+8),y-19],[x+s*gap,y-20.500],[x+s*(gap-8),y-19]]),brow==='sad'?4:3.2,{taper:2,vary:.1})}" fill="${browc||ink}"/>`).join(''):'';
 return brows+soft(x-gap-14,y+17,10,6.5,blush,bo)+soft(x+gap+15,y+16,10,6.5,blush,bo)+`<g>${e(-gap,k[0])}${e(gap,k[1])}</g>`
 +(mouth==='blep'?`<path d="M${x-5.500} ${ny+14}Q${x-6} ${ny+24} ${x} ${ny+24.500}Q${x+6} ${ny+24} ${x+5.500} ${ny+14}Z" fill="${tongue}" stroke="${ink}" stroke-width="1.800"/><path d="M${x} ${ny+16}V${ny+20}" stroke="${ink}" stroke-width="1.300" opacity=".6"/>`:'')+(mouth==='open'?`<path d="M${x-7.500} ${ny+15}Q${x-6} ${ny+27} ${x+.5} ${ny+27}Q${x+7} ${ny+27} ${x+8} ${ny+15}Q${x} ${ny+17} ${x-7.500} ${ny+15}Z" fill="${tongue}" stroke="${ink}" stroke-width="2.300" stroke-linejoin="round"/>`:'')
 +`<path d="${ribbon(line(lipP),mouth==='sad'?3:2.500,{taper:2,vary:.1})}" fill="${lip||ink}"/><path d="M${x} ${ny+4}V${ny+10}" stroke="${lip||ink}" stroke-width="2.300"/>`
 +`<path d="M${x-9} ${ny-2}Q${x-8} ${ny-6.500} ${x} ${ny-6.500}Q${x+8.500} ${ny-6.500} ${x+9} ${ny-2}Q${x+8} ${ny+4} ${x} ${ny+5.500}Q${x-8} ${ny+4} ${x-9} ${ny-2}Z" fill="${ink}"/>`+(shine?`<ellipse cx="${x+2}" cy="${ny-3.800}" rx="3.200" ry="1.200" fill="#b5a49b" opacity=".75"/>`:'')}
const DEFS='<filter id="sf" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.500"/></filter><filter id="sf2" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>';
function wrap(inner,label,{border=false,vb='-12 0 324 312'}={}){const s=layer.sil;layer.sil='';return `<svg class="pup" viewBox="${vb}" role="img" aria-label="${label}"><defs>${DEFS}</defs>${border?`<g fill="none" stroke="#dcd5d1" stroke-width="25" stroke-linejoin="round">${s}</g><g fill="#fff" stroke="#fff" stroke-width="22.500" stroke-linejoin="round">${s}</g>`:''}${inner}</svg>`}

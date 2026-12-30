/* Meter styles drawn over a 380 x 290 scene. V: [icon, name, percent, short label, color, pale color] */
const MI='#4a322b',V=[['bowl','Food',45,'4h','#f2bd5c','#fff3d9'],['heart','Health',80,'80%','#7fc09a','#e6f5ea'],['smile','Mood',90,'Happy','#f07f9c','#ffe6ec']];
const SHAPE={bowl:'M-10-1Q-9-4-5-5Q-4-9 0-8Q4-9 5-5Q9-4 10-1L12-1Q11 9 7 9L-7 9Q-11 9-12-1Z',heart:'M0 10C-14 1-12-9-6-9Q-2-9 0-5Q2-9 6-9C12-9 14 1 0 10Z',smile:'M0-10.500A10.500 10.500 0 1 1-.1-10.500Z'};
const MARK={bowl:'<path d="M-11.500-1H11.500" stroke-width="1.700"/><path d="M-3.500 4H3.500" stroke-width="2.600"/>',heart:'<path d="M0-3.500V4M-3.750 .25H3.750" stroke-width="2.400"/>',smile:'<path d="M-4 2Q0 7 4 2" stroke-width="1.900"/><path d="M-3.700-3V-2.200M3.700-3V-2.200" stroke-width="2.600"/>'};
let mid=0;
function icon(k,x,y,s,c,pale,pct=100){const id='mc'+(++mid),t=-11+22*(1-pct/100);
 return `<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round" stroke-linejoin="round"><clipPath id="${id}"><rect x="-14" y="${t}" width="28" height="30"/></clipPath><path d="${SHAPE[k]}" fill="${pale}"/><path d="${SHAPE[k]}" fill="${c}" clip-path="url(#${id})"/><path d="${SHAPE[k]}" fill="none" stroke="${MI}" stroke-width="${(2.2/Math.sqrt(s)).toFixed(2)}"/><g fill="none" stroke="${MI}">${MARK[k]}</g></g>`}
const txt=(x,y,t,a='middle',z=13)=>`<text x="${x}" y="${y}" text-anchor="${a}" font-family="Nunito,sans-serif" font-weight="800" font-size="${z}" fill="${MI}" stroke="#fffdf9" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${t}</text>`;
const over=s=>`<svg class="ov" viewBox="0 0 380 290" role="img" aria-label="Food 4 hours to next meal, Health 80 percent, Mood happy">${s}</svg>`;
const bar=(x,y,w,h,p,c,pale)=>{const id='mc'+(++mid);return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h/2}"/></clipPath><g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${pale}"/><rect x="${x}" y="${y}" width="${w*p/100}" height="${h}" fill="${c}"/><rect x="${x}" y="${y+h*.16}" width="${w*p/100}" height="${h*.2}" fill="#fff" opacity=".35"/></g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h/2}" fill="none" stroke="${MI}" stroke-width="2.200"/>`};
const METERS={
 now:()=>'<div class="box now">'+rows()+'</div>',
 glass:()=>'<div class="box glass">'+rows()+'</div>',
 bars:()=>over(V.map(([k,,p,t,c,q],i)=>{const y=212+i*25;return bar(34,y,268,15,p,c,q)+icon(k,32,y+7.5,1.02,c,q)+txt(312,y+12.5,t,'start')}).join('')),
 rings:()=>over(V.map(([k,,p,t,c,q],i)=>{const x=90+i*100,y=236,r=22,C=2*Math.PI*r;return `<circle cx="${x}" cy="${y}" r="26" fill="#fffdf9" stroke="${MI}" stroke-width="2.200"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${q}" stroke-width="6"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C*p/100} ${C}" transform="rotate(-90 ${x} ${y})"/>`+icon(k,x,y,1.12,c,q)+txt(x,280,t)}).join('')),
 row:()=>over(V.map(([k,,p,t,c,q],i)=>{const x=16+i*121;return bar(x+12,258,92,14,p,c,q)+icon(k,x+13,265,1.08,c,q)+txt(x+63,251,t)}).join('')),
 fill:()=>over(V.map(([k,,p,t,c,q],i)=>{const y=62+i*66;return icon(k,340,y,1.7,c,q,p)+txt(340,y+34,t)}).join(''))};
const rows=()=>V.map(([k,n,p,t,c,q])=>`<div class="r"><svg viewBox="-14 -13 28 26" aria-hidden="true">${icon(k,0,0,1,c,q)}</svg><b role="img" aria-label="${n}"><i style="width:${p}%;background:${c}"></i></b><span>${t}</span></div>`).join('');

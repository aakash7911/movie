// Draws placeholder artwork for the sample titles.
const PAL=[['#0b1d3a','#1f6f8b','#f2a65a'],['#2a0a12','#a4161a','#ffb703'],['#06201b','#0f766e','#d9f99d'],['#1b1033','#5b3a8c','#f4a7c0'],['#1a1208','#8a4b14','#ffd8a8'],['#07131f','#264653','#e9f5f8'],['#190b0b','#6b2737','#e08e45'],['#0c1a2b','#3a5a78','#c9d6df']];
const rng=s=>()=>(s=(s*16807)%2147483647)/2147483647;
export function art(m,wide){
  const W=wide?1600:400,H=wide?900:600,[a,b,c]=PAL[m.id%PAL.length],r=rng(m.id*97+13),k=m.id%4;
  const sx=W*(wide?.72:.5),sy=H*(wide?.38:.34),R=Math.min(W,H)*(wide?.22:.24);
  let g=`<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".75" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient><radialGradient id="h"><stop stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>`;
  for(let i=0;i<(wide?140:60);i++)g+=`<circle cx="${r()*W}" cy="${r()*H*.6}" r="${r()*1.8}" fill="#fff" opacity="${r()*.7}"/>`;
  g+=`<circle cx="${sx}" cy="${sy}" r="${R*2.4}" fill="url(#h)"/><circle cx="${sx}" cy="${sy}" r="${R}" fill="${c}"/>`;
  if(k===0){g+=`<ellipse cx="${sx}" cy="${sy}" rx="${R*1.9}" ry="${R*.34}" fill="none" stroke="${c}" stroke-width="${R*.04}" transform="rotate(-18 ${sx} ${sy})"/>`}
  if(k===3){for(let i=0;i<8;i++)g+=`<rect x="${sx-R}" y="${sy+i*R*.13}" width="${R*2}" height="${i*1.6+2}" fill="${b}"/>`}
  if(k===2){let x=0;while(x<W){const w=W*(.03+r()*.07),h=H*(.14+r()*.3);g+=`<rect x="${x}" y="${H-h}" width="${w}" height="${h}" fill="#05060a"/>`;for(let j=0;j<6;j++)g+=`<rect x="${x+r()*w*.8}" y="${H-h+r()*h*.8}" width="4" height="7" fill="${c}" opacity=".8"/>`;x+=w+3}}
  else{for(let l=0;l<3;l++){let p=`M0 ${H}`;const n=wide?11:6;for(let i=0;i<=n;i++)p+=` L${i*W/n} ${H*(.58+l*.12)+(r()-.5)*H*(k===1?.28:.1)}`;g+=`<path d="${p} L${W} ${H}Z" fill="${l===2?'#05060a':a}" opacity="${.55+l*.22}"/>`}}
  const fx=sx+(r()-.5)*R, fy=H*.86;
  g+=`<g fill="#020203"><circle cx="${fx}" cy="${fy-H*.085}" r="${H*.014}"/><path d="M${fx-H*.022} ${fy}L${fx-H*.012} ${fy-H*.068}h${H*.024}L${fx+H*.022} ${fy}Z"/></g>`;
  if(!wide){const words=m.title.toUpperCase().split(' '),lines=[];words.forEach(w=>{const l=lines[lines.length-1];l&&(l+' '+w).length<=11?lines[lines.length-1]=l+' '+w:lines.push(w)});
    lines.forEach((l,i)=>g+=`<text x="200" y="${555-(lines.length-1-i)*40}" text-anchor="middle" font-family="Georgia,serif" font-size="${Math.min(36,520/l.length)}" letter-spacing="4" fill="#fff">${l}</text>`)}
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}</svg>`);
}

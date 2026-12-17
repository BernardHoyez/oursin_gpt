const $=id=>document.getElementById(id), canvas=$('view'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let img=null, imageName='', scale=null, calPts=[], calMode=false, zoom=1, detected=null, coords=[], accepted=false, viewRect=null, saved=null;
function setStatus(id,s){$(id).textContent=s}
function loadImage(src,name){const im=new Image();im.onload=()=>{img=im;imageName=name;zoom=Math.min(1,950/im.width,650/im.height);draw();$('overlayHelp').style.display='none';$('fileName').textContent=name;scale=null;calPts=[];detected=null;coords=[];accepted=false;setStatus('calStatus','Échelle non définie.');setStatus('detectStatus','Contour non extrait.');setStatus('decision','En attente d’une extraction.');updateButtons()};im.src=src}
function draw(){if(!img)return;canvas.width=Math.round(img.width*zoom);canvas.height=Math.round(img.height*zoom);ctx.drawImage(img,0,0,canvas.width,canvas.height);if(calPts.length){ctx.fillStyle='#ff3b30';calPts.forEach((p,i)=>{ctx.beginPath();ctx.arc(p.x*zoom,p.y*zoom,5,0,Math.PI*2);ctx.fill();ctx.fillText(String(i+1),p.x*zoom+8,p.y*zoom-8)})}
 if(detected){ctx.save();ctx.scale(zoom,zoom);ctx.strokeStyle='#ffb000';ctx.lineWidth=2/zoom;ctx.beginPath();detected.contour.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();const ax=axisLine();ctx.strokeStyle='#1685c5';ctx.lineWidth=1.5/zoom;ctx.beginPath();ctx.moveTo(ax.x1,ax.y1);ctx.lineTo(ax.x2,ax.y2);ctx.stroke();if(detected.origin){ctx.fillStyle='#e22';ctx.beginPath();ctx.arc(detected.origin.x,detected.origin.y,4/zoom,0,Math.PI*2);ctx.fill()}ctx.restore()}
}
function imageXY(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width/zoom,y:(e.clientY-r.top)*canvas.height/r.height/zoom}}
canvas.addEventListener('click',e=>{if(!img)return;const p=imageXY(e);if(calMode){calPts.push(p);if(calPts.length===2){calMode=false;const d=Math.hypot(calPts[1].x-calPts[0].x,calPts[1].y-calPts[0].y),mm=Number($('calMm').value);if(mm>0&&d>0){scale=d/mm;setStatus('calStatus',`Échelle : ${scale.toFixed(3)} px/mm (${mm} mm mesurés).`)}else setStatus('calStatus','Mesure invalide. Recommencez.')}draw()}});
$('file').onchange=e=>{const f=e.target.files[0];if(f)loadImage(URL.createObjectURL(f),f.name)};
$('sample').onclick=()=>loadImage('oursin.jpg','oursin.jpg');
$('reset').onclick=()=>{img=null;scale=null;detected=null;coords=[];calPts=[];ctx.clearRect(0,0,canvas.width,canvas.height);$('overlayHelp').style.display='grid';$('fileName').textContent='Aucune image chargée.';setStatus('calStatus','Échelle non définie.');setStatus('detectStatus','Contour non extrait.');setStatus('decision','En attente d’une extraction.');updateButtons()};
$('calibrate').onclick=()=>{if(!img)return alert('Chargez d’abord une photo.');calPts=[];calMode=true;setStatus('calStatus','Cliquez sur la première puis la seconde graduation.')};
$('threshold').oninput=e=>$('thVal').textContent=e.target.value;
$('angle').oninput=e=>{$('angleVal').textContent=e.target.value+'°';if(detected)recompute()};
$('shift').oninput=e=>{$('shiftVal').textContent=Number(e.target.value).toFixed(1).replace('.',',');if(detected)recompute()};
$('step').onchange=()=>{if(detected)recompute()};
$('zoomIn').onclick=()=>{if(img){zoom=Math.min(3,zoom*1.25);draw()}};$('zoomOut').onclick=()=>{if(img){zoom=Math.max(.15,zoom/1.25);draw()}};$('fit').onclick=()=>{if(img){zoom=Math.min(1,950/img.width,650/img.height);draw()}};
function detectObject(){const w=img.width,h=img.height, off=document.createElement('canvas');off.width=w;off.height=h;const c=off.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0);const data=c.getImageData(0,0,w,h).data, n=w*h, mask=new Uint8Array(n), seen=new Uint8Array(n), t=Number($('threshold').value);
 // Estimate background from image corners and classify pixels sufficiently darker/different.
 const corners=[0,w-1,(h-1)*w,h*w-1], bg=[0,0,0];corners.forEach(i=>{for(let k=0;k<3;k++)bg[k]+=data[i*4+k]/4});
 for(let i=0;i<n;i++){let d=0;for(let k=0;k<3;k++)d+=(data[i*4+k]-bg[k])**2;mask[i]=Math.sqrt(d)>t?1:0}
 // Largest 8-connected component; cap queue by pixel count.
 let best=[], q=new Int32Array(n);for(let i=0;i<n;i++){if(!mask[i]||seen[i])continue;let head=0,tail=0;q[tail++]=i;seen[i]=1;let comp=[];while(head<tail){const p=q[head++];comp.push(p);const x=p%w,y=(p/w)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;let xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;let j=yy*w+xx;if(mask[j]&&!seen[j]){seen[j]=1;q[tail++]=j}}}if(comp.length>best.length)best=comp}
 if(best.length<Math.max(300,n*.001))throw Error('Objet non détecté. Diminuez le seuil ou choisissez une photo plus contrastée.');
 const set=new Set(best), boundary=[];for(const p of best){const x=p%w,y=(p/w)|0;if(x===0||y===0||x===w-1||y===h-1||!set.has(p-1)||!set.has(p+1)||!set.has(p-w)||!set.has(p+w))boundary.push({x,y})}
 // angular sort around centroid gives a displayable polygon approximation
 let cx=0,cy=0;boundary.forEach(p=>{cx+=p.x;cy+=p.y});cx/=boundary.length;cy/=boundary.length;
 boundary.sort((a,b)=>Math.atan2(a.y-cy,a.x-cx)-Math.atan2(b.y-cy,b.x-cx));
 const step=Math.max(1,Number($('step').value)||3), sampled=[];for(let i=0;i<boundary.length;i+=step)sampled.push(boundary[i]);
 // Estimate the bilateral symmetry axis by minimizing reflected-boundary distance.
 const cell=6, grid=new Map();boundary.forEach(p=>{const k=Math.floor(p.x/cell)+','+Math.floor(p.y/cell);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)});
 function mirrorScore(deg){const a=deg*Math.PI/180,ux=Math.sin(a),uy=-Math.cos(a);let sum=0,count=0;const stride=Math.max(1,Math.floor(sampled.length/500));for(let z=0;z<sampled.length;z+=stride){const p=sampled[z],dx=p.x-cx,dy=p.y-cy,dot=dx*ux+dy*uy,rx=cx+2*dot*ux-dx,ry=cy+2*dot*uy-dy,gx=Math.floor(rx/cell),gy=Math.floor(ry/cell);let md=30;for(let yy=gy-2;yy<=gy+2;yy++)for(let xx=gx-2;xx<=gx+2;xx++){const ar=grid.get(xx+','+yy);if(ar)for(const q of ar)md=Math.min(md,Math.hypot(q.x-rx,q.y-ry))}sum+=Math.min(md,30);count++}return sum/count}
 let bestAngle=0,bestScore=Infinity;for(let a=-45;a<=45;a++){const sc=mirrorScore(a);if(sc<bestScore){bestScore=sc;bestAngle=a}}
 return {contour:sampled,cx,cy,w,h,area:best.length,symmetryAngle:bestAngle,symmetryScore:bestScore};
}
function axisLine(){const a=Number($('angle').value)*Math.PI/180, cx=detected.cx+Number($('shift').value)*(scale||1),cy=detected.cy, L=Math.max(img.width,img.height);return{x1:cx-Math.sin(a)*L,y1:cy-Math.cos(a)*L,x2:cx+Math.sin(a)*L,y2:cy+Math.cos(a)*L}}
function recompute(){if(!detected||!scale)return;const ax=axisLine(),vx=ax.x2-ax.x1,vy=ax.y2-ax.y1;let hits=[];for(let i=0;i<detected.contour.length;i++){const p=detected.contour[i],cross=(p.x-ax.x1)*vy-(p.y-ax.y1)*vx;if(Math.abs(cross)<Math.max(1,scale*.8))hits.push(p)}
 // origin: intersection approximated by the uppermost contour point nearest the axis.
 const near=detected.contour.map(p=>({p,d:Math.abs((p.x-ax.x1)*vy-(p.y-ax.y1)*vx)/Math.hypot(vx,vy)})).sort((a,b)=>a.d-b.d).slice(0,Math.max(5,Math.floor(detected.contour.length*.06)));
 const origin=near.map(o=>o.p).sort((a,b)=>a.y-b.y)[0];detected.origin=origin;
 const theta=Math.atan2(vx,-vy), c=Math.cos(theta),s=Math.sin(theta), x0=origin.x,y0=origin.y;
 coords=detected.contour.map((p,i)=>{const dx=p.x-x0,dy=p.y-y0;return{n:i+1,x:(dx*c-dy*s)/scale,y:(dx*s+dy*c)/scale}});accepted=false;setStatus('decision','Contour calculé : vérifiez visuellement avant validation.');$('pointCount').textContent=coords.length;$('scaleValue').textContent=scale.toFixed(3);$('originValue').textContent=`${origin.x.toFixed(1)} ; ${origin.y.toFixed(1)}`;
 const tbody=$('coords');tbody.innerHTML='';coords.forEach(p=>{const tr=document.createElement('tr');tr.innerHTML=`<td>${p.n}</td><td>${p.x.toFixed(2)}</td><td>${p.y.toFixed(2)}</td>`;tbody.appendChild(tr)});draw();updateButtons()}
$('detect').onclick=()=>{if(!img)return alert('Chargez une photo.');if(!scale)return alert('Calibrez d’abord l’échelle avec deux graduations.');try{detected=detectObject();$('angle').value=detected.symmetryAngle;$('shift').value=0;$('angleVal').textContent=detected.symmetryAngle+'°';$('shiftVal').textContent='0,0';setStatus('detectStatus',`Objet isolé : ${detected.area.toLocaleString('fr-FR')} pixels. Axe de symétrie estimé à ${detected.symmetryAngle}° (score ${detected.symmetryScore.toFixed(1)} px). Contrôlez le contour orange et corrigez l’axe si besoin.`);recompute()}catch(e){setStatus('detectStatus',e.message)}};
$('refresh').onclick=()=>{if(detected)recompute()};
$('accept').onclick=()=>{if(!coords.length)return;accepted=true;saved={application:'oursin_gpt',image:imageName,created:new Date().toISOString(),scale_px_per_mm:scale,axis_angle_deg:Number($('angle').value),origin_px:detected.origin,coordinates_mm:coords};try{localStorage.setItem('oursin_gpt_last',JSON.stringify(saved))}catch(e){}setStatus('decision','Contour VALIDÉ. Données enregistrées localement ; exports disponibles.');updateButtons()};
$('reject').onclick=()=>{accepted=false;detected=null;coords=[];$('coords').innerHTML='<tr><td colspan="3">Contour refusé.</td></tr>';setStatus('decision','Contour refusé. Modifiez le seuil ou recommencez.');draw();updateButtons()};
function updateButtons(){const ok=!!(coords.length&&detected);$('accept').disabled=!ok;$('reject').disabled=!ok;['csv','json','svg'].forEach(id=>$(id).disabled=!accepted)}
function download(name,blob){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('csv').onclick=()=>{if(!accepted)return;download('oursin_contour.csv',new Blob(['numero;x_mm;y_mm\n'+coords.map(p=>`${p.n};${p.x.toFixed(3)};${p.y.toFixed(3)}`).join('\n')],{type:'text/csv;charset=utf-8'}))};
$('json').onclick=()=>{if(accepted)download('oursin_contour.json',new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}))};
$('svg').onclick=()=>{if(!accepted)return;const pts=coords.map(p=>`${p.x},${p.y}`).join(' ');download('oursin_contour.svg',new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${Math.min(...coords.map(p=>p.x))} ${Math.min(...coords.map(p=>p.y))} ${Math.max(...coords.map(p=>p.x))-Math.min(...coords.map(p=>p.x))} ${Math.max(...coords.map(p=>p.y))-Math.min(...coords.map(p=>p.y))}"><polygon points="${pts}" fill="none" stroke="#d88a00" stroke-width=".3"/></svg>`],{type:'image/svg+xml'}))};
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./brise-caches.js').catch(()=>{}));

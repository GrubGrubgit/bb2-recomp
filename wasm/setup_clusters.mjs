import fs from 'node:fs';
var a=fs.readFileSync(process.argv[2]);
var b=fs.readFileSync(process.argv[3]);
var W=256,H=224;
var diff=new Uint8Array(W*H);
for(var y=0;y<H;y++)for(var x=0;x<W;x++){var i=(y*W+x)*4;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])diff[y*W+x]=1;}
var seen=new Uint8Array(W*H);
var n=0;
for(var sy=0;sy<H;sy++)for(var sx=0;sx<W;sx++){if(!diff[sy*W+sx]||seen[sy*W+sx])continue;var minx=sx,maxx=sx,miny=sy,maxy=sy,c=0;var st=[[sx,sy]];seen[sy*W+sx]=1;while(st.length){var p=st.pop();var px=p[0],py=p[1];c++;if(px<minx)minx=px;if(px>maxx)maxx=px;if(py<miny)miny=py;if(py>maxy)maxy=py;var nb=[[px+1,py],[px-1,py],[px,py+1],[px,py-1]];for(var k=0;k<4;k++){var nx=nb[k][0],ny=nb[k][1];if(nx<0||ny<0||nx>=W||ny>=H)continue;if(diff[ny*W+nx]&&!seen[ny*W+nx]){seen[ny*W+nx]=1;st.push([nx,ny]);}}}
console.log('cl'+(n++)+': x'+minx+'-'+maxx+' y'+miny+'-'+maxy+' px='+c);}
console.log('DONE clusters');

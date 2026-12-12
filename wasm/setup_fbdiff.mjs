import fs from 'node:fs';
var a=fs.readFileSync(process.argv[2]);
var b=fs.readFileSync(process.argv[3]);
var minx=999,miny=999,maxx=-1,maxy=-1,n=0;
for(var y=0;y<224;y++)for(var x=0;x<256;x++){var i=(y*256+x)*4;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]){n++;if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}}
console.log('diffpx='+n+' box x'+minx+'-'+maxx+' y'+miny+'-'+maxy);
for(var yy=0;yy<224;yy+=28){var line='';for(var xx=0;xx<256;xx+=16){var c=0;for(var y2=yy;y2<yy+28&&y2<224;y2++)for(var x2=xx;x2<xx+16&&x2<256;x2++){var j=(y2*256+x2)*4;if(a[j]!==b[j]||a[j+1]!==b[j+1]||a[j+2]!==b[j+2]){c++;break;}}line+=c>0?'X':'.';}
console.log('y'+yy+': '+line);}
console.log('DONE fbdiff');

import fs from 'node:fs';
var vram=fs.readFileSync(process.argv[2]);
function W(byteAddr){return vram[byteAddr]|(vram[byteAddr+1]<<8);}
var bases=[0x4000,0x5000,0x5c00];
var names=['BG1','BG2','BG3'];
for(var b=0;b<3;b++){var minr=99,maxr=-1,minc=99,maxc=-1,n=0;for(var r=0;r<32;r++)for(var c=0;c<32;c++){var w=W(bases[b]+(r*32+c)*2);var t=w&0x3ff;if(t>=0x100){n++;if(r<minr)minr=r;if(r>maxr)maxr=r;if(c<minc)minc=c;if(c>maxc)maxc=c;}}console.log(names[b]+' cells>=0x100: '+n+' rows '+minr+'-'+maxr+' cols '+minc+'-'+maxc);}
var cells=[];
for(var r2=10;r2<22;r2++){var line='';for(var c2=8;c2<28;c2++){var w2=W(0x4000+(r2*32+c2)*2);var t2=w2&0x3ff;if(t2>=0x100)line+=t2.toString(16)+', ';else line+='.... ';}
console.log('BG1 r'+r2+': '+line);}
console.log('DONE mapscan');

import fs from 'node:fs';
var vram=fs.readFileSync(process.argv[2]);
function W(byteAddr){return vram[byteAddr]|(vram[byteAddr+1]<<8);}
var bases=[0x4000,0x5000,0x5c00];
var names=['BG1','BG2','BG3'];
for(var b=0;b<3;b++){var list=[];for(var r=0;r<32;r++)for(var c=0;c<32;c++){var w=W(bases[b]+(r*32+c)*2);var t=w&0x3ff;if(t>=0x100&&t<0x200)list.push('r'+r+'c'+c+'='+w.toString(16));}console.log(names[b]+' fontcells('+list.length+'): '+list.slice(0,60).join(' '));}
console.log('DONE mapscan2');

import fs from 'node:fs';
import path from 'node:path';
var dir = process.argv[2] || 'out/fontdump';
for (var t=0;t<2;t++){ var tag=t===0?'title':'options';
for (var L=0;L<2;L++){ var layer=L===0?'bg1map':'bg2map';
var map=JSON.parse(fs.readFileSync(path.join(dir,tag+'.'+layer+'.json'),'utf8'));
console.log('== '+tag+' '+layer);
for(var r=0;r<32;r++){ var row=[]; var any=false;
for(var c=0;c<32;c++){ var w=map[r*32+c]; if(w!==0) any=true; row.push(w.toString(16).padStart(4,'0')); }
if(any) console.log('r'+String(r).padStart(2,'0')+': '+row.join(' '));
}}}

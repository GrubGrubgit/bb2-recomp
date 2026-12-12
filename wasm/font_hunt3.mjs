import fs from 'node:fs';
import path from 'node:path';
var dir=process.argv[2]||'out/fontdump';
var CANDS=['NORMAL','BATTLE','PASSWORD','BOMBERMAN','COM LEVEL','COM','LEVEL','G-BOMBER','SINGLE','TAG','PLAYER','OPTION','STAGE','TIME','MAN','COM','1P','2P','3P','4P','ON','OFF','PRESS','START','BATTLE GAME','ROUND','DRAW'];
for(var t=0;t<1;t++){var tag='options';
var map=JSON.parse(fs.readFileSync(path.join(dir,tag+'.bg3map.json'),'utf8'));
for(var r=0;r<32;r++){var tiles=[];for(var c=0;c<32;c++)tiles.push(map[r*32+c]&0x3ff);
for(var s=0;s<CANDS.length;s++){var str=CANDS[s];
for(var st=0;st+str.length<=32;st++){var base=tiles[st]-str.charCodeAt(0);var ok=true;
for(var i=1;i<str.length;i++){if(tiles[st+i]-str.charCodeAt(i)!==base){ok=false;break;}}
if(ok)console.log(tag,'bg3 r'+r+' c'+st+' base='+base+'(0x'+(base>>>0).toString(16)+') '+JSON.stringify(str));}}}}
var v=fs.readFileSync(path.join(dir,'options.vram.bin'));
var base3=0x5000*2;
function g2(t){var o=[];for(var r=0;r<8;r++){var b0=v[base3+t*16+r*2],b1=v[base3+t*16+r*2+1];var l='';for(var x=0;x<8;x++){var px=((b0>>(7-x))&1)|(((b1>>(7-x))&1)<<1);l+=' .o#'.charAt(px);}o.push(l);}return o;}
var map2=JSON.parse(fs.readFileSync(path.join(dir,'options.bg3map.json'),'utf8'));
var seen={},list=[];for(var r2=0;r2<=6;r2++)for(var c2=0;c2<32;c2++){var tt=map2[r2*32+c2]&0x3ff;if(tt!==0&&!seen[tt]){seen[tt]=1;list.push(tt);}}
list.sort(function(a,b){return a-b;});
console.log('distinct rows0-6: '+list.map(function(t){return '0x'+t.toString(16);}).join(' '));
list.forEach(function(t){console.log('T0x'+t.toString(16)+':');g2(t).forEach(function(l){console.log(' '+l);});});

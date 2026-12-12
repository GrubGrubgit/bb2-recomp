// font_hunt.mjs: arithmetic font correlation (tile[i]-code[i]==const) over both maps, both stops.
import fs from 'node:fs';
import path from 'node:path';
var dir = process.argv[2] || 'out/fontdump';
var romPath = process.argv[3];
var rom = romPath ? fs.readFileSync(romPath) : null;
var CANDS = ['NORMAL','BATTLE','PASSWORD','BOMBERMAN','COM LEVEL','G-BOMBER','SINGLE','TAG','PLAYER','OPTION','STAGE','TIME','LEVEL','COM','MAN','1P','2P','3P','4P','ON','OFF','HUDSON','PRESS','START','SELECT','ROUND','DRAW','SUDDEN','DEATH'];
var bases = {};
for (var t=0;t<2;t++){ var tag = t===0?'title':'options';
  var vram = fs.readFileSync(path.join(dir,tag+'.vram.bin'));
  for (var L=0;L<2;L++){ var layer = L===0?'bg1map':'bg2map';
    var map = JSON.parse(fs.readFileSync(path.join(dir,tag+'.'+layer+'.json'),'utf8'));
    for(var r=0;r<32;r++){ var tiles=[]; for(var c=0;c<32;c++) tiles.push(map[r*32+c]&0x3ff);
      for(var s=0;s<CANDS.length;s++){ var str=CANDS[s];
        for(var st=0; st+str.length<=32; st++){
          var base = tiles[st]-str.charCodeAt(0); var ok=true;
          for(var i=1;i<str.length;i++){ if(tiles[st+i]-str.charCodeAt(i)!==base){ok=false;break;} }
          if(ok){ console.log(tag,layer,'r'+r,'c'+st,'base='+base+'(0x'+(base>>>0).toString(16)+')',JSON.stringify(str)); bases[''+base]=(bases[''+base]||0)+1; }
}}}}}
console.log('--- distinct bases:',JSON.stringify(bases));
if(rom){ var keys=Object.keys(bases);
  for(var k=0;k<keys.length;k++){ var b=+keys[k]; if(b<0||b>1024) continue;
    var run=Buffer.alloc(96*32);
    for(var ti=0;ti<96;ti++){ var off=((b+ti)%1024)*32; for(var bi=0;bi<32;bi++) run[ti*32+bi]=vram[off+bi]; }
    var at=rom.indexOf(run.slice(0,64*32));
    console.log('rom search base='+b+': '+(at>=0?('HIT at file offset 0x'+at.toString(16)):'no contiguous 2KB run')); }
  var w=fs.readFileSync(path.join(dir,'title.wram1c.bin'));
  var hx=[]; for(var i=0;i<128;i++) hx.push(w[i].toString(16).padStart(2,'0'));
  console.log('wram1c[0..127]: '+hx.join(' '));
}

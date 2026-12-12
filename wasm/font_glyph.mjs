import fs from 'node:fs';
import path from 'node:path';
var dir=process.argv[2]||'out/fontdump';
function load(tag){return{v:fs.readFileSync(path.join(dir,tag+'.vram.bin')),m1:JSON.parse(fs.readFileSync(path.join(dir,tag+'.bg1map.json'),'utf8')),m2:JSON.parse(fs.readFileSync(path.join(dir,tag+'.bg2map.json'),'utf8'))};}
function collect(map,r0,r1,c0,c1,skip){var s={};for(var r=r0;r<=r1;r++)for(var c=c0;c<=c1;c++){var t=map[r*32+c]&0x3ff;if(t===skip)continue;s[t]=1;}return Object.keys(s).map(Number).sort(function(a,b){return a-b;});}
function render(v,t){var o=[];for(var r=0;r<8;r++){var l='';for(var x=0;x<8;x++){var b0=v[t*32+r*2],b1=v[t*32+r*2+1],b2=v[t*32+16+r*2],b3=v[t*32+16+r*2+1];var px=((b0>>(7-x))&1)|(((b1>>(7-x))&1)<<1)|(((b2>>(7-x))&1)<<2)|(((b3>>(7-x))&1)<<3);l+=' .o#'.charAt(px>3?3:px);}o.push(l);}return o;}
var jobs=[['titlemenu','x',''],['titlemenu','x2',''],['options','x3','']];
var T=load('titlemenu'),O=load('options');
function show(name,v,tiles){console.log('== '+name+' ('+tiles.length+' tiles)');tiles.slice(0,120).forEach(function(t){console.log('T0x'+t.toString(16)+':');render(v,t).forEach(function(l){console.log(' '+l);});});}
var tt1=collect(T.m1,0,31,0,31,0);
var tt2=collect(T.m2,0,31,0,31,0);
show('titlemenu.bg1.nonzero',T.v,tt1.filter(function(t){return t!==0}));
show('titlemenu.bg2.nonzero',T.v,tt2.filter(function(t){return t!==0}));
var ot=collect(O.m2,0,15,0,31,0);
show('options.bg2.rows0-15',O.v,ot);

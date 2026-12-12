import fs from 'node:fs';
var a=fs.readFileSync(process.argv[2]);
var b=fs.readFileSync(process.argv[3]);
var cnt=0;
for(var i=0;i<0x8000;i++){var wa=a[i*2]|(a[i*2+1]<<8);var wb=b[i*2]|(b[i*2+1]<<8);if(wa!==wb){var byteA=i*2;var map=byteA>=0x4000&&byteA<0x4800?'BG1':(byteA>=0x5000&&byteA<0x5800?'BG2':(byteA>=0x5c00&&byteA<0x6400?'BG3':'oth'));var cell='';if(map!=='oth'){var ci=(byteA-(map==='BG1'?0x4000:(map==='BG2'?0x5000:0x5c00)))/2;cell=' r'+Math.floor(ci/32)+'c'+(ci%32);}console.log('word0x'+i.toString(16)+' '+map+cell+' '+wa.toString(16)+'->'+wb.toString(16));cnt++;}}
console.log('total='+cnt);

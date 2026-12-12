import fs from 'node:fs';
var files=['setup_s_opb','setup3_d0','setup4_x0','setup_s_st0','setup3_toptS','setup5_z0','setup3_m0','setup5_y0'];
var dirs=['out','out','out','out','out','out','out','out'];
for(var i=0;i<files.length;i++){var d=fs.readFileSync('out/'+files[i]+'.bin');var tb='';for(var a=0x1c80;a<0x1c90;a++)tb+=d[a].toString(16)+',';console.log(files[i]+' 1ca5='+d[0x1ca5]+' 1ca7='+d[0x1ca7]+' 1ca9='+d[0x1ca9]+' 1cab='+d[0x1cab]+' 1ccb='+d[0x1ccb]+' 1cc7='+d[0x1cc7]+' 1cc9='+d[0x1cc9]+' 1ccd='+d[0x1ccd]+' w24='+d[0x24]+' w3e='+d[0x3e]+' tb='+tb);}
console.log('DONE sig');

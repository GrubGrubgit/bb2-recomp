import fs from 'node:fs';
var a=fs.readFileSync(process.argv[2]);
var b=fs.readFileSync(process.argv[3]);
var c=fs.readFileSync(process.argv[4]);
var w0=parseInt(process.argv[5]||'0');
var w1=parseInt(process.argv[6]||'131072');
var cnt=0;
for(var i=w0;i<w1&&i<a.length;i++){if(a[i]!==b[i]||b[i]!==c[i]||a[i]!==c[i]){if(a[i]<32&&b[i]<32&&c[i]<32){console.log('0x'+i.toString(16)+' '+a[i]+'/'+b[i]+'/'+c[i]);cnt++;}}}
console.log('small3='+cnt);

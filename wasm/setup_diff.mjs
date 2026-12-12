import fs from 'node:fs';
var a=fs.readFileSync(process.argv[2]);
var b=fs.readFileSync(process.argv[3]);
var smallOnly=process.argv[4]==='small';
var cnt=0, shown=0;
for(var i=0;i<a.length&&i<b.length;i++){if(a[i]!==b[i]){var ok=!smallOnly||(a[i]<32&&b[i]<32);if(ok){if(shown<120)console.log('0x'+i.toString(16)+' '+a[i]+'->'+b[i]);shown++;}cnt++;}}
console.log('total='+cnt+' shown='+shown);

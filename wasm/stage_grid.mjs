import fs from "node:fs";
var bins=[];
for(var s=0;s<8;s++) bins.push(fs.readFileSync("wram_stage"+s+".bin"));
var N=bins[0].length;
var runs=[];
var i=0x19000;
while(i<0x1c000){
var v0=bins[0][i];
var diff=false;
for(var s=1;s<8;s++){if(bins[s][i]!==v0){diff=true;break;}}
if(!diff){i++;continue;}
var j=i;
while(j<0x1c000){var w0=bins[0][j];var d=false;for(var t=1;t<8;t++){if(bins[t][j]!==w0){d=true;break;}}if(!d)break;j++;}
runs.push([i,j-1,j-i]);
i=j;
}
for(var k=0;k<runs.length;k++){console.log("0x"+runs[k][0].toString(16)+"..0x"+runs[k][1].toString(16)+" len="+runs[k][2]);}
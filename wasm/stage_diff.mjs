import fs from "node:fs";
var bins=[];
for(var s=0;s<8;s++) bins.push(fs.readFileSync("wram_stage"+s+".bin"));
var N=bins[0].length;
var runs=[];
var i=0;
while(i<N){
var v0=bins[0][i];
var diff=false;
for(var s=1;s<8;s++){if(bins[s][i]!==v0){diff=true;break;}}
if(!diff){i++;continue;}
var j=i;
while(j<N){var w0=bins[0][j];var d=false;for(var t=1;t<8;t++){if(bins[t][j]!==w0){d=true;break;}}if(!d)break;j++;}
runs.push([i,j-1,j-i]);
i=j;
}
console.log("varying runs: "+runs.length);
runs.sort(function(a,b){return b[2]-a[2];});
for(var k=0;k<Math.min(20,runs.length);k++){
var r=runs[k];
console.log("run 0x"+r[0].toString(16)+"..0x"+r[1].toString(16)+" len="+r[2]);
for(var s=0;s<8;s++){
var vals=[];
for(var b=r[0];b<=Math.min(r[1],r[0]+15);b++) vals.push(bins[s][b].toString(16));
console.log(" s"+s+": "+vals.join(" "));
}
}
import fs from "node:fs";
var bins=[];
for(var s=0;s<8;s++) bins.push(fs.readFileSync("wram_stage"+s+".bin"));
function row(base,r){var o=[];for(var i=0;i<34;i++){o.push(bins[0][base+r*64+i].toString(16));}return o.join(" ");}
for(var s of [0,1,4]){
console.log("== stage "+s+" ==");
for(var r=0;r<13;r++){var o=[];for(var i=0;i<34;i+=2){o.push(bins[s][106688+r*64+i].toString(16)+"/"+bins[s][106689+r*64+i].toString(16));}console.log(o.join(" "));}
}
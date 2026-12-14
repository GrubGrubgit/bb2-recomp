// Item80: per-stage item census via COM sapper (stage-agnostic).
// Usage: node item80.mjs <wasm> <rom> [stage]  (no stage = all 0..7)
// For each stage: boot (0x1ccd=stage), settle 250f, then 15x100f parked idle.
// Each snap: bright, oamN, staging-00 list, map-1600 list, mapdiff vs prev.
// Drops are global (COM/G-BOMBER clears also drop), so COM working for us.
// P1 parks at spawn; if P1 dies round resets (fresh map) — log notes it.
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var onlyStage = (process.argv[4]!==undefined)?parseInt(process.argv[4],10):-1;
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10,W=0x40,N=0x10,E=0x80;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S]];
var custom=[];
(function(){var f=1750;var seq=[D,D,R,R,D,R,R,S];
  seq.forEach(function(p){custom.push([f,f+8,p]);f+=20;});})();
var tail=[[2010,2022,R],[2130,2142,R],[2250,2262,R],[2370,2382,D],[2430,2442,R],[2550,2562,R],[2670,2682,D],[3090,3102,D],[3150,3162,R],[3300,3315,S]];
var menuSched=sched.concat(custom,tail);
function menuPad(f){for(var k=0;k<menuSched.length;k++){var s=menuSched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var G1=0x1a0c0;
function H(x){return ('0000'+(x&0xffff).toString(16)).slice(-4);}
function runStage(stage){
  console.log('=== STAGE '+stage+' ===');
  var mod=new WebAssembly.Module(wasmBuf);
  var env={};
  WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){
    var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;
    env[imp.name]=function(){if(r===2)return 0n;return 0;};
  });
  var ex=new WebAssembly.Instance(mod,{env:env}).exports;
  var mem=function(){return new Uint8Array(ex.memory.buffer);};
  if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
  var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
  ex.bb_boot(rp,romBuf.length);
  for(var f=1;f<3450;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_set_pad(1,0);ex.bb_run_frame();}
  ex.bb_dbg_wram_set(0x1ccd,stage);
  for(var g=3450;g<=3465;g++){ex.bb_set_pad(0,S);ex.bb_set_pad(1,0);ex.bb_run_frame();}
  for(var h=3466;h<=4920;h++){ex.bb_set_pad(0,0);ex.bb_set_pad(1,0);ex.bb_run_frame();}
  function fb(){var m=mem();var ptr=ex.bb_video_ptr();return Buffer.from(m.subarray(ptr,ptr+256*224*4));}
  function bright(){
    var px=fb();var n=0;
    for(var y=30;y<220;y++)for(var x=8;x<248;x++){
      var o=(y*256+x)*4;
      if(px[o]>200&&px[o+1]>200&&px[o+2]>150)n++;
    }
    return n;
  }
  function oamN(){
    var n=0;
    for(var e=0;e<128;e++){
      var w0=ex.bb_dbg_oam_word(e*2)&0xffff,w1=ex.bb_dbg_oam_word(e*2+1)&0xffff;
      var x=w0&0xff,y=(w0>>8)&0xff,t=w1&0xff,a=(w1>>8)&0xff;
      if(x===0&&y===0&&t===0&&a===0)continue;
      if(x===255&&y===224)continue;
      n++;
    }
    return n;
  }
  var bgBase=ex.bb_dbg_bg2map()&0x7fff;
  function snapMap(){
    var a=new Uint16Array(1024);
    for(var k=0;k<1024;k++)a[k]=ex.bb_dbg_vram_word(bgBase+k)&0xffff;
    return a;
  }
  function stage00(){
    var out=[];
    for(var r=0;r<13;r++)for(var c=0;c<17;c++){
      var t=ex.bb_dbg_wram_byte(G1+r*0x40+c*2)&0xff;
      if(t===0x00)out.push('('+r+','+c+')');
    }
    return out;
  }
  function map1600(M){
    var out=[];
    for(var k=0;k<1024;k++){
      if(M[k]===0x1600){
        var r=Math.floor(k/32)-3,c=k%32;
        if(r>=0&&r<13&&c>=0&&c<17)out.push('('+r+','+c+')');
        else out.push('k'+k);
      }
    }
    return out;
  }
  function step(d0,frames){for(var k=0;k<frames;k++){ex.bb_set_pad(0,d0);ex.bb_set_pad(1,0);ex.bb_run_frame();}}
  step(0,250);
  // wake COM: round timer/COM sleep until first inputs (spawn findings).
  // Small wiggle (no bombs), then park for sapper phase.
  step(D,20); step(R,20); step(0,20);
  var prev=snapMap();
  console.log('s'+stage+' settle bright='+bright()+' oam='+oamN()+' stage00=['+stage00().join(' ')+'] map1600=['+map1600(prev).join(' ')+']');
  for(var it=0;it<15;it++){
    step(0,100);
    var cur=snapMap();
    var ch=[];
    for(var k=0;k<1024;k++)if(prev[k]!==cur[k])ch.push(k+':'+H(prev[k])+'->'+H(cur[k]));
    var b=bright(),o=oamN();
    var z=stage00(),m=map1600(cur);
    console.log('s'+stage+' f'+((it+1)*100)+' bright='+b+' oam='+o+' diffn='+ch.length+' '+(ch.slice(0,12).join(' ')||'-')+' | 00=['+(z.join(' ')||'-')+'] 1600=['+(m.join(' ')||'-')+']');
    prev=cur;
    if(o<=2){console.log('s'+stage+' P1-dead suspected (oam<=2), breaking to next stage');break;}
  }
  console.log('=== END STAGE '+stage+' ===');
}
if(onlyStage>=0){runStage(onlyStage);}
else{for(var s=0;s<8;s++){runStage(s);}}
console.log('DONE item80');

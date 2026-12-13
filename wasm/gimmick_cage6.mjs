// Device probe G6: (T1) validate player-XY memory addrs on stock ROM;
// (T2) hunt stage-7 grid pattern inside the ROM file bytes (all strides/layouts).
// Usage: node gimmick_cage6.mjs <wasm> <rom>
import fs from 'node:fs';
var wasmBuf = fs.readFileSync(process.argv[2]);
var romBuf = fs.readFileSync(process.argv[3]);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var S=0x08,D=0x20,R=0x80,L=0x40,U=0x10;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S]];
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
var SHOTHOME='/data/data/com.termux/files/home/ai-bridge/session-homes/sess-20261119-185804-32ed';
// ---- T2 first (no emulation needed): ROM pattern hunt ----
(function(){
  var rom=romBuf;
  // s7 distinctive runs (tiles): row3 ring 46 x7 (cols5-11); col4 sides 4c run; row9 4a x7
  function runs(val,n){
    var hs=[];
    for(var i=0;i<rom.length-n;i++){var ok=true;
      for(var k=0;k<n;k++)if(rom[i+k]!==val){ok=false;break;}
      if(ok)hs.push(i);}
    return hs;
  }
  var r46=runs(0x46,7), r4a=runs(0x4a,7), r64=runs(0x64,1);
  console.log('ROM len='+rom.length+' 46x7runs='+r46.length+' 4ax7runs='+r4a.length);
  console.log(' 46x7 first8: '+r46.slice(0,8).map(function(x){return x.toString(16);}).join(','));
  console.log(' 4ax7 first8: '+r4a.slice(0,8).map(function(x){return x.toString(16);}).join(','));
  // strided: tile bytes every 2 (tile+pal), pitch 0x40: check row3 pattern at stride2
  var pat=[0x2c,0x28,0x08,0x0c,0x2e,0x46,0x46,0x46,0x46,0x46,0x46,0x46,0x60,0x0c,0x08,0x28,0x2c];
  var hits=[];
  for(var base=0;base<rom.length-13*0x40;base++){
    var ok=true;
    for(var rr=0;rr<13;rr+=2){ // sparse: check rows 3 and 9 only first
      for(var cc=0;cc<17;cc++){
        var want=(rr===0)?pat[cc]:[0x2c,0x28,0x08,0x0c,0x4e,0x4a,0x4a,0x4a,0x4a,0x4a,0x4a,0x4a,0x62,0x0c,0x08,0x28,0x2c][cc];
        if(rom[base+ (rr===0?3:9)*0x40 + cc*2]!==want){ok=false;break;}
      }
      if(!ok)break;
    }
    if(ok)hits.push(base);
    if(hits.length>=8)break;
  }
  console.log(' strided pitch40 tile+pal s7rows3+9 hits='+hits.length+(hits.length?(' '+hits.map(function(x){return x.toString(16);}).join(',')):''));
})();
// ---- T1: stock s5, drive D, log XY addrs + vision ----
(function(){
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
  for(var f=1;f<3400;f++){ex.bb_set_pad(0,menuPad(f));ex.bb_run_frame();}
  ex.bb_dbg_wram_set(0x1ccd,5);
  for(var g=3400;g<=3415;g++){ex.bb_set_pad(0,S);ex.bb_run_frame();}
  for(var h=3416;h<=4700;h++){ex.bb_set_pad(0,0);ex.bb_run_frame();}
  function xy(){
    var b0=ex.bb_dbg_wram_byte(0x2320)&0xff,b1=ex.bb_dbg_wram_byte(0x2321)&0xff;
    var b2=ex.bb_dbg_wram_byte(0x2322)&0xff,b3=ex.bb_dbg_wram_byte(0x2323)&0xff;
    var c0=ex.bb_dbg_wram_byte(0x2324)&0xff,c1=ex.bb_dbg_wram_byte(0x2325)&0xff;
    var c2=ex.bb_dbg_wram_byte(0x2326)&0xff,c3=ex.bb_dbg_wram_byte(0x2327)&0xff;
    return [(b0|b1<<8|(b2<<16)|(b3<<24))>>>0,(c0|c1<<8|(c2<<16)|(c3<<24))>>>0];
  }
  function vis(){
    var m=mem();var ptr=ex.bb_video_ptr();var px=Buffer.from(m.subarray(ptr,ptr+256*224*4));
    var sx=0,sy=0,n=0;
    for(var y=28;y<224;y++)for(var x=0;x<256;x++){var o=(y*256+x)*4;
      if(px[o]>200&&px[o+1]>200&&px[o+2]>200){sx+=x;sy+=y;n++;}}
    return n?{x:(sx/n).toFixed(1),y:(sy/n).toFixed(1),n:n}:null;
  }
  var lines=[];
  for(var k=0;k<12;k++){
    for(var s2=0;s2<5;s2++){ex.bb_set_pad(0,D);ex.bb_run_frame();}
    var a=xy(),v=vis();
    lines.push('f'+(4700+(k+1)*5)+' xy='+a[0]+','+a[1]+' vis='+(v?v.x+','+v.y+'#'+v.n:'null'));
  }
  console.log(lines.join('\n'));
  var m2=mem();var ptr2=ex.bb_video_ptr();
  var px2=Buffer.from(m2.subarray(ptr2,ptr2+256*224*4));var rgb=Buffer.alloc(256*224*3);
  for(var i=0,j=0;i<px2.length;i+=4,j+=3){rgb[j]=px2[i];rgb[j+1]=px2[i+1];rgb[j+2]=px2[i+2];}
  fs.writeFileSync(SHOTHOME+'/cage6_T1.ppm',Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));
})();
console.log('DONE cage6');

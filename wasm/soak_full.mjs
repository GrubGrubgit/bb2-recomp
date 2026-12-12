import fs from 'node:fs';
import path from 'node:path';
var wasmPath = process.argv[2];
var romPath = process.argv[3];
var outDir = process.argv[4] || '.';
var wasmBuf = fs.readFileSync(wasmPath);
var romBuf = fs.readFileSync(romPath);
var sigToType = {0:0,1:1,3:3,4:4,6:6,7:7,10:10,13:13,14:14,17:17,19:19,20:20,21:21,22:22};
var typeResult = {0:0,1:0,3:1,4:0,6:1,7:0,10:0,13:1,14:0,17:2,19:1,20:2,21:0,22:0};
var importSigs = [0,4,1,1,0,0,0,10,19,1,4,4,4,17,6,4,4,4,0,4,7,20,20,13,19,4,4,14,4,21,4,22,0,3,0,6,7,0];
var mod = new WebAssembly.Module(wasmBuf);
var env = {};
WebAssembly.Module.imports(mod).filter(function(i){return i.kind==='function';}).forEach(function(imp,idx){var s=importSigs[idx];var r=(s!==undefined)?typeResult[sigToType[s]]:0;env[imp.name]=function(){if(r===2)return 0n;return 0;};});
var inst=new WebAssembly.Instance(mod,{env:env});
var ex=inst.exports;
var mem=function(){return new Uint8Array(ex.memory.buffer);};
if(ex.__wasm_call_ctors)ex.__wasm_call_ctors();
var rp=ex.malloc(romBuf.length+64);mem().set(romBuf,rp);
console.log('boot rc='+ex.bb_boot(rp,romBuf.length));
function fnv(){var p=ex.bb_video_ptr();var px=Buffer.from(mem().subarray(p,p+256*224*4));var h=0x811c9dc5;for(var i=0;i<px.length;i++){h^=px[i];h=Math.imul(h,0x01000193);}return (h>>>0).toString(16).padStart(8,'0');}
function shot(n){var p=ex.bb_video_ptr();var px=Buffer.from(mem().subarray(p,p+256*224*4));var rgb=Buffer.alloc(256*224*3);for(var i=0,j=0;i<px.length;i+=4,j+=3){rgb[j]=px[i];rgb[j+1]=px[i+1];rgb[j+2]=px[i+2];}fs.writeFileSync(path.join(outDir,n+'.ppm'),Buffer.concat([Buffer.from('P6\n256 224\n255\n','ascii'),rgb]));}
function wr(a){return ex.bb_dbg_wram_byte(a)&0xff;}
var S=0x08,D=0x20,R=0x80,U=0x10,L=0x40,A=0x100;
var sched=[[380,395,S],[650,662,D],[750,765,S],[1150,1165,S],[1500,1515,S],[1750,1765,S],[1910,1922,R],[2030,2042,R],[2150,2162,R],[2270,2282,D],[2330,2342,R],[2450,2462,R],[2570,2582,D],[2990,3002,D],[3050,3062,R],[3200,3215,S],[3400,3415,S]];
function menuPad(f){for(var k=0;k<sched.length;k++){var s=sched[k];if(f>=s[0]&&f<s[1])return s[2];}return 0;}
function p1pad(f){var m=(f-4700)%240;var w=0;if(m<60)w=R;else if(m<120)w=D;else if(m<180)w=L;else w=U;if(((f-4700)%120)<8)w|=A;return w;}
var F0=4700,F1=13700,N=0x2000;
var dec=new Uint16Array(N),chg=new Uint16Array(N),v0=new Uint8Array(N),v1=new Uint8Array(N),v2=new Uint8Array(N),pr=new Uint8Array(N),started=false,nscan=0;
function scanTick(f){if(f<F0||f>F0+1200||((f-F0)%60)!==0)return;var i,v;if(!started){for(i=0;i<N;i++){v=wr(i);pr[i]=v;v0[i]=v;}started=true;nscan++;return;}for(i=0;i<N;i++){v=wr(i);if(v!==pr[i]){chg[i]++;if(v<pr[i]||(pr[i]===0&&v===255))dec[i]++;}pr[i]=v;}nscan++;if(f===F0+600)for(i=0;i<N;i++)v1[i]=wr(i);if(f===F0+1200)for(i=0;i<N;i++)v2[i]=wr(i);if(((f-F0)%300)===0)console.log('scan f'+f+' n='+nscan);}
function hx(a){return '0x'+a.toString(16);}
for(var f=1;f<=F1;f++){var p=f<F0?menuPad(f):p1pad(f);ex.bb_set_pad(0,p);ex.bb_run_frame();scanTick(f);if(f===3600)console.log('f3600 cfg com='+wr(0x1ca5)+' bat='+wr(0x1ca7)+' time='+wr(0x1ca9)+' gb='+wr(0x1cab));if(f===F0){console.log('f4700-match hash='+fnv()+' com='+wr(0x1ca5)+' bat='+wr(0x1ca7)+' time='+wr(0x1ca9)+' gb='+wr(0x1cab));shot('soak_start');}if(f%300===0&&f>F0)console.log('f'+f+' hash='+fnv());if(f===8300)shot('soak_mid');if(f===11900)shot('soak_zero');if(f===F1){console.log('f13700-final hash='+fnv());shot('soak_end');}}
var repD=[],repC=[];
for(var a=0;a<N;a++){if(dec[a]>=15)repD.push(a);if(chg[a]>=20)repC.push(a);}
console.log('dec15='+repD.length+' chg20='+repC.length);
for(var z=0;z<Math.min(repD.length,25);z++){var ad=repD[z];console.log('DEC '+hx(ad)+' v0='+v0[ad]+' vmid='+v1[ad]+' vend='+v2[ad]+' now='+wr(ad));}
for(var y=0;y<Math.min(repC.length,15);y++){var ad3=repC[y];console.log('CHG '+hx(ad3)+' v0='+v0[ad3]+' vend='+v2[ad3]);}
console.log('DONE soak');

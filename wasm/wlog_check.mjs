import fs from "node:fs";
var p = process.argv[2];
var m = new WebAssembly.Module(fs.readFileSync(p));
var names = [...WebAssembly.Module.exports(m)].map(e=>e.name);
var want = names.filter(n=>n.includes("wlog")||n.includes("romtrace")||n.includes("wrtrace")||n.includes("dbg_rom")||n.includes("dbg_bus"));
console.log(want.join(" "));
console.log("has_wlog_start=" + (names.includes("bb_wlog_start")?1:0));

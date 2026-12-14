// gen_base.js: reads wall_sN.txt (probe18 dumps) -> prints BASE_TABLES JS literal.
import fs from "node:fs";
var out = {};
for (var s = 0; s < 8; s++) {
  var txt = fs.readFileSync("/data/data/com.termux/files/home/storage/AiAgent/bb/wasm/wall_s" + s + ".txt", "utf8");
  var rows = [];
  txt.split("\n").forEach(function (ln) {
    var m = ln.match(/^s\d+ r\d+:(.*)$/);
    if (m) rows.push(m[1].trim().split(/\s+/).map(function (w) { return parseInt(w, 16); }));
  });
  out[s] = rows;
}
console.log("BASE_TABLES=" + JSON.stringify(out) + ";");

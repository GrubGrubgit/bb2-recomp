// disasm_scan.mjs: byte-pattern scan for fixed-length absolute-address ops.
// Usage: node disasm_scan.mjs <rom> <loHex> <hiHex>
// Prints every LDA/LDX/LDY/AND/ORA/EOR/ADC/SBC/CMP/CPX/CPY/BIT/STA/STZ abs+long,
// JSR/JMP abs+long, with file offset + bus guess (HiROM: bus = C0+(F>>15) : 8000+(F&7FFF)).
import fs from "node:fs";
const rom = fs.readFileSync(process.argv[2]);
const lo = parseInt(process.argv[3], 16), hi = parseInt(process.argv[4], 16);
// opcode -> {m: mnemonic, len, kind: load|store|jump, mode}
const T = {
  0x0D: ["ORA abs", 3, "load"], 0x0E: ["ASL abs", 3, "rmw"], 0x0F: ["ORA long", 4, "load"],
  0x1D: ["ORA abs,X", 3, "load"], 0x1E: ["ASL abs,X", 3, "rmw"], 0x1F: ["ORA long,X", 4, "load"],
  0x2C: ["BIT abs", 3, "load"], 0x2D: ["AND abs", 3, "load"], 0x2E: ["ROL abs", 3, "rmw"], 0x2F: ["AND long", 4, "load"],
  0x3D: ["AND abs,X", 3, "load"], 0x3E: ["ROL abs,X", 3, "rmw"], 0x3F: ["AND long,X", 4, "load"],
  0x4D: ["EOR abs", 3, "load"], 0x4E: ["LSR abs", 3, "rmw"], 0x4F: ["EOR long", 4, "load"],
  0x5D: ["EOR abs,X", 3, "load"], 0x5E: ["LSR abs,X", 3, "rmw"], 0x5F: ["EOR long,X", 4, "load"],
  0x6D: ["ADC abs", 3, "load"], 0x6E: ["ROR abs", 3, "rmw"], 0x6F: ["ADC long", 4, "load"],
  0x7D: ["ADC abs,X", 3, "load"], 0x7E: ["ROR abs,X", 3, "rmw"], 0x7F: ["ADC long,X", 4, "load"],
  0x8C: ["STY abs", 3, "store"], 0x8D: ["STA abs", 3, "store"], 0x8E: ["STX abs", 3, "store"], 0x8F: ["STA long", 4, "store"],
  0x99: ["STA abs,Y", 3, "store"], 0x9C: ["STZ abs", 3, "store"], 0x9D: ["STA abs,X", 3, "store"],
  0x9E: ["STZ abs,X", 3, "store"], 0x9F: ["STA long,X", 4, "store"],
  0xAC: ["LDY abs", 3, "load"], 0xAD: ["LDA abs", 3, "load"], 0xAE: ["LDX abs", 3, "load"], 0xAF: ["LDA long", 4, "load"],
  0xB9: ["LDA abs,Y", 3, "load"], 0xBD: ["LDA abs,X", 3, "load"], 0xBC: ["LDY abs,X", 3, "load"],
  0xBE: ["LDX abs,Y", 3, "load"], 0xBF: ["LDA long,X", 4, "load"],
  0xCC: ["CPY abs", 3, "load"], 0xCD: ["CMP abs", 3, "load"], 0xCF: ["CMP long", 4, "load"],
  0xDD: ["CMP abs,X", 3, "load"], 0xDF: ["CMP long,X", 4, "load"], 0xD9: ["CMP abs,Y", 3, "load"],
  0xEC: ["CPX abs", 3, "load"], 0xED: ["SBC abs", 3, "load"], 0xEF: ["SBC long", 4, "load"],
  0xFD: ["SBC abs,X", 3, "load"], 0xFF: ["SBC long,X", 4, "load"], 0xF9: ["SBC abs,Y", 3, "load"],
  0x20: ["JSR abs", 3, "jump"], 0x22: ["JSL long", 4, "jump"], 0x4C: ["JMP abs", 3, "jump"],
  0x5C: ["JMP long", 4, "jump"], 0x6C: ["JMP (abs)", 3, "jump"], 0x7C: ["JMP (abs,X)", 3, "jump"],
  0xFC: ["JSR (abs,X)", 3, "jump"],
};
function bus(file) {
  const b = 0xC0 + (file >> 15), a = 0x8000 + (file & 0x7FFF);
  return b.toString(16) + ":" + a.toString(16);
}
for (let f = lo; f < hi; f++) {
  const op = rom[f];
  const e = T[op];
  if (!e) continue;
  const len = e[1];
  if (f + len - 1 >= hi) break;
  let operand;
  if (len === 3) operand = rom[f + 1] | (rom[f + 2] << 8);
  else operand = rom[f + 1] | (rom[f + 2] << 8) | (rom[f + 3] << 16);
  const astr = len === 3 ? operand.toString(16).padStart(4, "0") : operand.toString(16).padStart(6, "0");
  // bus guess only meaningful for abs (bank unknown); print raw + HiROM file-mirror guess
  console.log(f.toString(16).padStart(6, "0") + " " + e[0] + " $" + astr + "  [codebus~" + bus(f) + "]");
}
console.log("DONE scan");

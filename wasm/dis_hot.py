import sys
sys.path.insert(0, "/data/data/com.termux/files/home/storage/AiAgent/bb/SuperBomberman2SNESRecomp/snesrecomp/recompiler")
from snes65816 import decode_insn, ABS, ABS_X, ABS_Y, LONG, LONG_X, INDIR, INDIR_X

ROM = "/data/data/com.termux/files/home/storage/AiAgent/supmet/rom/bb2/Super Bomberman 2 (USA).sfc"
lo = int(sys.argv[1], 16)
hi = int(sys.argv[2], 16)
data = open(ROM, "rb").read()

LOAD = {"LDA", "LDX", "LDY", "AND", "ORA", "EOR", "ADC", "SBC", "CMP", "CPX", "CPY", "BIT", "TSB", "TRB"}
STORE = {"STA", "STX", "STY", "STZ"}
ABS_MODES = {ABS, ABS_X, ABS_Y, LONG, LONG_X, INDIR, INDIR_X}
MODE_S = {ABS: "abs", ABS_X: "abs,x", ABS_Y: "abs,y", LONG: "long", LONG_X: "long,x", INDIR: "(abs)", INDIR_X: "(abs,x)"}

m, x = 1, 1
off = lo
nhit = 0
while off < hi:
    ins = decode_insn(data, off, 0x8000 + (off & 0x7FFF), 0xC0, m, x)
    if ins is None:
        off += 1
        continue
    if ins.mnem in ("REP", "SEP"):
        op = ins.operand & 0xFF
        if ins.mnem == "REP":
            if op & 0x20: m = 0
            if op & 0x10: x = 0
        else:
            if op & 0x20: m = 1
            if op & 0x10: x = 1
    if ins.mode in ABS_MODES and (ins.mnem in LOAD or ins.mnem in STORE):
        tag = "" if ins.mnem in LOAD else " [store]"
        print("%06x %-4s %-7s $%x%s" % (off, ins.mnem, MODE_S[ins.mode], ins.operand, tag))
        nhit += 1
    off += ins.length
print("DONE dis_hot %x-%x hits=%d" % (lo, hi, nhit))

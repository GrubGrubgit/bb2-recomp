import sys
sys.path.insert(0, "/data/data/com.termux/files/home/storage/AiAgent/bb/SuperBomberman2SNESRecomp/snesrecomp/recompiler")
from snes65816 import decode_insn
ROM = "/data/data/com.termux/files/home/storage/AiAgent/supmet/rom/bb2/Super Bomberman 2 (USA).sfc"
data = open(ROM, "rb").read()
def bus_to_file(bank, addr):
    return ((bank - 0xC0) * 0x10000 + addr) if bank >= 0xC0 else None
pc = sys.argv[1].strip()
n = int(sys.argv[2]) if len(sys.argv) > 2 else 40
bank = int(pc[:2], 16); addr = int(pc[2:], 16)
fo = bus_to_file(bank, addr)
m, x = 1, 1
off = fo
for i in range(n):
    ins = decode_insn(data, off, 0x8000 + (off & 0x7FFF), 0xC0, m, x)
    if ins is None:
        print("  %06x db %02x" % (off, data[off])); off += 1; continue
    print("  %06x %-4s mode=%d op=$%x len=%d" % (off, ins.mnem, ins.mode, ins.operand, ins.length))
    if ins.mnem == "REP":
        if ins.operand & 0x20: m = 0
        if ins.operand & 0x10: x = 0
    elif ins.mnem == "SEP":
        if ins.operand & 0x20: m = 1
        if ins.operand & 0x10: x = 1
    off += ins.length
print("DONE")

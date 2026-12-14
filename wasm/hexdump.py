import sys
rom = sys.argv[1]
lo = int(sys.argv[2], 16)
hi = int(sys.argv[3], 16)
d = open(rom, 'rb').read()
for o in range(lo, hi, 16):
    chunk = d[o:o+16]
    print('%06x ' % o + ' '.join('%02x' % b for b in chunk))

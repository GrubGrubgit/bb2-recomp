#!/bin/sh
set -eu
BB=/data/data/com.termux/files/home/storage/AiAgent/bb
PROJ=$BB/SuperBomberman2SNESRecomp
FW=$PROJ/snesrecomp
SC=$FW/external/shared-cores
OUT=$BB/wasm/out
mkdir -p $OUT
IDIR=$PROJ/build/snesrecomp_rom_identity
CFLAGS="-O2 -ffreestanding -nostdlib -fno-builtin -I$BB/wasm/shim -I$BB/wasm -I$PROJ/src -I$PROJ/src/gen -I$FW/runner/src -I$IDIR -I$SC/recomp-persistence-core/include -I$SC/recomp-mod-core/include -I$SC/recomp-input-core/include -I$SC/recomp-diagnostics-core/include -DBB2_WASM=1 -DSNESRECOMP_TRACE=0"
OBJS=""
c() {
  mkdir -p $(dirname $OUT/$2)
  clang --target=wasm32-unknown-unknown $CFLAGS -c $1 -o $OUT/$2
  OBJS="$OBJS $OUT/$2"
}
G=$PROJ/src/gen
for f in bank00_v2 bank40_v2 bank80_v2 bankc0_v2 dispatch_v2 module_v2 source_reads_v2 unresolved_stubs_v2; do
  if [ -f $G/$f.c ]; then c $G/$f.c gen/$f.o; fi
done
c $PROJ/src/gen_stubs.c game/gen_stubs.o
c $PROJ/src/game_rtl.c game/game_rtl.o
c $PROJ/src/host_contract.c game/host_contract.o
R=$FW/runner/src
for f in common_cpu_infra common_rtl program_module program_sources rom_image_verify rom_identity sha1 sha256 crc32 snapshot_guard generic_frame_driver beam_frame_driver beam_frame_driver_state content_variant guarded_patch execution_mode mod_audio mod_hook mod_provider_compose mod_operand host_mesh host_mesh_builder framedump; do
  if [ -f $R/$f.c ]; then c $R/$f.c rt/$f.o; fi
done
# cpu_state defines the guest bus read; rename its definition so our tap
# (bb_romtrace.c, compiled with normal flags) interposes as `cpu_read8`.
CFLAGS_SAVE="$CFLAGS"; CFLAGS="$CFLAGS -Dcpu_read8=bb_real_cpu_read8 -Dcpu_write8=bb_real_cpu_write8 -Dcpu_write16=bb_real_cpu_write16"; c $R/cpu_state.c rt/cpu_state.o; CFLAGS="$CFLAGS_SAVE";
for f in apu cart cpu dma dsp dsp_clock dsp1 dsp1_hle joypad audio_shadow dsp_shadow msu1 color_lut ppu ppu_legacy hd_jobs snes snes_other spc interp816 interp_bridge cx4 sa1 sdd1 superfx last_cycle ws_shadow metatile_background tier2_capture; do
  if [ -f $R/snes/$f.c ]; then c $R/snes/$f.c rt/snes/$f.o; fi
done
c $SC/recomp-persistence-core/src/atomic_file.c rt/atomic_file.o
c $SC/recomp-persistence-core/src/native_writer.c rt/native_writer.o
c $SC/recomp-mod-core/src/rmod_sha256.c rt/rmod_sha256.o
c $BB/wasm/bb_wasm_api.c bb_wasm_api.o
c $BB/wasm/bb_debug.c bb_debug.o
c $BB/wasm/bb_romtrace.c bb_romtrace.o
c $BB/wasm/bb_menu.c bb_menu.o
c $BB/wasm/bb_launcher.c bb_launcher.o
wasm-ld --no-entry --export-all --no-gc-sections --allow-undefined $OBJS -o $OUT/bb2.wasm
ls -la $OUT/bb2.wasm

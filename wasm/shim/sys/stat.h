#pragma once
typedef long bb_time_t;
struct stat { unsigned st_mode; long st_size; bb_time_t st_mtime; };
#define S_IFMT 0170000
#define S_IFDIR 0040000
#define S_IFREG 0100000
#define S_ISDIR(m) (((m) & S_IFMT) == S_IFDIR)
#define S_ISREG(m) (((m) & S_IFMT) == S_IFREG)
int stat(const char *p, struct stat *b);
int mkdir(const char *p, unsigned mode);

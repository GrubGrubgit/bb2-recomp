#pragma once
typedef struct BB_DIR { int dummy; } DIR;
struct dirent { char d_name[256]; };
DIR *opendir(const char *p);
struct dirent *readdir(DIR *d);
int closedir(DIR *d);

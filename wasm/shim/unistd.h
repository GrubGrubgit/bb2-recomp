#pragma once
typedef unsigned long size_t;
typedef long ssize_t;
int isatty(int fd);
int getpid(void);
unsigned sleep(unsigned s);
int usleep(unsigned u);
ssize_t read(int fd, void *buf, size_t n);
ssize_t write(int fd, const void *buf, size_t n);
int close(int fd);
long readlink(const char *p, char *b, size_t n);
void *fdopen(int fd, const char *m);
int fileno(void *f);
int fsync(int fd);
char *getcwd(char *b, size_t n);
int link(const char *o, const char *n);

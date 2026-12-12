#pragma once
#include <stdarg.h>
typedef unsigned long size_t;
#define NULL ((void*)0)
#define SEEK_SET 0
#define SEEK_CUR 1
#define SEEK_END 2
typedef struct BB_FILE { int dummy; } FILE; typedef struct BB_FILE BB_FILE;
typedef __builtin_va_list va_list;
FILE *fopen(const char *p, const char *m);
int fclose(FILE *f);
size_t fwrite(const void *p, size_t s, size_t n, FILE *f);
size_t fread(void *p, size_t s, size_t n, FILE *f);
int fseek(FILE *f, long o, int w);
long ftell(FILE *f);
int fprintf(FILE *f, const char *fmt, ...);
int printf(const char *fmt, ...);
int puts(const char *s);
int vfprintf(FILE *f, const char *fmt, va_list ap);
extern BB_FILE bb_stderr;
#define stderr (&bb_stderr)
int fflush(FILE *f);
int snprintf(char *s, size_t n, const char *fmt, ...);
int vsnprintf(char *s, size_t n, const char *fmt, va_list ap);
int sprintf(char *s, const char *fmt, ...);
int sscanf(const char *s, const char *fmt, ...);
char *fgets(char *s, int n, FILE *f);
int remove(const char *p);
int rename(const char *o, const char *n);
int ferror(FILE *f);
int feof(FILE *f);
int fgetc(FILE *f);
int fputc(int c, FILE *f);
int fputs(const char *s, FILE *f);
void rewind(FILE *f);
#define _IONBF 0
#define _IOLBF 1
#define _IOFBF 2
#define BUFSIZ 512
int setvbuf(FILE *f, char *b, int m, size_t s);
#define EOF (-1)
int fseeko(FILE *f, long o, int w);
long ftello(FILE *f);
typedef long off_t;
extern BB_FILE bb_stdin;
extern BB_FILE bb_stdout;
#define stdin (&bb_stdin)
#define stdout (&bb_stdout)

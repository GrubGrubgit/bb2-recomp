#pragma once
typedef unsigned long size_t;
#define NULL ((void*)0)
#define RAND_MAX 32767
void *malloc(size_t n);
void free(void *p);
void *calloc(size_t n, size_t sz);
void *realloc(void *p, size_t n);
void abort(void);
int atoi(const char *s);
long atol(const char *s);
int abs(int j);
int atexit(void (*fn)(void));
void exit(int code);
char *getenv(const char *name);
void qsort(void *base, size_t n, size_t sz, int (*cmp)(const void *, const void *));
#define EXIT_SUCCESS 0
#define EXIT_FAILURE 1
double atof(const char *s);
long long atoll(const char *s);
long strtol(const char *s, char **e, int base);
unsigned long strtoul(const char *s, char **e, int base);
void *bsearch(const void *key, const void *base, size_t n, size_t sz, int (*cmp)(const void *, const void *));
long long strtoll(const char *s, char **e, int base);

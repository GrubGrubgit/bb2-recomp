#include <stdarg.h>
#include "bb_menu.h"
#include "bb_launcher.h"
typedef unsigned long size_t;
void *memset(void *d, int c, size_t n) { unsigned char *p = d; while (n--) *p++ = (unsigned char)c; return d; }
void *memcpy(void *d, const void *s, size_t n) { unsigned char *dp = d; const unsigned char *sp = s; while (n--) *dp++ = *sp++; return d; }
void *memmove(void *d, const void *s, size_t n) { return memcpy(d, s, n); }
int memcmp(const void *a, const void *b, size_t n) { const unsigned char *p = a, *q = b; while (n--) { if (*p != *q) return *p - *q; p++; q++; } return 0; }
void *memchr(const void *p, int c, size_t n) { const unsigned char *q = p; while (n--) { if (*q == (unsigned char)c) return (void *)q; q++; } return 0; }
size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }
int strcmp(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } if (*a != *b) return (unsigned char)*a - (unsigned char)*b; return 0; }
int strncmp(const char *a, const char *b, size_t n) { while (n && *a && *a == *b) { a++; b++; n--; } if (!n) return 0; return (unsigned char)*a - (unsigned char)*b; }
char *strcpy(char *d, const char *s) { char *r = d; while ((*d++ = *s++)); return r; }
char *strncpy(char *d, const char *s, size_t n) { char *r = d; while (n) { *d = *s; d++; n--; if (*s) s++; } return r; }
char *strcat(char *d, const char *s) { strcpy(d + strlen(d), s); return d; }
char *strchr(const char *s, int c) { while (*s && *s != c) s++; return *s == c ? (char *)s : 0; }
char *strrchr(const char *s, int c) { const char *r = 0; while (*s) { if (*s == c) r = s; s++; } return (char *)r; }
char *strstr(const char *h, const char *n) { size_t l = strlen(n); if (!l) return (char *)h; while (*h) { if (!memcmp(h, n, l)) return (char *)h; h++; } return 0; }
#define BB_ARENA_BYTES (64u * 1024u * 1024u)
static unsigned char bb_arena[BB_ARENA_BYTES];
struct bb_block { unsigned n; unsigned char used; };
static int bb_heap_ready;
static void bb_heap_init(void) { struct bb_block *b = (struct bb_block *)bb_arena; b->n = BB_ARENA_BYTES - sizeof(*b); b->used = 0; bb_heap_ready = 1; }
void *malloc(size_t n) { unsigned char *p; unsigned w;
  if (!bb_heap_ready) bb_heap_init();
  if (!n) n = 1; w = (unsigned)((n + 7) & ~(unsigned)7); p = bb_arena;
  while (p < bb_arena + BB_ARENA_BYTES) { struct bb_block *b = (struct bb_block *)p; unsigned t = b->n + sizeof(*b);
    if (!t || p + t > bb_arena + BB_ARENA_BYTES) break;
    if (!b->used && b->n >= w) { unsigned l = b->n - w; b->used = 1; b->n = w;
      if (l > sizeof(*b) + 8) { struct bb_block *nb = (struct bb_block *)(p + sizeof(*b) + w); nb->n = l - sizeof(*b); nb->used = 0; }
      return p + sizeof(*b); }
    p += t; }
  return 0; }
void free(void *ptr) { struct bb_block *b; unsigned char *nx;
  if (!ptr) return; b = (struct bb_block *)((unsigned char *)ptr - sizeof(*b)); b->used = 0;
  nx = (unsigned char *)b + sizeof(*b) + b->n;
  if (nx < bb_arena + BB_ARENA_BYTES) { struct bb_block *nb = (struct bb_block *)nx;
    unsigned char *ne = nx + sizeof(*nb) + nb->n;
    if (ne <= bb_arena + BB_ARENA_BYTES && !nb->used) b->n += sizeof(*nb) + nb->n; } }
void *calloc(size_t n, size_t s) { size_t t = n * s; void *p = malloc(t); if (p) memset(p, 0, t); return p; }
void *realloc(void *ptr, size_t n) { struct bb_block *b; void *np;
  if (!ptr) return malloc(n); if (!n) { free(ptr); return 0; }
  b = (struct bb_block *)((unsigned char *)ptr - sizeof(*b));
  if (b->n >= n) return ptr; np = malloc(n); if (!np) return 0; memcpy(np, ptr, b->n); free(ptr); return np; }
void qsort(void *b, size_t n, size_t sz, int (*cmp)(const void *, const void *)) {
  unsigned i, j; unsigned char *base = b;
  for (i = 1; i < n; i++) for (j = i; j > 0; j--) { unsigned char *a = base + (j-1)*sz, *c = base + j*sz; unsigned k;
    if (cmp(a, c) <= 0) break;
    for (k = 0; k < sz; k++) { unsigned char t = a[k]; a[k] = c[k]; c[k] = t; } } }
void *bsearch(const void *key, const void *base, size_t n, size_t sz, int (*cmp)(const void *, const void *)) {
  size_t lo = 0, hi = n; const unsigned char *b = base;
  while (lo < hi) { size_t mid = lo + (hi - lo) / 2; int c = cmp(key, b + mid * sz);
    if (!c) return (void *)(b + mid * sz); if (c < 0) hi = mid; else lo = mid + 1; } return 0; }
static int bb_issp(int c) { return c==32||c==9||c==10||c==13||c==12||c==11; }
int isspace(int c) { return bb_issp(c); }
int isdigit(int c) { return c>='0'&&c<='9'; }
int isalpha(int c) { return (c>='a'&&c<='z')||(c>='A'&&c<='Z'); }
int isalnum(int c) { return isalpha(c)||isdigit(c); }
int isupper(int c) { return c>='A'&&c<='Z'; }
int islower(int c) { return c>='a'&&c<='z'; }
int toupper(int c) { return islower(c)?c-32:c; }
int tolower(int c) { return isupper(c)?c+32:c; }
int atoi(const char *s) { int v = 0, neg = 0; if (*s == '-') { neg = 1; s++; } while (*s >= '0' && *s <= '9') v = v * 10 + (*s++ - '0'); return neg ? -v : v; }
long atol(const char *s) { return (long)atoi(s); }
int abs(int j) { return j < 0 ? -j : j; }
static long long bb_strtoll(const char *s, char **e, int base) { long long v = 0; int neg = 0;
  while (*s == ' ' || *s == 9) s++;
  if (*s == '-') { neg = 1; s++; } else if (*s == '+') s++;
  if (base == 0) { base = 10; if (*s == '0') { base = 8; s++; if (*s == 'x' || *s == 'X') { base = 16; s++; } } }
  while (1) { int d; if (*s >= '0' && *s <= '9') d = *s - '0'; else if (*s >= 'a' && *s <= 'z') d = *s - 'a' + 10; else if (*s >= 'A' && *s <= 'Z') d = *s - 'A' + 10; else break;
    if (d >= base) break; v = v * base + d; s++; }
  if (e) *e = (char *)s; return neg ? -v : v; }
long strtol(const char *s, char **e, int base) { return (long)bb_strtoll(s, e, base); }
long long strtoll(const char *s, char **e, int base) { return bb_strtoll(s, e, base); }
unsigned long strtoul(const char *s, char **e, int base) { return (unsigned long)bb_strtoll(s, e, base); }
long long atoll(const char *s) { return bb_strtoll(s, 0, 10); }
double atof(const char *s) { return (double)atoi(s); }
typedef struct BB_FILE { int dummy; } BB_FILE;
static BB_FILE bb_sink;
BB_FILE bb_stdin; BB_FILE bb_stdout; BB_FILE bb_stderr;
int bb_errno;
static char bb_log[65536];
static unsigned bb_log_len;
static void bb_log_putc(char c);
static void bb_log_write(const char *s, unsigned n);
int vsnprintf(char *s, size_t n, const char *fmt, va_list ap);
BB_FILE *fopen(const char *p, const char *m) { (void)p; (void)m; return &bb_sink; }
int fclose(BB_FILE *f) { (void)f; return 0; }
/* fwrite is routed to bb_log below. */
size_t fread(void *p, size_t s, size_t n, BB_FILE *f) { (void)f; memset(p, 0, s * n); return 0; }
int fseek(BB_FILE *f, long o, int w) { (void)f; (void)o; (void)w; return 0; }
long ftell(BB_FILE *f) { (void)f; return 0; }
int fseeko(BB_FILE *f, long o, int w) { return fseek(f, o, w); }
long ftello(BB_FILE *f) { return ftell(f); }
void rewind(BB_FILE *f) { (void)f; }
int ferror(BB_FILE *f) { (void)f; return 0; }
int feof(BB_FILE *f) { (void)f; return 1; }
int fgetc(BB_FILE *f) { (void)f; return -1; }
int fputc(int c, BB_FILE *f) { if (f == &bb_stderr || f == &bb_stdout) bb_log_putc((char)c); return c; }
int fputs(const char *s, BB_FILE *f) { if (f == &bb_stderr || f == &bb_stdout) bb_log_write(s, strlen(s)); return 0; }
size_t fwrite(const void *p, size_t s, size_t n, BB_FILE *f) { if (f == &bb_stderr || f == &bb_stdout) bb_log_write((const char *)p, (unsigned)(s * n)); return s * n; }
int fflush(BB_FILE *f) { (void)f; return 0; }
static void bb_log_putc(char c) { if (bb_log_len < sizeof(bb_log) - 1) bb_log[bb_log_len++] = c; }
static void bb_log_write(const char *s, unsigned n) { unsigned i; for (i = 0; i < n; i++) bb_log_putc(s[i]); }
unsigned bb_log_ptr(void) { return (unsigned)(size_t)bb_log; }
unsigned bb_log_len_get(void) { return bb_log_len; }
int fprintf(BB_FILE *f, const char *fmt, ...) { va_list ap; char tmp[2048]; int r;
  if (f != &bb_stderr && f != &bb_stdout) { (void)fmt; return 0; }
  va_start(ap, fmt); r = vsnprintf(tmp, sizeof(tmp), fmt, ap); va_end(ap);
  bb_log_write(tmp, strlen(tmp)); return r; }
int vfprintf(BB_FILE *f, const char *fmt, va_list ap) { char tmp[2048]; int r;
  if (f != &bb_stderr && f != &bb_stdout) { (void)fmt; return 0; }
  r = vsnprintf(tmp, sizeof(tmp), fmt, ap); bb_log_write(tmp, strlen(tmp)); return r; }
int printf(const char *fmt, ...) { va_list ap; char tmp[2048]; int r;
  va_start(ap, fmt); r = vsnprintf(tmp, sizeof(tmp), fmt, ap); va_end(ap);
  bb_log_write(tmp, strlen(tmp)); return r; }
int puts(const char *s) { bb_log_write(s, strlen(s)); bb_log_putc(10); return 0; }
int remove(const char *p) { (void)p; return -1; }
int rename(const char *o, const char *n) { (void)o; (void)n; return -1; }
int setvbuf(BB_FILE *f, char *b, int m, size_t s) { (void)f; (void)b; (void)m; (void)s; return 0; }
int atexit(void (*fn)(void)) { (void)fn; return 0; }
void exit(int code) { (void)code; __builtin_trap(); }
void abort(void) { __builtin_trap(); }
void Die(const char *msg) { (void)msg; __builtin_trap(); }
char *getenv(const char *n) { (void)n; return 0; }
int setjmp(int *env) { (void)env; return 0; }
void longjmp(int *env, int val) { (void)env; (void)val; __builtin_trap(); }
long bb_now;
long time(long *t) { if (t) *t = bb_now; return bb_now; }
long clock(void) { return bb_now; }
struct tm *localtime(const long *t) { (void)t; return 0; }
struct tm *gmtime(const long *t) { (void)t; return 0; }
int clock_gettime(int clk, void *tsp) { long *p = tsp; (void)clk; if (p) { p[0] = bb_now / 1000000L; p[1] = (bb_now % 1000000L) * 1000L; } return 0; }
int isatty(int fd) { (void)fd; return 0; }
int getpid(void) { return 1; }
unsigned sleep(unsigned s) { (void)s; return 0; }
unsigned usleep(unsigned u) { (void)u; return 0; }
long read(int fd, void *b, unsigned long n) { (void)fd; (void)b; (void)n; return -1; }
long write(int fd, const void *b, unsigned long n) { (void)fd; (void)b; return (long)n; }
int close(int fd) { (void)fd; return -1; }
int open(const char *p, int flags, ...) { (void)p; (void)flags; return -1; }
int fcntl(int fd, int cmd, ...) { (void)fd; (void)cmd; return -1; }
void *fdopen(int fd, const char *m) { (void)fd; (void)m; return 0; }
int fileno(void *f) { (void)f; return -1; }
int fsync(int fd) { (void)fd; return -1; }
char *getcwd(char *b, unsigned long n) { if (n) b[0] = 0; return b; }
int link(const char *o, const char *n) { (void)o; (void)n; return -1; }
long readlink(const char *p, char *b, unsigned long n) { (void)p; (void)b; (void)n; return -1; }
int stat(const char *p, void *b) { (void)p; (void)b; return -1; }
int mkdir(const char *p, unsigned m) { (void)p; (void)m; return -1; }
void *opendir(const char *p) { (void)p; return 0; }
void *readdir(void *d) { (void)d; return 0; }
int closedir(void *d) { (void)d; return -1; }
int uname(void *u) { char *p = u; int i; static const char n[] = "wasm";
  for (i = 0; i < 160; i++) p[i] = 0;
  for (i = 0; n[i] && i < 31; i++) { p[i] = n[i]; p[32+i] = n[i]; p[64+i] = n[i]; p[96+i] = n[i]; p[128+i] = n[i]; }
  return 0; }
static void bb_putu(char **o, size_t *rem, unsigned long v, int base, int width, int zero, int upper) {
  char tmp[32]; int i = 0, k; const char *dg = upper ? "0123456789ABCDEF" : "0123456789abcdef";
  if (base < 2) base = 16;
  if (!v) tmp[i++] = '0';
  while (v) { tmp[i++] = dg[v % (unsigned)base]; v /= (unsigned)base; }
  while (i < width) tmp[i++] = zero ? '0' : ' ';
  for (k = i - 1; k >= 0; k--) { if (*rem > 1) { **o = tmp[k]; (*o)++; (*rem)--; } } }
int vsnprintf(char *s, size_t n, const char *fmt, va_list ap) {
  char *o = s; size_t rem = n ? n : 1; int total = 0;
  while (*fmt) {
    if (*fmt != '%') { if (rem > 1) { *o++ = *fmt; rem--; } total++; fmt++; continue; }
    fmt++; { int zero = 0, width = 0;
    if (*fmt == '0') { zero = 1; fmt++; }
    while (*fmt >= '0' && *fmt <= '9') { width = width * 10 + (*fmt - '0'); fmt++; }
    while (*fmt == 'l' || *fmt == 'h' || *fmt == 'z' || *fmt == 't') fmt++;
    if (*fmt == 'd' || *fmt == 'i') { long v = va_arg(ap, int); unsigned long u; char *s0;
      if (v < 0) { if (rem > 1) { *o++ = '-'; rem--; } total++; u = (unsigned long)-v; } else u = (unsigned long)v;
      s0 = o; bb_putu(&o, &rem, u, 10, width, zero, 0); total += (int)(o - s0); fmt++;
    } else if (*fmt == 'u') { unsigned u = va_arg(ap, unsigned); char *s0 = o; bb_putu(&o, &rem, u, 10, width, zero, 0); total += (int)(o - s0); fmt++;
    } else if (*fmt == 'x' || *fmt == 'X') { unsigned u = va_arg(ap, unsigned); char *s0 = o; bb_putu(&o, &rem, u, 16, width, zero, *fmt == 'X'); total += (int)(o - s0); fmt++;
    } else if (*fmt == 's') { const char *p = va_arg(ap, const char *); if (!p) p = "(null)"; while (*p) { if (rem > 1) { *o++ = *p; rem--; } total++; p++; } fmt++;
    } else if (*fmt == 'c') { int c = va_arg(ap, int); if (rem > 1) { *o++ = (char)c; rem--; } total++; fmt++;
    } else if (*fmt == 'p') { unsigned long u = (unsigned long)va_arg(ap, void *); char *s0;
      if (rem > 1) { *o++ = '0'; rem--; } total++; if (rem > 1) { *o++ = 'x'; rem--; } total++;
      s0 = o; bb_putu(&o, &rem, u, 16, 0, 0, 0); total += (int)(o - s0); fmt++;
    } else if (*fmt == '%') { if (rem > 1) { *o++ = '%'; rem--; } total++; fmt++;
    } else { if (rem > 1) { *o++ = *fmt; rem--; } total++; fmt++; } } }
  if (n) *o = 0;
  return total; }
int snprintf(char *s, size_t n, const char *fmt, ...) { va_list ap; int r; va_start(ap, fmt); r = vsnprintf(s, n, fmt, ap); va_end(ap); return r; }
int sprintf(char *s, const char *fmt, ...) { va_list ap; int r; unsigned long big = 2147483647UL; va_start(ap, fmt); r = vsnprintf(s, big, fmt, ap); va_end(ap); return r; }
int sscanf(const char *s, const char *fmt, ...) { (void)s; (void)fmt; return -1; }
char *fgets(char *s, int n, BB_FILE *f) { (void)f; if (n > 0) s[0] = 0; return 0; }
int pthread_mutex_init(int *m, const void *a) { (void)a; *m = 0; return 0; }
int pthread_mutex_lock(int *m) { (void)m; return 0; }
int pthread_mutex_unlock(int *m) { (void)m; return 0; }
int pthread_mutex_destroy(int *m) { (void)m; return 0; }
int pthread_cond_init(int *c, const void *a) { (void)a; *c = 0; return 0; }
int pthread_cond_wait(int *c, int *m) { (void)c; (void)m; return 0; }
int pthread_cond_signal(int *c) { (void)c; return 0; }
int pthread_cond_broadcast(int *c) { (void)c; return 0; }
int pthread_cond_destroy(int *c) { (void)c; return 0; }
int pthread_once(int *o, void (*fn)(void)) { if (!*o) { *o = 1; fn(); } return 0; }
int pthread_create(unsigned long *t, const void *a, void *(*fn)(void *), void *arg) { (void)a; (void)fn; (void)arg; *t = 0; return -1; }
int pthread_join(unsigned long t, void **r) { (void)t; (void)r; return -1; }
int pthread_detach(unsigned long t) { (void)t; return 0; }
double bb_fabs(double x) { return x < 0 ? -x : x; }
double fabs(double x) { return bb_fabs(x); }
float fabsf(float x) { return (float)bb_fabs(x); }
double floor(double x) { long v = (long)x; if ((double)v > x) v--; return (double)v; }
float floorf(float x) { return (float)floor(x); }
double ceil(double x) { long v = (long)x; if ((double)v < x) v++; return (double)v; }
float ceilf(float x) { return (float)ceil(x); }
double trunc(double x) { return (double)(long)x; }
float truncf(float x) { return (float)trunc(x); }
double round(double x) { return x >= 0 ? floor(x + 0.5) : ceil(x - 0.5); }
float roundf(float x) { return (float)round(x); }
double sqrt(double x) { double r; int i; if (x <= 0) return 0; r = x > 1 ? x : 1; for (i = 0; i < 24; i++) r = 0.5 * (r + x / r); return r; }
float sqrtf(float x) { return (float)sqrt(x); }
double fmax(double a, double b) { return a >= b ? a : b; }
float fmaxf(float a, float b) { return a >= b ? a : b; }
double fmin(double a, double b) { return a <= b ? a : b; }
float fminf(float a, float b) { return a <= b ? a : b; }
static double bb_red(double x) { const double TAU = 6.28318530717958647692; double q = x / TAU; long n = (long)q; if ((double)n > q) n--; return x - (double)n * TAU; }
double sin(double x) { double t, t2, r; const double PI = 3.14159265358979323846; x = bb_red(x); if (x > PI) x -= 2*PI; t = x; t2 = x*x; r = x; r -= t2*t/6.0; t *= t2; r += t2*t/120.0; t *= t2; r -= t2*t/5040.0; t *= t2; r += t2*t/362880.0; return r; }
float sinf(float x) { return (float)sin(x); }
double cos(double x) { double t2 = bb_red(x); double r; t2 = t2*t2; r = 1.0 - t2/2.0 + t2*t2/24.0 - t2*t2*t2/720.0; return r; }
float cosf(float x) { return (float)cos(x); }
double tan(double x) { return sin(x) / cos(x); }
float tanf(float x) { return (float)tan(x); }
double atan(double x) { int neg = 0, inv = 0; double r, t; const double PI = 3.14159265358979323846; if (x < 0) { neg = 1; x = -x; } if (x > 1) { inv = 1; x = 1/x; } t = x; r = x; r -= t*t*t/3.0; t*=x*x; r += t*t*t/5.0; t*=x*x; r -= t*t*t/7.0; t*=x*x; r += t*t*t/9.0; if (inv) r = PI/2 - r; return neg ? -r : r; }
float atanf(float x) { return (float)atan(x); }
double atan2(double y, double x) { const double PI = 3.14159265358979323846; if (x > 0) return atan(y/x); if (x < 0) return y >= 0 ? atan(y/x) + PI : atan(y/x) - PI; return y > 0 ? PI/2 : (y < 0 ? -PI/2 : 0); }
float atan2f(float y, float x) { return (float)atan2(y, x); }
double asin(double x) { return 2*atan(x/(1+sqrt(1-x*x))); }
float asinf(float x) { return (float)asin(x); }
double acos(double x) { return 1.5707963267948966 - asin(x); }
float acosf(float x) { return (float)acos(x); }
double exp(double x) { int n = 0, i; double r = 1, t = 1; while (x > 0.5) { x *= 0.5; n++; } while (x < -0.5) { x *= 2.0; n--; } for (i = 1; i < 20; i++) { t *= x/i; r += t; } while (n-- > 0) r *= 2; while (n++ < 0) r *= 0.5; return r; }
float expf(float x) { return (float)exp(x); }
double log(double x) { double r, t, t2, p, s; int k = 0, i; if (x <= 0) return 0; while (x > 1.5) { x *= 0.5; k++; } while (x < 0.75) { x *= 2.0; k--; } t = (x-1)/(x+1); t2 = t*t; p = t; s = 0; for (i = 1; i < 30; i += 2) { s += p/i; p *= t2; } r = 2*s + k*0.6931471805599453; return r; }
float logf(float x) { return (float)log(x); }
double pow(double x, double y) { long yi = (long)y, i; double r; if ((double)yi == y && yi >= 0 && yi < 64) { r = 1; for (i = 0; i < yi; i++) r *= x; return r; } return exp(y*log(x)); }
float powf(float x, float y) { return (float)pow(x, y); }
double fmod(double x, double y) { if (y == 0) return 0; { double q = trunc(x/y); return x - q*y; } }
float fmodf(float x, float y) { return (float)fmod(x, y); }
double ldexp(double x, int e) { while (e-- > 0) x *= 2; while (e++ < 0) x *= 0.5; return x; }
float ldexpf(float x, int e) { return (float)ldexp(x, e); }
double frexp(double x, int *e) { int k = 0; if (x == 0) { if (e) *e = 0; return 0; } if (x < 0) return -frexp(-x, e); while (x >= 1) { x *= 0.5; k++; } while (x < 0.5) { x *= 2; k--; } if (e) *e = k; return x; }
float frexpf(float x, int *e) { return (float)frexp(x, e); }
static int bb_frame;
static unsigned short bb_pads[5];
static unsigned bb_fb_raw[256 * 224];
static unsigned char bb_fb_rgba[256 * 224 * 4];
int bb_frame_no(void) { return bb_frame; }
unsigned bb_video_ptr(void) { return (unsigned)(size_t)bb_fb_rgba; }
int bb_audio_rate(void) { return 48000; }
typedef unsigned char uint8;
typedef struct RtlGameInfo RtlGameInfo;
extern const RtlGameInfo kGameInfo;
void RtlRegisterGame(const RtlGameInfo *info);
typedef struct Ppu Ppu;
extern Ppu *g_ppu;
void PpuBeginDrawing(Ppu *ppu, unsigned char *pixels, unsigned long pitch, unsigned flags);
struct Snes;
struct Snes *SnesInit(const uint8 *data, int data_size);
void GameDrawPpuFrame(void);
void GameSessionReset(void);
int RtlRunFrame(unsigned inputs);
void RtlSetPadState(int slot, unsigned short buttons);
void RtlSetMultitap(int port, int enabled);
void RtlRenderAudio(short *buf, int samples, int channels);
void RtlSetAudioOutputRate(int freq);
static void bb_convert_pixels(void) {
  unsigned i, n = 256u * 224u;
  unsigned char *d = bb_fb_rgba;
  for (i = 0; i < n; i++) { unsigned w = bb_fb_raw[i];
    *d++ = (unsigned char)(w >> 16); *d++ = (unsigned char)(w >> 8); *d++ = (unsigned char)w; *d++ = 255; } }
int bb_boot(unsigned rom_ptr, int rom_len) {
  const unsigned char *rom = (const unsigned char *)(size_t)rom_ptr;
  struct Snes *m;
  /* NOTE: do NOT re-init the arena here. The caller mallocs the ROM staging
     block BEFORE bb_boot; a re-init would forget that block and later engine
     allocs would stomp the staged ROM bytes (this exact bug once produced a
     zero/garbage image: title dots, mapping 1->0, all AOT excluded, BRK
     loop). The arena self-inits on first malloc via bb_heap_ready. */
  bb_frame = 0;
  bb_pads[0] = 0; bb_pads[1] = 0; bb_pads[2] = 0; bb_pads[3] = 0; bb_pads[4] = 0;
  bb_menu_init();
  bb_launcher_init();
  bb_menu_load_font(rom, rom_len);
  RtlRegisterGame(&kGameInfo);
  RtlSetAudioOutputRate(48000);
  RtlSetMultitap(1, 1);
  m = SnesInit(rom, rom_len);
  if (!m || !bb_menu_install_drop_hook()) return -1;
  if (g_ppu) PpuBeginDrawing(g_ppu, (unsigned char *)bb_fb_raw, 1024UL, 0);
  return 0;
}
void bb_reset(void) { GameSessionReset(); bb_frame = 0; }
void bb_set_pad(int slot, unsigned buttons) { if (slot >= 0 && slot <= 4) bb_pads[slot] = (unsigned short)buttons; }
int bb_run_frame(void) {
  unsigned i, word, f0, f1;
  if (bb_launcher_tick(bb_pads[0])) {
    f0 = bb_launcher_pad(0, bb_pads[0]);
    f1 = bb_launcher_pad(1, bb_pads[1]);
    RtlSetPadState(0, (unsigned short)f0);
    for (i = 1; i <= 4; i++) RtlSetPadState((int)i, (unsigned short)bb_launcher_pad((int)i, bb_pads[i]));
  } else {
  bb_menu_tick(bb_pads[0]);
  f0 = bb_menu_game_pad(0, bb_pads[0]);
  f1 = bb_menu_game_pad(1, bb_pads[1]);
  RtlSetPadState(0, (unsigned short)f0);
  for (i = 1; i <= 4; i++) RtlSetPadState((int)i, (unsigned short)bb_menu_game_pad((int)i, bb_pads[i]));
  }
  word = (f0 & 0xfffu) | ((f1 & 0xfffu) << 12);
  /* NOTE: RtlRunFrame's bool is ignored by every in-tree caller
     (desktop host, netplay, runahead all discard it; the function ends
     with return false after a fully simulated frame). It is not a
     failure signal, so bb_run_frame must not gate on it. */
  RtlRunFrame(word);
  bb_menu_postsim();
  bb_launcher_post();
  GameDrawPpuFrame();
  bb_convert_pixels();
  bb_frame++;
  return bb_frame;
}
int bb_audio_read(unsigned out_ptr, int max_frames) {
  short *out = (short *)(size_t)out_ptr;
  int n = max_frames > 4096 ? 4096 : max_frames;
  if (n <= 0) return 0;
  RtlRenderAudio(out, n, 2);
  return n;
}
extern unsigned long RtlRollbackSnapshotBound(void);
extern unsigned long RtlRollbackSaveToMemory(void *data, unsigned long capacity);
extern int RtlRollbackLoadFromMemory(const void *data, unsigned long size);
extern unsigned long RtlNetplaySnapshotToMemory(void *data, unsigned long capacity);
extern unsigned long RtlNetplaySnapshotHashedBytes(unsigned long size);
extern void RtlSetSpeculativeFrame(int on);
/* Include settings in rollback and verification; keep the runtime's
   un-hashed rollback residue at the end of the snapshot. */
#define BB_NET_PREFIX 12u
static unsigned long bb_net_write(unsigned data_ptr, unsigned long cap, int verify) {
  unsigned char *p = (unsigned char *)(size_t)data_ptr;
  unsigned long n;
  if (!p || cap <= BB_NET_PREFIX) return 0;
  n = verify ? RtlNetplaySnapshotToMemory(p+BB_NET_PREFIX, cap-BB_NET_PREFIX)
             : RtlRollbackSaveToMemory(p+BB_NET_PREFIX, cap-BB_NET_PREFIX);
  if (!n) return 0;
  p[0]='B'; p[1]='B'; p[2]='2'; p[3]='D';
  unsigned rules = bb_menu_drop_settings();
  unsigned loadout = bb_menu_loadout_settings();
  p[4]=4; p[5]=(unsigned char)rules; p[6]=(unsigned char)(rules >> 8); p[7]=(unsigned char)(rules >> 16);
  p[8]=(unsigned char)loadout; p[9]=(unsigned char)(loadout >> 8); p[10]=(unsigned char)(loadout >> 16); p[11]=(unsigned char)(loadout >> 24);
  if (verify) {
    /* Hash-only output: blank runtime counters that advance with total
       frames run (they move during rollback re-simulation, so peers that
       resimmed would hash differently forever after; measured ranges
       mini6/probe RAWDIFF). Rollback saves are untouched. */
    static const unsigned long zr[3][2] = {{0x5e1e0ul, 16ul}, {0xcea10ul, 16ul}, {0x12ea20ul, 16ul}};
    unsigned zi;
    for (zi = 0u; zi < 3u; zi++) {
      unsigned long zo = zr[zi][0], ze = zo + zr[zi][1], tot = n + BB_NET_PREFIX;
      if (zo < tot) { if (ze > tot) ze = tot; memset(p + zo, 0, (size_t)(ze - zo)); }
    }
  }
  return n + BB_NET_PREFIX;
}
unsigned long bb_net_bound(void) { return RtlRollbackSnapshotBound() + BB_NET_PREFIX; }
unsigned long bb_net_save(unsigned p, unsigned long cap) { return bb_net_write(p, cap, 0); }
int bb_net_load(unsigned data_ptr, unsigned long n) {
  const unsigned char *p = (const unsigned char *)(size_t)data_ptr;
  unsigned rules = BB_DROP_DEFAULT;
  unsigned loadout = BB_LOADOUT_DEFAULT;
  if (!p) return 0;
  if (n >= BB_NET_PREFIX && p[0]=='B' && p[1]=='B' && p[2]=='2' && p[3]=='D') {
    if (p[4]==1) {
      if (p[5]>=64u || p[6] || p[7]) return 0;
      rules=(BB_DROP_DEFAULT & ~63u) | p[5];
    }
    else if (p[4]==2) {
      if (p[7]) return 0;
      rules=(p[5] | ((unsigned)p[6]<<8)) | (BB_DROP_DEFAULT & ~1023u);
    }
    else if (p[4]==3) rules=p[5] | ((unsigned)p[6]<<8) | ((unsigned)p[7]<<16);
    else if (p[4]==4) { rules=p[5] | ((unsigned)p[6]<<8) | ((unsigned)p[7]<<16); loadout=(unsigned)p[8] | ((unsigned)p[9]<<8) | ((unsigned)p[10]<<16) | ((unsigned)p[11]<<24); }
    else return 0;
    if (!bb_menu_drop_settings_valid(rules)) return 0;
    if (!bb_menu_loadout_settings_valid(loadout)) return 0;
    { unsigned off = (p[4]==4) ? 12u : 8u; p+=off; n-=off; }
  }
  if (!RtlRollbackLoadFromMemory(p, n)) return 0;
  bb_menu_drop_settings_restore(rules);
  bb_menu_loadout_settings_restore(loadout);
  return 1;
}
unsigned long bb_net_verify(unsigned p, unsigned long cap) { return bb_net_write(p, cap, 1); }
unsigned long bb_net_hashed(unsigned long n) {
  unsigned long payload = n > BB_NET_PREFIX ? RtlNetplaySnapshotHashedBytes(n - BB_NET_PREFIX) : 0;
  return payload ? payload + BB_NET_PREFIX : 0;
}
void bb_net_speculative(int on) { RtlSetSpeculativeFrame(on ? 1 : 0); }
extern unsigned long RtlSaveSnapshotToMemory(void *data, unsigned long capacity);
unsigned long bb_net_need(void) {
  unsigned long plain = RtlSaveSnapshotToMemory((void*)0, 0);
  if (!plain) return 0;
  return plain + 65536 + BB_NET_PREFIX;
}

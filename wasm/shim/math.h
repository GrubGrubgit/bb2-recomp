#pragma once
double fabs(double x); float fabsf(float x);
double floor(double x); float floorf(float x);
double ceil(double x); float ceilf(float x);
double sqrt(double x); float sqrtf(float x);
double sin(double x); float sinf(float x);
double cos(double x); float cosf(float x);
double tan(double x); float tanf(float x);
double asin(double x); float asinf(float x);
double acos(double x); float acosf(float x);
double atan(double x); float atanf(float x);
double atan2(double y, double x); float atan2f(float y, float x);
double exp(double x); float expf(float x);
double log(double x); float logf(float x);
double pow(double x, double y); float powf(float x, float y);
double fmod(double x, double y); float fmodf(float x, float y);
double ldexp(double x, int e); float ldexpf(float x, int e);
double frexp(double x, int *e); float frexpf(float x, int *e);
double round(double x); float roundf(float x);
double trunc(double x); float truncf(float x);
#define INFINITY (1e308 * 10.0)
#define NAN (0.0 / 0.0)
#define HUGE_VAL (1e308 * 10.0)
#define HUGE_VALF ((float)(1e38 * 10.0))
double fmax(double a, double b); float fmaxf(float a, float b);
double fmin(double a, double b); float fminf(float a, float b);
#define isfinite(x) (__builtin_fabs(x) <= 1.7976931348623157e+308)
#define isinf(x) (__builtin_fabs(x) > 1.7976931348623157e+308)
#define isnan(x) ((x) != (x))

#pragma once
typedef unsigned long bb_pthread_t;
typedef int bb_pthread_mutex_t;
typedef int bb_pthread_cond_t;
typedef int bb_pthread_once_t;
typedef bb_pthread_t pthread_t;
typedef bb_pthread_mutex_t pthread_mutex_t;
typedef bb_pthread_cond_t pthread_cond_t;
typedef bb_pthread_once_t pthread_once_t;
#define PTHREAD_MUTEX_INITIALIZER 0
#define PTHREAD_ONCE_INIT 0
int pthread_mutex_init(pthread_mutex_t *m, const void *a);
int pthread_mutex_lock(pthread_mutex_t *m);
int pthread_mutex_unlock(pthread_mutex_t *m);
int pthread_mutex_destroy(pthread_mutex_t *m);
int pthread_cond_init(pthread_cond_t *c, const void *a);
int pthread_cond_wait(pthread_cond_t *c, pthread_mutex_t *m);
int pthread_cond_signal(pthread_cond_t *c);
int pthread_cond_broadcast(pthread_cond_t *c);
int pthread_cond_destroy(pthread_cond_t *c);
int pthread_once(pthread_once_t *o, void (*fn)(void));
int pthread_create(pthread_t *t, const void *a, void *(*fn)(void *), void *arg);
int pthread_join(pthread_t t, void **r);
int pthread_detach(pthread_t t);

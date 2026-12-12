#pragma once
extern int bb_errno;
#define errno bb_errno
#define EDOM 1
#define ERANGE 2
#define EINVAL 3
#define ENOMEM 4
#define EEXIST 5
#define ENOENT 6
#define EACCES 7
#define EBADF 8
#define EIO 9
#define ENOSYS 10
#define EINTR 11

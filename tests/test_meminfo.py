#!/usr/bin/env python3
"""Compile the actual patched meminfo parser on the build host, with fixtures."""
import pathlib
import subprocess
import sys
import tempfile

source = pathlib.Path(sys.argv[1]).read_text()
parser = source[source.index("static long a30_nonnegative("):
                source.index("long platform_mem_available_mb(void)")]
harness = r'''
#include <stdio.h>
#include <stdlib.h>
''' + parser + r'''
static int check(const char *name, const char *fixture, long expected, int fallback_expected) {
    FILE *f = tmpfile();
    if (!f) return 1;
    fputs(fixture, f);
    rewind(f);
    int fallback = -1;
    long actual = a30_meminfo_available_mb(f, &fallback);
    fclose(f);
    if (actual != expected || fallback != fallback_expected) {
        fprintf(stderr, "%s: got %ld/%d, expected %ld/%d\n",
                name, actual, fallback, expected, fallback_expected);
        return 1;
    }
    return 0;
}
int main(void) {
    int fail = 0;
    fail |= check("native", "MemFree: 1024 kB\nMemAvailable: 65536 kB\n", 64, 0);
    fail |= check("native zero", "MemAvailable: 0 kB\n", 0, 0);
    fail |= check("A30", "MemFree: 104116 kB\nCached: 20128 kB\nSwapCached: 28652 kB\n", 95, 1);
    fail |= check("cache exclusions", "MemFree: 65536 kB\nCached: 32768 kB\nShmem: 8192 kB\nDirty: 4096 kB\nWriteback: 4096 kB\nBuffers: 4096 kB\nSReclaimable: 4096 kB\n", 60, 1);
    fail |= check("clamp", "MemFree: 4096 kB\nCached: 2048 kB\nShmem: 8192 kB\n", 0, 1);
    fail |= check("unknown", "SwapCached: 100000 kB\n", -1, 0);
    return fail;
}
'''
with tempfile.TemporaryDirectory() as directory:
    c = pathlib.Path(directory) / "test.c"
    exe = pathlib.Path(directory) / "test"
    c.write_text(harness)
    subprocess.run(["cc", "-std=c99", "-Wall", "-Wextra", "-Werror", str(c), "-o", str(exe)], check=True)
    subprocess.run([str(exe)], check=True)
print("meminfo parser: 6 fixtures passed")

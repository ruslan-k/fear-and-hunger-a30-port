#!/bin/sh
# BusyBox-compatible: sh sample_memory.sh PID [interval_seconds] > memory.tsv
# All memory columns are KiB; pswpin/pswpout are system-wide page counters.
set -eu
pid=${1:?usage: sample_memory.sh PID [interval_seconds]}
interval=${2:-1}
case "$pid" in ''|*[!0-9]*) exit 2;; esac
case "$interval" in ''|0|*[!0-9]*) exit 2;; esac
[ -r "/proc/$pid/status" ] || exit 1
printf 'epoch\trss_kib\thwm_kib\tswap_kib\tmemfree_kib\tmemavailable_kib\tcached_kib\tpswpin_pages\tpswpout_pages\n'
while [ -r "/proc/$pid/status" ]; do
  proc=$(awk '
    BEGIN {r=h=s="NA"}
    /^VmRSS:/ {r=$2} /^VmHWM:/ {h=$2} /^VmSwap:/ {s=$2}
    END {printf "%s\t%s\t%s",r,h,s}
  ' "/proc/$pid/status" 2>/dev/null) || break
  mem=$(awk '
    BEGIN {f=a=c="NA"}
    /^MemFree:/ {f=$2} /^MemAvailable:/ {a=$2} /^Cached:/ {c=$2}
    END {printf "%s\t%s\t%s",f,a,c}
  ' /proc/meminfo)
  swap=$(awk '
    BEGIN {i=o="NA"}
    /^pswpin / {i=$2} /^pswpout / {o=$2}
    END {printf "%s\t%s",i,o}
  ' /proc/vmstat)
  printf '%s\t%s\t%s\t%s\n' "$(date +%s)" "$proc" "$mem" "$swap"
  sleep "$interval"
done

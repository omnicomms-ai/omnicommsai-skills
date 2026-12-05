#!/usr/bin/env bash
# probe.sh — report what this machine already has for a content job. READ-ONLY.
#
# What: prints the OS, CPU architecture, the tools each setup tier needs (present or
#       missing, with versions), ImageMagick's resource limits, free disk and memory, and
#       whether the project drive is mounted.
# Why:  the agent's cloud computer may be a fresh machine with nothing preinstalled, so
#       setup must install only what is missing. This answers "what is missing" without
#       changing anything. It never installs, writes or deletes; it always exits 0.
#
# Usage: bash probe.sh [drive_mount_path]
set -u

section() { printf '\n== %s\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }
tool() {  # tool <name> <version command...>
  local name=$1; shift
  if have "$name"; then
    printf '%-16s %s  (%s)\n' "$name" "$(command -v "$name")" "$("$@" 2>&1 | head -1)"
  else
    printf '%-16s MISSING\n' "$name"
  fi
}

section "OS"
if [ -r /etc/os-release ]; then
  . /etc/os-release; echo "${PRETTY_NAME:-unknown}"
else
  uname -sr
fi
echo "arch: $(uname -m)"
echo "user: $(id -un)  home: $HOME"
if have sudo && sudo -n true 2>/dev/null; then echo "sudo: passwordless"; else echo "sudo: no (or needs a password)"; fi
have apt-get && echo "apt-get: present" || echo "apt-get: absent"

section "Tier core (ImageMagick 7)"
tool magick magick -version
tool convert convert -version
if have magick; then
  magick -version | sed -n '2,5p'
  echo "-- resource limits (Ubuntu's policy.xml defaults are often too low for 4K/24 MP work)"
  magick -list resource 2>/dev/null | sed -n '3,20p'
fi

section "Tier type (HTML renderer)"
tool python3 python3 --version
if have python3; then
  python3 -c "import playwright, importlib.metadata as m; print('playwright (python):', m.version('playwright'))" 2>/dev/null \
    || echo "playwright (python): MISSING"
fi
tool google-chrome google-chrome --version
tool google-chrome-stable google-chrome-stable --version
tool chromium chromium --version
tool chromium-browser chromium-browser --version
mac_chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ -x "$mac_chrome" ] && echo "chrome (macOS app): $mac_chrome"

section "Tier cutout (background removal)"
tool rembg rembg --version
if have python3; then
  python3 -c "import transparent_background" 2>/dev/null && echo "transparent-background: present" || echo "transparent-background: MISSING"
  python3 -c "import cv2; print('opencv:', cv2.__version__)" 2>/dev/null || echo "opencv: MISSING"
fi

section "Other"
tool ffmpeg ffmpeg -version
tool fc-list fc-list --version
have fc-list && echo "fonts installed: $(fc-list 2>/dev/null | wc -l | tr -d ' ')"

section "Disk and memory"
df -h "${TMPDIR:-/tmp}" "$HOME" 2>/dev/null
if [ -r /proc/meminfo ]; then
  grep -E 'MemTotal|MemAvailable' /proc/meminfo
elif have sysctl; then
  echo "MemTotal: $(( $(sysctl -n hw.memsize 2>/dev/null || echo 0) / 1024 / 1024 )) MB"
fi
echo "cpus: $(getconf _NPROCESSORS_ONLN 2>/dev/null || echo unknown)"

section "Project drive"
if [ $# -ge 1 ]; then
  if [ -d "$1" ]; then echo "mounted at $1"; df -h "$1" 2>/dev/null | tail -1; else echo "NOT FOUND: $1"; fi
fi
if have mount; then
  mount 2>/dev/null | grep -i -E 'fuse|nfs|cifs|smbfs' || echo "no network (FUSE/NFS/SMB) mount found"
fi

exit 0

#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x ./parasite-eve-pc ]; then
    echo "Copy Start-Live.sh beside the mod-enabled parasite-eve-pc executable and run sh Start-Live.sh there."
    exit 1
fi
export PE_DEBUG_CONTROL="$HOME/.pe-studio-live"
mkdir -p -m 700 "$PE_DEBUG_CONTROL"
exec ./parasite-eve-pc

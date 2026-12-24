#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x ./parasite-eve-pc ]; then
    echo "Copy Start-Live.sh beside the mod-enabled parasite-eve-pc executable and run sh Start-Live.sh there."
    exit 1
fi
# Optional content exported from Studio is only read when placed here.
if [ -d "$PWD/Studio-Content/fields" ] && [ -z "${PE_STUDIO_FIELDS:-}" ]; then
    export PE_STUDIO_FIELDS="$PWD/Studio-Content/fields"
fi
if [ -f "$PWD/Studio-Content/Studio-Rooms.tsv" ] && [ -z "${PE_STUDIO_ROOMS:-}" ]; then
    export PE_STUDIO_ROOMS="$PWD/Studio-Content/Studio-Rooms.tsv"
fi
if [ -f "$PWD/Studio-Content/Studio-NPCs.tsv" ] && [ -z "${PE_STUDIO_NPCS:-}" ]; then
    export PE_STUDIO_NPCS="$PWD/Studio-Content/Studio-NPCs.tsv"
fi
if [ -f "$PWD/Studio-Content/Studio-Doors.tsv" ] && [ -z "${PE_STUDIO_DOORS:-}" ]; then
    export PE_STUDIO_DOORS="$PWD/Studio-Content/Studio-Doors.tsv"
fi
if [ -f "$PWD/Studio-Content/Studio-Battles.tsv" ] && [ -z "${PE_STUDIO_ENEMIES:-}" ]; then
    export PE_STUDIO_ENEMIES="$PWD/Studio-Content/Studio-Battles.tsv"
fi
export PE_DEBUG_CONTROL="$HOME/.pe-studio-live"
mkdir -p -m 700 "$PE_DEBUG_CONTROL"
exec ./parasite-eve-pc

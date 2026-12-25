#!/bin/zsh
# usage: tune.sh <games> <seed> <json> [<json>...]   runs weight tweaks in parallel
cd "${0:h}/.."; J=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
g=$1; s=$2; shift 2
printf '%s\0' "$@" | xargs -0 -P 6 -I{} $J app/engine.js app/ai.js tools/sim.js -- tweak $g $s {}

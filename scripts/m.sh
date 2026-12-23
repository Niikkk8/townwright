npx tsx scripts/build.ts && npx tsx bin/town.ts export recordings/stray.jsonl recordings/model.html >/dev/null && npx tsx scripts/shot.ts "file:///$(pwd -W)/recordings/model.html" "$@"

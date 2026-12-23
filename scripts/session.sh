# Dev only: resets the throwaway copy, starts the town with a recording, runs a real Claude Code session in it.
cd "$(dirname "$0")/.."; ls demo/stray/.git >/dev/null || exit 1
P=$(netstat -ano | grep '127.0.0.1:4823.*LISTEN' | awk '{print $5}' | head -1); [ -n "$P" ] && powershell -c "if((Get-CimInstance Win32_Process -Filter 'ProcessId=$P').CommandLine -match 'townwright'){Stop-Process -Id $P}"
git -C demo/stray checkout -q -- . ; rm -f demo/stray/packages/art/src/cat/moods.ts
(npx tsx bin/town.ts demo/stray --no-open --record recordings/stray.jsonl > shots/server.log 2>&1 &); for i in $(seq 40); do grep -q http shots/server.log && break; sleep 1; done
cd demo/stray && claude -p "$(cat ../../recordings/prompt.txt)" --model claude-haiku-4-5 --permission-mode acceptEdits --allowedTools "Bash(sed:*)" "Bash(node:*)" "Bash(ls:*)" "Bash(cat:*)" Read Edit Write Glob Grep Task Agent < /dev/null 2>&1 | tail -3; git status --short

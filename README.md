# Townwright

Your repo as a city. Every folder is a block, every file is a building, and when Claude Code writes a file you watch it go up.

![A blueprint city built from a real repo, with Claude Code at work in it.](docs/town.gif)

## Try it

    npx townwright demo

That plays back a real Claude Code session on a small open source repo. No repo of your own needed, no Claude Code, no server. For your own:

    npx townwright /path/to/your/repo

Node 20 or newer, and a git repo. It opens in your browser.

Edits show up straight away. To see who made them, start Claude Code in that repo with the `claude --settings "..."` line the command prints. That line changes nothing in your repo. To set it once instead:

    npx townwright hooks /path/to/your/repo            # writes .claude/settings.local.json there
    npx townwright hooks /path/to/your/repo --remove

## What you are looking at

- Every folder is a block and every file is a building. The longer the file, the taller it is. Each window is a line of code, and blank lines are dark or shuttered.
- Claude and each helper it sends out drive a truck in their own colour to the file they are working on. A new file gets an empty plot, a crane, scaffolding and a crew, and goes up at its real height. An edit puts scaffolding on the floors that hold the changed lines, and the new lines stay lit.
- **When Claude stops to ask you something**, its tag turns yellow and the browser tab says "Claude needs you". You answer in the terminal.
- Trains join folders that import each other, bridges join files in the same block, and cable cars join files across the city.
- Click a building to read the file, open it in VS Code or Cursor, or copy a question about it for Claude.
- **Knock it down** shows what would break: that file falls, then everything that imports it, then everything that imports those. Nothing on your disk is touched, and one button puts it back.
- Three looks: night, stone and brick, and handmade.

| Key | |
|---|---|
| Drag, scroll, `W A S D` | look round, get closer, move |
| `/` | find a file |
| `F` | follow whoever is working |
| `Esc` | close the file |

A city holds up to 2,500 files. In a bigger repo the smallest ones are left out, and it says how many.

The first two versions are still there: the blueprint at `/blueprint` and the small town at `/town`.

## Share a session

    npx townwright /path/to/repo --record session.jsonl
    npx townwright export session.jsonl town.html

`town.html` replays the session in any browser with nothing to install. **It contains the source of every file shown.** Share it only if you would share the repo.

The 3D models are by [Kenney](https://kenney.nl), CC0, baked into the page when it is built ([credits](assets/CREDITS.md)).

## What leaves your machine

Nothing. The server listens on 127.0.0.1, refuses other sites and makes no model calls. Hooks send Claude Code's events to that server, which keeps the path, tool name and agent id and drops the rest.

Ignored files, `.env` files, keys and credentials get no building, and lines that look like secrets are hidden. That is pattern matching. It will miss some, so check before you share a recording.

## Limits

- The typing is an animation. Claude Code reports an edit once it is done.
- You cannot edit code in it.
- Agents are shown for Claude Code only. Edits from any other tool still appear, without a name.
- Files over 5,000 lines or 1 MB, lock files and binaries get no building. Lines are cut at 110 characters.
- An edit made through a shell command goes to the agent whose command was open. If two were open, nobody is shown.
- This version has only been run on Windows 11. An earlier one passed its tests on macOS and Linux.
- On Linux a very large repo can run out of file watches. It then looks for changes every 2 seconds and tells you which setting to raise.

## Licence

MIT. Includes three.js (MIT) and the fonts JetBrains Mono and Familjen Grotesk (SIL Open Font License).

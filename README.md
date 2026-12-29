# Townwright

See where Claude Code is working, and read what it wrote, on the building it is changing.

Your repo becomes a city: every folder is a block, every file is a building. When Claude edits a file, scaffolding goes up and the new lines appear on it, big enough to read.

![Claude Code writing a file. The code goes up on the scaffolding, then the camera pulls back to the whole repo as a city.](docs/town.webp)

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
- The camera goes to whoever is building and back out when they are done. Move, and it is yours; `F` hands it back.
- The code on the scaffolding is typed out for you to read. Claude Code reports an edit once it is made, so you see it a moment after, not key by key.
- **When Claude stops to ask you something, the whole city stops.** Cars, trains and people stand still, the light drops, one sign turns yellow and the browser tab says "Claude needs you". You answer in the terminal.
- Trains join folders that import each other, bridges join files in the same block, and cable cars join files across the city.
- **Changes** lists every file Claude has touched since you opened the page, with the lines added and taken out. Click one to see them in place. `N` goes to the next change, through every file.
- Click a building to read the file, open it in VS Code or Cursor, or copy a question about it for Claude.
- **Knock it down** shows what would break: that file falls, then everything that imports it, then everything that imports those. Nothing on your disk is touched, and one button puts it back.
- Three looks: night, stone and brick, and handmade.

| Key | |
|---|---|
| Drag, scroll | look around, zoom to the pointer |
| Right-drag | move with the mouse |
| Arrow keys | look around without the mouse |
| `T` | look straight down, and back |
| `W A S D`, `Q` `E` | move, turn. `Shift` is faster |
| Double-click a street | walk there: mouse to look, `E` to open the file ahead, `Space` to jump |
| `/` | find a file |
| `F` | follow whoever is working |
| `N` | next change |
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

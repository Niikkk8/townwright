# Townwright

Your repo as a town. When Claude Code edits a file, you watch the new lines go up on the building.

![A town built from this project's own source. A subagent puts up a new file, line by line.](docs/town.gif)

Every folder is a district, every file is a building, and the front of each building is its source. Fly down and read it.

## Run it

    npx townwright /path/to/your/repo

Node 20 or newer, and a git repo. It opens in your browser.

Edits show up straight away. To see who made them, start Claude Code in that repo with the `claude --settings "..."` line the command prints. Subagents get their own figure. That line changes nothing in your repo.

To set it once for a repo instead:

    npx townwright hooks /path/to/your/repo            # writes .claude/settings.local.json there
    npx townwright hooks /path/to/your/repo --remove

## Look around

- **Follow** (F) goes with whoever is building. Click a name to stay with one.
- **Whole town** (M). Drag to turn, scroll to zoom.
- **Fly** (WASD, drag to look, Q and E for down and up, Shift for speed).
- Point at a folder to light it up. Click a folder or a building to go there.
- **Day, dusk, night** (N). Sound is off until you turn it on.

Green lines are new. A building's colour comes from its folder. Its shade, shop front, windows and roof come from the kind of file, and a file being edited gets scaffolding and a crane. People with parcels walk along real imports, from the imported file to the one that needs it (JavaScript, TypeScript, CSS, Vue and Svelte).

## The stage

The same repo at `/stage`, built for reading. Each file is a building with one floor per function, class or constant, and the floor being edited slides out as
highlighted code with line numbers. There is one robot per
agent, and the camera follows whoever is writing while the new lines type themselves in. Subagents split off their
sender and come back to report, a new file assembles where it will live, each edit draws a line to every file that
imports the one changed, and a finished session ends on everything it touched. Deleted lines fall off and deleted files collapse. A green lamp marks each function a test
mentions, an amber flag marks a TODO, and what the agent changed stays outlined. Sound is off until you press it.

`F` follow, `M` overview, `W A S D` walk, `Tab` next agent, click a file to read it, scroll, `Esc` to go back. Export and
replay are only in the town so far.

## Show it off

- **Grow** (G) puts the town up again, file by file, in the order git first saw them.
- **Film** saves that as a video (MP4 or WebM, whichever the browser can record).
- **Postcard** (P) saves the view as a picture with the file count, line count and what this session changed.
- What this session changed is listed bottom left: file, who, lines added and removed. Click one to go there.

Pictures and films show folder and file names, and a close view shows source. Look before you send one.

## The tapestry

    npx townwright tapestry /path/to/your/repo

Your git history, embroidered. One scene for each commit (or for each stretch, when there are many), sewn as you watch on a long
cloth hung by candlelight: castles for new work, a dragon for a fix (moon and stars if it was done at night), a fleet for a
release, a host of strangers when a lock file grows, and along the lower border, under their own names, the files that were
deleted. The words under each scene quote the real commit.

**Film** plays it from the start and saves a video with sound. **Picture** saves the whole cloth as one long JPEG. It is a single
offline html file, also reachable from the town's **Tapestry** button. It reads commit subjects, dates, first names, file names
and line counts, never file contents. Look before you send it.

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
- A brand new folder gets its own ground after you press "Rebuild the town".
- Run on Windows 11 only so far. It is written for macOS and Linux too, but has not been run there yet.
- On Linux a very large repo can run out of file watches. It then looks for changes every 2 seconds and tells you which setting to raise.

## Licence

MIT. Includes three.js (MIT) and the fonts JetBrains Mono and Familjen Grotesk (SIL Open Font License).

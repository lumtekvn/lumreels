<p align="center">
  <a href="https://reels.lumtek.net"><img src="docs/img/readme/banner-en.jpg" alt="LumReels: type your content, pick a style, AI codes the scene and renders a 9:16 video" width="100%"></a>
</p>

<p align="center"><b>English</b> · <a href="README.vi.md">Tiếng Việt</a></p>

<p align="center">
  <a href="https://reels.lumtek.net"><img alt="Browse the styles" src="https://img.shields.io/badge/browse_styles-reels.lumtek.net-ff4f6d?style=for-the-badge"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-a46bff?style=for-the-badge"></a>
  <img alt="Node 22+" src="https://img.shields.io/badge/node-22%2B-3c873a?style=for-the-badge&logo=node.js&logoColor=white">
  <img alt="MCP ready" src="https://img.shields.io/badge/MCP-ready-111?style=for-the-badge">
  <a href="https://x.com/lumtekvn"><img alt="Follow @lumtekvn on X" src="https://img.shields.io/badge/%40lumtekvn-000?style=for-the-badge&logo=x&logoColor=white"></a>
  <a href="https://zernio.link/nam-nguyen"><img alt="Publish with Zernio" src="https://img.shields.io/badge/publish-Powered_by_Zernio-111?style=for-the-badge"></a>
  <a href="https://pahadiji.github.io/star-catcher/r/lumtekvn/lumreels/"><img alt="Star Catcher" src="https://pahadiji.github.io/star-catcher/badge/lumtekvn/lumreels/trending.svg"></a>
</p>

<p align="center">
  <b>LumReels turns a piece of text into a video in one of 160+ styles: the AI codes a brand-new animated scene for your words and renders it to MP4 (vertical 9:16, or 16:9, 4:3, 3:4) with music and voice-over.</b>
</p>

<p align="center">
  <img src="docs/img/readme/demo.webp" alt="Six videos made with LumReels: black hole, ten materials, risograph poster, nacre desert, PS1 low-poly game, long-exposure light trails" width="100%">
  <br><sub>Black hole · Ten materials · Risograph poster · Nacre desert · PS1 low-poly game · Long-exposure light trails</sub>
</p>

**Why LumReels**

- **Music with no copyright claims.** 8 music styles and ~30 sound effects are synthesized on your computer for each video: nothing licensed, nothing to download.
- **Voices that run on your computer.** English (Kokoro) and Vietnamese (VieNeu) voice-overs are generated on your computer, not by a cloud service; edge-tts (online) is only a fallback.
- **One-command install.** One line on macOS / Linux, one double-click on Windows.
- **Local AI models if you want them.** Ollama or LM Studio can write the scenes instead of a paid API, alongside Claude, OpenRouter, DeepSeek and Gemini.
- **Long video to reels.** Drop in a podcast or livestream up to 4 hours and get scored clips that stand on their own.
- **Works inside your coding agent.** A plugin for Claude Code, Codex CLI and Gemini CLI: type `/lumreels:make-video` and one sentence ([how](#use-it-from-your-coding-agent)).

**Install**

- **macOS / Linux:** `curl -fsSL https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/unix/install.sh | bash` then run `lumreels`
- **Windows:** download [`LumReels-Setup.zip`](https://github.com/lumtekvn/lumreels/releases/latest/download/LumReels-Setup.zip), extract it, double-click `LumReels-Setup.cmd`

Then paste an Anthropic key, or use Claude Code or a local model, and make your first video. Watch every style with sound on **[reels.lumtek.net](https://reels.lumtek.net)** · [Install details](#install)

<p align="center">
  <br>
  <a href="https://zernio.link/nam-nguyen">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/partners/zernio-logo-white.svg">
      <img src="docs/img/partners/zernio-logo-primary.svg" alt="Zernio" height="32">
    </picture>
  </a>
  <br><br>
</p>

<p align="center">
  <b>Sponsored by Zernio, our publishing partner.</b> Post finished videos from the <b>Publish</b> tab to TikTok, YouTube, Facebook, X and more. We test-posted to all four through LumReels.<br>
  The first 2 connected accounts are free. Posting to X is billed separately, per API call, from your Zernio balance.<br>
  <sub>Zernio sponsors LumReels. Zernio links in this README are also affiliate links: Lumtek earns a commission if you subscribe through them. Setup: <a href="#publish-with-zernio">Publish with Zernio</a>.</sub>
</p>

---

## What it does

No stock footage and no drag-and-drop templates. The AI reads a written description of the style and **codes a brand-new HTML/SVG/WebGL scene** for your content, checks its own preview frames, then renders an MP4 with music, sound effects and an English or Vietnamese voice-over: vertical 9:16 (1080×1920) by default, or 16:9 (1920×1080), 4:3 (1440×1080) and 3:4 (1080×1440).

|  |  |
|---|---|
| 🎬 **160+ styles** | Faceless explainers, ads, mixed-media and Vietnamese culture: cosmic shaders, low-poly 3D, paper cut-outs, 8-bit pixel art, risograph, terminal UIs… Each style is a text file (palette, fonts, layout, beat-by-beat timing), not a video. |
| ✍️ **AI writes the scene** | Claude writes a fresh scene for every piece of content, then checks its own preview frames and fixes what it sees. A **Rewrite script** button fits your text into the style's slots. |
| 🔊 **Sound included** | 8 music styles and ~30 sound effects, all synthesized and synced to the motion. English voices come from Kokoro and Vietnamese voices from VieNeu, both running locally with edge-tts as fallback. Mixed to −14 LUFS. Swap music or voice without re-rendering the picture. |
| 🧩 **Many styles at once** | Turn on **Pick multiple**, choose up to 12 styles, type your content once: one video per style (also `POST /api/jobs/batch`, `--template 009,045`, MCP `templateIds`). |
| 🤖 **Built for AI agents** | MCP server, CLI and REST. Claude, Codex or any agent can create a video, submit a scene, preview, render, schedule, and drop the MP4 into a Google Drive folder. |
| ⏱️ **3 seconds to 10 minutes** | Type `90` or `1:30`. Long videos are split into scenes, and every frame is a pure function of time, so renders are deterministic. |
| 🔤 **Typography that holds up** | 25 font families with full Vietnamese diacritics. Missing glyphs, overflowing text and tiny type are flagged before rendering. |
| ✂️ **Edit your own footage** (beta) | Drop in a talking-head clip you filmed and pick an edit style: LumReels transcribes it (Whisper large-v3, Vietnamese or English), lets Claude cut the pauses, false starts and retakes, then adds word-timed captions, **motion graphics timed to your words** (picked from the transcript with no AI call: spoken figures become counters, "first… second…" becomes a checklist, names get a lower third, key phrases a callout; on by default for styles that have graphics and limited to the types each style allows, `--motion on` adds them to plain styles too; preview and switch each one off in Studio), punch-in zooms, a 9:16 reframe that follows your face, your music ducked under your voice and sound effects, mixed to −14 LUFS. Revise in plain words ("cut the first 3 seconds", "fewer zooms") without re-analysing. One-time setup: `node edit/setup.mjs` (Python 3.10–3.12, ~6 GB with the speech model). UI tab, `node cli.mjs edit [--lang en] [--motion auto|on|off]`, REST `/api/edits`, MCP `edit_video`. |
| 🎞️ **Long video to reels** (beta) | Paste a file path or a YouTube link (yt-dlp, only videos you have the rights to) of a podcast or livestream up to 4 hours: LumReels transcribes it in resumable 5-minute blocks, Claude picks moments that stand on their own, scores them 0–100 and says why. Review, nudge the edges, pick a style per clip, then build each one into a 9:16 reel you can keep editing in Studio, or let it auto-build the top N. UI tab, `node cli.mjs long`, REST `/api/longs`, MCP `cut_long_video`. |
| 🎥 **B-roll** (beta) | In Edit, LumReels reads what you say and suggests matching cutaways: free stock from Pexels and Pixabay (your own free key), your own clips from **My footage** (tag them, say the tag, it cuts in), or a segment you pick from YouTube right inside the app (search by keyword, Creative Commons by default, set in/out while watching, up to 60 s). Or tick up to 5 clips with **Let AI look** and press **AI pick segments**: the AI watches them and proposes which 2–6 s parts fit which moment of your talk, with a reason for each; accept one or all. B-roll gets its own row on the Studio timeline. CLI `broll-lib`, MCP `add_broll`. |
| 🪄 **AI shots, your own key** (beta) | Under a finished video, open **AI shots**: paste your OpenRouter key, pick AI clip or AI image, a model and 1–3 shots. LumReels grabs the exact frame of your coded scene as the first frame, so the shot continues the scene instead of looking like stock. You see the price first (from OpenRouter, per model, e.g. 2 × 4 s × $0.03/s = $0.24) and nothing runs until you confirm; a per-video spend cap (default $1) blocks the rest. The result is `ai.mp4` next to the untouched original. The key stays on your computer and only goes to openrouter.ai. REST `/api/jobs/<id>/ai-shots`. |
| 🎁 **Claude Code Wrapped** | Your year with Claude Code as a 9:16 reel: prompts, sessions, active days, longest streak, power hour, top projects, top tools, go-to model and tokens, read from the Claude Code logs on your machine (`~/.claude/projects`). No AI, nothing uploaded, no message content or full paths on the video; preview the numbers and untick anything before rendering, or hide project names. **Wrapped** button in the top bar, `node cli.mjs wrapped`, MCP `make_wrapped`. |

## Shop video for Vietnamese sellers

Tab **Shop video** (or MCP tools `make_seller_video`, `seller_check`): drop real product photos or clips, pick a layout (intro, price/promo, compare, customer review), and get a vertical 9:16 video with a Vietnamese voice that always says the product name. A pronunciation box changes how the name is spoken while the screen keeps the real name; prices are read out in words. Scenes are built by code, so no AI cost and product photos are never altered.

Before export, a checker flags (never blocks) wording that TikTok Shop / Shopee often remove ("rẻ nhất", "cam kết 100%", medical claims for food or supplements…), stills-only videos, length and ratio. Rules live in `generator/vn-seller-rules.json` with a source for each. When the video has AI parts (AI voice, cloned voice, AI images), a fixed "Nội dung có sử dụng AI" label is on by default (Decree 142/2026/NĐ-CP, Art. 18). Reference only, not legal advice.

## Style library

<p align="center">
  <a href="https://reels.lumtek.net"><img src="docs/img/readme/mau.jpg" alt="Grid of LumReels styles" width="100%"></a>
  <br><sub>Every style has been test-rendered with LumReels itself. Click to watch them with sound on <a href="https://reels.lumtek.net">reels.lumtek.net</a>.</sub>
</p>

### Share and remix styles

- **Style code.** Every finished video has a **Style code** button that gives a short code such as `LR1~045~30~16x9~chill`. Paste it into **Paste style code** and LumReels opens the same template, length, frame, music and voice. The code never contains your text, your cloned voice or any key.
- **Remix this video** loads a finished video's settings back into the form, so you only type new content.
- **Style Hub.** Community packs live in [`packs/community/`](packs/community/) and show up under **Style Hub** in the app. You read the full preview before anything is installed, and community styles always render in locked mode. Submit yours by pull request: [CONTRIBUTING.md](CONTRIBUTING.md#submit-a-style-pack-to-the-style-hub).
- **"Made with LumReels" caption line** is off by default. Turn it on in the Style code window if you want it; nothing is ever stamped on the video.

## Install

### macOS / Linux: one command

```bash
curl -fsSL https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/unix/install.sh | bash
lumreels        # starts the app and opens http://127.0.0.1:4400
```

1. The installer checks for **Node 22+**, **ffmpeg**, **Chrome or Chromium** and **git**. On macOS it installs what is missing with Homebrew if you have it (it never installs Homebrew itself; without it you get the command for each tool). On Linux it uses `apt`, `dnf` or `pacman`: it shows the exact `sudo` command and runs it only after you answer `y`.
2. It clones LumReels into `~/.lumreels/app` at the **latest release tag** (`v*`), runs `npm install`, and writes a small `lumreels` command into `~/.local/bin`. It does not edit your shell profile: if `~/.local/bin` is not on your `PATH`, it prints the line to add.
3. On first launch the **System check** screen opens: paste an Anthropic key or sign in to Claude Code, then click **Make your first video**.

- Check only, change nothing: `curl -fsSL …/install.sh | bash -s -- --dry-run`. Prefer to read it first: `curl -fsSLO https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/unix/install.sh`, read `install.sh`, then `bash install.sh`.
- Options: `--ref v0.6.0` (tag, commit or branch), `--dir <path>` (or `LUMREELS_INSTALL_DIR`), `--bin <path>`, `--yes` (no questions before `sudo`), `--no-deps` (only report missing tools).
- Safe to re-run, and that is how you update. `lumreels update` does the same from the installed copy, once that copy includes `install/unix/install.sh` (releases after v0.6.0; on v0.6.0 run the one-line command again). A clone you switched to your own branch stays on that branch. Log: `~/.lumreels/install.log`.
- Linux: many distros ship a Node older than 22. The installer only takes the distro's `nodejs` package when it is 22 or newer; otherwise it points you to [nodejs.org](https://nodejs.org/en/download) or `nvm install 22`. Chrome installed somewhere unusual: `export CHROME_PATH=/path/to/chrome`.
- `lumreels <command>` runs the CLI, for example `lumreels templates` or `lumreels make --template 009 --content "…"`.
- Uninstall: move any videos you want to keep out of `~/.lumreels/app/jobs`, then `rm -rf ~/.lumreels/app ~/.local/bin/lumreels`. Keys and voices stay in `~/.lumreels` until you delete it.

### Windows: one file, double-click

1. Download [`LumReels-Setup.zip`](https://github.com/lumtekvn/lumreels/releases/latest/download/LumReels-Setup.zip) from the [latest release](https://github.com/lumtekvn/lumreels/releases/latest), extract it, and double-click `LumReels-Setup.cmd` inside.
2. The installer checks for and installs what is missing through `winget`: **Node 22+**, **ffmpeg**, **Google Chrome**, **Git** (anything already there is skipped). It then fetches LumReels into `%LOCALAPPDATA%\LumReels\app`, runs `npm install`, adds a **LumReels** shortcut to the Desktop and Start Menu, and opens the app.
3. On first launch the **System check** screen opens: paste an Anthropic key or sign in to Claude Code, then click **Make your first video**.

Or paste one command into PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -c "irm https://raw.githubusercontent.com/lumtekvn/lumreels/main/install/windows/install.ps1 | iex"
```

- No admin rights needed when a package has a per-user build (`winget --scope user`); Node and Chrome may ask for admin once.
- The installer takes the **latest release tag** (`v*`); with no tag yet it uses `main` and prints a warning. Pin another version with `-Ref v0.2.0` (tag, commit or branch).
- Safe to re-run: an existing install only moves to that `-Ref` and runs `npm install`. Check only, install nothing: `LumReels-Setup.cmd -DryRun`.
- Log: `%LOCALAPPDATA%\LumReels\install.log`. No `winget` on the machine: install **App Installer** from the Microsoft Store and run it again.
- Uninstall: `powershell -ExecutionPolicy Bypass -File "%LOCALAPPDATA%\LumReels\app\install\windows\uninstall.ps1"`. Rendered videos move to `~/.lumreels/backup-…`; keys and voices in `~/.lumreels` stay unless you add `-Purge`.

**Antivirus warnings.** Some antivirus tools (Kaspersky reported `HEUR:Trojan.BAT.Alien.gen`) flag installer scripts by pattern, not by what they do. What the files do: `LumReels-Setup.cmd` only runs `install.ps1` from the same folder (no download); `install.ps1` installs Node, ffmpeg, Chrome and Git through `winget`, clones this repo and runs `npm install`; `start.cmd` opens a minimized PowerShell window that starts the local server on port 4400 and opens your browser. `-ExecutionPolicy Bypass` applies to that one process only and changes no machine setting. Every script is plain text: read it before running, and check the zip against the SHA-256 in the release notes.

**For maintainers:** the installer only sees a new version once a `v*` tag exists on GitHub. To release: bump `version` in `package.json`, commit to `main`, then
`git tag -a v0.2.0 -m "LumReels 0.2.0" && git push origin v0.2.0`. Then attach `LumReels-Setup.zip` (built by `node install/windows/make-setup-zip.mjs`) to the release and paste its SHA-256 into the notes. Use `vX.Y.Z` (the installer sorts by version, so `v0.10.0` beats `v0.9.0`).

### Manual install (any OS)

You need **Node 22+**, **ffmpeg** and **Google Chrome**.

```bash
git clone https://github.com/lumtekvn/lumreels.git
cd lumreels
npm install      # copies three/gsap and 25 font families
npm start        # opens http://127.0.0.1:4400
```

`npm start` checks GitHub for a newer version first and offers to update (`git pull` + `npm install` when dependencies changed). The UI also shows a banner when an update is available. Skip with `LUMREELS_SKIP_UPDATE=1`, auto-accept with `LUMREELS_AUTO_UPDATE=1`.

Pick a style, type your content, choose length, music and voice, then hit **Build video**. The web UI is in English and Vietnamese: it follows your browser language, and the **EN / VI** switch in the top-right corner changes it. The API, CLI and MCP tools work with content in any language.

<p align="center"><img src="docs/img/ui-luoi-mau.png" alt="LumReels UI: style grid on the left; content, length and audio on the right" width="88%"></p>

**Which AI writes the scenes?** LumReels picks the first one available:

1. `api`: an Anthropic key (see below).
2. `claude`: [Claude Code](https://claude.com/claude-code) installed and signed in (`claude auth login`).
3. `agent`: neither, so the job waits for an outside agent to submit the scene over MCP/REST, then renders it.

If the Anthropic key is wrong or revoked (401/403) and Claude Code is available, an *Auto* job switches to Claude Code; otherwise the job fails with a plain message on how to fix it.

**Anthropic key.** Paste it in the app: **System check** → *Paste your Anthropic key* → **Save and check** (the app calls `GET /v1/models`, which costs no tokens, and tells you whether the key works). The key is stored in `~/.lumreels/credentials.json` (move it with `LUMREELS_HOME`), readable only by your account (Windows `icacls`, macOS/Linux `chmod 600`), never written to the repo's `.env`, and never shown in logs or the UI beyond its last 4 characters. When several sources exist, LumReels uses:

1. the key set in the app (`~/.lumreels/credentials.json`);
2. the process environment variable `ANTHROPIC_API_KEY`;
3. `ANTHROPIC_API_KEY` in the `.env` file in the LumReels folder.

**Remove key from app** falls back to 2 or 3 if present. Changing the key in the app takes effect immediately, no restart.

**Other AI providers (optional).** The `api` engine can also go through a third-party provider: **System check** → *AI provider (API)* → pick **OpenRouter**, **DeepSeek**, **Gemini**, **Ollama** or **LM Studio** (both run on this computer), or **Custom** (any OpenAI-compatible `/chat/completions` or Anthropic-compatible `/v1/messages` endpoint). Fill in the Base URL (pre-filled from each provider's docs), the API key, and the model names for scenes / review / script rewrite (free text; review and rewrite default to the scene model), then **Test connection** (one tiny request; it tells you plainly about 401, a wrong path (404), a wrong model name or a timeout) and **Save and use**.

- Each provider has its own key, stored in the same `~/.lumreels/credentials.json` with the same locked-down permissions, shown only by its last 4 characters. A key is tied to the host it was saved for: point the Base URL at a different host and the old key is dropped instead of being sent there.
- Base URLs must be `https://`; plain `http://` is only allowed for `localhost` / `127.0.0.1`.
- Cost: enter $ per 1M input/output tokens if you want it tracked; otherwise the cost shows as "unknown" (no guessing with Anthropic prices). The Opus/Sonnet/Haiku model picker only applies to Anthropic.
- Untick *Model accepts images* for text-only models (DeepSeek, most local models): the template frames are then left out.
- Settings in the app win over `.env`: `LLM_PROVIDER`, `LLM_KIND`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_GEN_MODEL`, `LLM_REVIEW_MODEL`, `LLM_REWRITE_MODEL`, `LLM_PRICE_IN`, `LLM_PRICE_OUT`, `LLM_VISION`, `LLM_MAX_TOKENS` (see `.env.example`).
- The **Claude Code** engine is unchanged and always uses your own Claude sign-in. LumReels deliberately does not pass a third-party `ANTHROPIC_BASE_URL` to it, because that would send your Claude login token to that provider.

**System check** (`GET /api/doctor`) lists Node, ffmpeg, Chrome, free disk space, an AI scene writer (required) and the API key, Claude Code, voices, Git, Ollama (optional), each with a fix. It opens by itself when even the render tools (Node, ffmpeg, Chrome, disk) are missing.

**Your first video costs $0.** As soon as the render tools are there, with no AI and no key, a **Make your first video** card (also the **$0 video** button in the top bar) offers ready-made scenes: a text-message story, a terminal screen and a Bauhaus poster. Pick one, edit the title, up to 4 lines and the closing line, and in about a minute you get a 10-second vertical 9:16 video with music and sound effects. Same from the terminal: `node cli.mjs starters`, then `node cli.mjs make --starter chat --title "Sam" --lines 'Filming a video tonight?|Sure, but I have zero ideas' --cta "Type it, get a video. $0."`; from an agent: the MCP tool `make_video_free`.

**Free AI.** To let AI write new scenes without paying, System check lists three paths side by side: Claude Code (your Claude Pro/Max plan), an Anthropic key (pay per use), or free: **Ollama** on your machine (detected at `localhost:11434`, pick an installed model) or **OpenRouter** `:free` models (free key, about 50 requests a day). Free models write weaker scenes than Claude; if a scene fails, rebuild it or use a ready-made scene.

**Voice-over** is optional. Music and sound effects need nothing extra.

```bash
pip install kokoro soundfile   # English voices, runs locally
pip install vieneu             # Vietnamese voices, runs locally
pip install edge-tts           # online fallback for both
```

No Python, or a slow computer? [Create a VieNeu API key](https://www.vieneu.io/#/developer?create=live), then paste it in System check → Voice-over (or set `VIENEU_API_KEY`) to add online Vietnamese voices (`vnapi:<id>`). Billed per character by VieNeu, and only used when you pick one of those voices. See the [docs](https://docs.vieneu.io/docs/cloud-api/quickstart) or [vieneu.io](https://www.vieneu.io/).

## Try it with your agent

### Use it from your coding agent

Install LumReels first ([Install](#install)), then add the plugin. It brings the `make-video` skill (how to pick a style, write the scene, check the preview and render) and the LumReels MCP server, which finds your install by itself (`%LOCALAPPDATA%\LumReels\app`, `~/.lumreels/app`, or the folder in `LUMREELS_DIR`).

**Claude Code**

```
/plugin marketplace add lumtekvn/lumreels
/plugin install lumreels@lumreels
```

Then ask in plain words, or call the skill: `/lumreels:make-video a 15-second reel: 3 habits that save $200 a month`.

**Codex CLI**

```bash
codex plugin marketplace add lumtekvn/lumreels
codex plugin add lumreels@lumreels
```

**Gemini CLI**

```bash
gemini extensions install https://github.com/lumtekvn/lumreels
```

**Any agent that reads Agent Skills** (Cursor, OpenCode, GitHub Copilot and others): `npx skills add lumtekvn/lumreels` installs the skill only; add the MCP server as shown below.

Already added `lumreels` with `claude mcp add`? Remove it (`claude mcp remove lumreels`) after installing the plugin, so the tools are not listed twice.

### Add the MCP server by hand

LumReels ships an MCP server (stdio) at `mcp/server.mjs`. With the macOS/Linux installer it lives in `~/.lumreels/app/mcp/server.mjs`, with the Windows installer in `%LOCALAPPDATA%\LumReels\app\mcp\server.mjs`; with a manual install, use the folder you cloned.

**Claude Code**

```bash
claude mcp add --scope user lumreels -- node /path/to/lumreels/mcp/server.mjs
claude mcp list    # lumreels should show as Connected
```

**Codex CLI**

```bash
codex mcp add lumreels -- node /path/to/lumreels/mcp/server.mjs
```

or add it to `~/.codex/config.toml` yourself:

```toml
[mcp_servers.lumreels]
command = "node"
args = ["/path/to/lumreels/mcp/server.mjs"]
startup_timeout_sec = 30
tool_timeout_sec = 180
```

**Claude Desktop or any other MCP client**

```jsonc
// claude_desktop_config.json, .mcp.json, or any MCP client config
{
  "mcpServers": {
    "lumreels": { "command": "node", "args": ["/path/to/lumreels/mcp/server.mjs"] }
  }
}
```

Tools include `list_templates`, `rewrite_script`, `create_video`, `submit_scene`, `preview_job`, `render_job` and `set_audio`. Try asking your agent: *"Every morning at 7, take the latest news, make a 30-second video in style 009 and put it in my Drive."*

```bash
node cli.mjs make --template 009 --content script.txt --duration 30 --at 2026-12-01T07:00
node cli.mjs make --template 009 --content script.txt --ratio 16:9   # 9:16 (default) · 16:9 · 4:3 · 3:4
```

## Launch video from a repo, and a video for every release

Paste a GitHub repo, a web page or a README and LumReels drafts the video for you: name, description, stars, features, install command, a code snippet and up to 2 screenshots from the README. In the app open **Make a video from a repo link, web page or README** above the text box. Text fetched from the web is treated as data: the scene prompt wraps it and the job runs locked.

```bash
node cli.mjs launch-video https://github.com/owner/repo            # launch video, 20 s, 16:9
node cli.mjs launch-video owner/repo --release v1.2.0               # "what's new" from the release notes
node cli.mjs launch-video . --brief-only                            # this project folder, only print the brief
```

Agents: MCP tool `make_launch_video` (*"make a launch video for this repo"*).

**GitHub Action:** a video for every release, attached to the release. Copy [`docs/examples/lumreels-release-video.yml`](docs/examples/lumreels-release-video.yml) into `.github/workflows/` and add your own `ANTHROPIC_API_KEY` as a repository secret (inputs: [`action/action.yml`](action/action.yml)).

## Publish with Zernio

Post a finished video to TikTok, Instagram Reels, YouTube Shorts and more through [Zernio](https://zernio.link/nam-nguyen) (our sponsor and publishing partner; the first 2 connected accounts are free; this is an affiliate link, so Lumtek gets a commission if you subscribe).

1. [Create a Zernio account](https://zernio.link/nam-nguyen), connect your social accounts on zernio.com, then create an API key (Dashboard > API keys).
2. In the app open the **Publish** tab, paste the key (`sk_…` or a restricted `zrk_…` key), press *Save and check key*. The key is checked first and only saved if it works, so a bad paste never replaces a working key. It stays in `~/.lumreels/credentials.json` (or set `ZERNIO_API_KEY`).
3. Pick a video, tick accounts, for TikTok choose who can watch (no preset, as TikTok requires) and whether to allow comments, Duet and Stitch, edit the caption (prefilled from the script), post now or schedule, press **Publish**. The form clears after sending, and pressing Publish twice with the same content returns the first post instead of posting again. Each platform shows publishing / published + link / failed + how to fix. Every finished video card also has a **Publish** button.
4. **Write with AI**: next to the caption, one click writes a short caption in the language of the video plus 3 to 6 hashtags, using the same AI LumReels already uses (the provider set in *System check*, or Claude Code). Picking a video with an empty hashtag box fills the hashtags on its own and never overwrites a caption you edited. No AI set up: the tab says so and links to *System check*.
5. **Use a video file**: no finished video yet, or a video made elsewhere? Press *Use a video file* (or *Choose a video file on this computer* when the strip is empty) and pick an `.mp4` or `.mov` up to 1 GB. It is checked (extension, file signature, ffprobe), saved in `~/.lumreels/publish-uploads/`, shows up in the video strip, and posts like any other video. No AI key needed. CLI: `publish --file <path>`; MCP: `publish_video` with `video: "file/<id>"` (see `list_publish_videos`) or `file` (absolute path inside the LumReels data folders or `OUTPUT_DIR`). The YouTube title is the first line of the caption unless you set one.
6. **Auto-publish** (off by default): turn on the switch in the Publish tab, tick the accounts, choose *right away* or a fixed daily time, and the AI label. Every video rendered from a template while the app is running then gets an AI caption + hashtags and is posted. TikTok never gets a privacy level picked for you: the video goes to your TikTok drafts (Creator Inbox) and you post it in the TikTok app. Other platforms post directly. Each video is auto-posted once (a re-render does not post again, a retry reuses the same caption and the same Idempotency-Key); failures show under *Sent* with a Retry button. Settings live in `~/.lumreels/publish-auto.json`. Videos rendered from the CLI are not auto-posted.

```bash
node cli.mjs publish-accounts
node cli.mjs publish <jobId> --platforms tiktok,youtube --hashtags "money, tips" --consent --privacy SELF_ONLY --wait
node cli.mjs publish <jobId> --accounts <id> --at 2026-12-20T19:00     # schedule (local time)
node cli.mjs publish --file ./clip.mp4 --platforms youtube --caption "Hello" --wait   # any .mp4/.mov on disk
node cli.mjs publish-status <postId>
```

MCP tools: `list_publish_accounts`, `list_publish_videos`, `publish_video`, `get_publish_status` (CLI and MCP answer in English unless `LUMREELS_LANG`/`LANG` starts with `vi`). REST: `GET /api/publish/accounts`, `POST /api/publish/upload` (raw file body + `X-File-Name`), `POST /api/publish`, `GET /api/publish/posts/:id`, `POST /api/publish/caption` (AI caption + hashtags), `GET|POST /api/publish/auto` (auto-publish settings), `POST /api/publish/auto/run` (retry a failed auto-publish; only for a video with an auto-publish error), `POST /api/publish/resend` (retry a post stuck in "Unknown" with the same idempotency key). AI captions fit the smallest text limit of the picked accounts (X 280, Bluesky 300, hashtags included) and use the language of the video content. TikTok needs `--consent` (you reviewed the video and agree to post) and `--privacy` (who can watch, one of the levels `publish-accounts` lists for that account; `--comments`, `--duet`, `--stitch` are off unless you add them). MCP: `tiktokPrivacy`. Zernio limits: 25 posts an hour per account; 15 TikTok videos per rolling 24 hours (beyond that Zernio holds the post and publishes it when a slot frees). Try the tab without a key: `LUMREELS_ZERNIO_MOCK=1 npm start` (fake Zernio, nothing is posted; add `LUMREELS_CAPTION_MOCK=1` for a fake AI caption).

## How it works

```
content + style ──► PROMPT (style guidance + scene-authoring rules)
                     │
                     ▼
          AI writes scene/index.html ──► 16-frame preview + font check ──► AI fixes
                     │
                     ▼
   HyperFrames (headless Chrome) renders 1080×1920 (or 16:9 · 4:3 · 3:4) @ 30fps ──► mix music · SFX · voice ──► out.mp4
```

Each scene is an HTML page that declares `VideoScene.define({ duration, render(t) })`. Every frame is a pure function of `t`, so DOM, SVG, Canvas, WebGL shaders and Three.js all render frame-exact.

### Know the cost first, resume when a render fails

Before you hit Build, the form shows what the video will cost and how long it takes: AI tokens and dollars for the provider you picked (Claude API at list price, your own price for other providers, $0 for Ollama / LM Studio, "included in your plan" for Claude Code), plus scene-writing and render time based on the videos this machine already built. Same numbers from the CLI (`node cli.mjs estimate --template 009 --duration 60`) and MCP (`estimate_video`, and inside `create_video`).

Longer videos render in parts, split on the scenes the AI wrote. If a part fails, **Resume** re-renders only that part and the ones after it, keeps the finished parts and never calls the AI again (CLI `node cli.mjs resume <jobId>`, MCP `resume_job`).

## Docs

The detailed docs are in Vietnamese for now. Machine translation handles them well, and the code and CLI flags are self-explanatory.

| | |
|---|---|
| [docs/CHI-TIET.md](docs/CHI-TIET.md) | `.env` options, job lifecycle, full CLI/REST/MCP reference, folder layout, audio, **adding a new style** |
| [docs/HUONG-DAN-KET-NOI-AGENT.md](docs/HUONG-DAN-KET-NOI-AGENT.md) | Connecting Claude, ChatGPT/Codex, scheduling, Google Drive export (with screenshots) |
| [engine/AUTHORING.md](engine/AUTHORING.md) | Scene-authoring rules for the AI (or for you) |
| [templates/GUIDANCE-SPEC.md](templates/GUIDANCE-SPEC.md) | The 12-section format for describing a style |

## License

[MIT](LICENSE). Rendering by [HyperFrames](https://www.npmjs.com/package/hyperframes) (Apache-2.0); fonts under OFL; English TTS by [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0). The repo ships no reference videos. Each style is only a written description, and all on-screen text comes from your content. Third-party licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<p align="center"><sub>Made by Lumtek · Vietnam · <a href="https://x.com/lumtekvn">X @lumtekvn</a></sub></p>

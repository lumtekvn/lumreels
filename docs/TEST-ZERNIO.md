# Test LumReels + Zernio publishing

This guide is for the Zernio team. It installs the test build from the branch `feat/zernio-tester` and posts one video through your Zernio account. It takes about 15 minutes, most of it the install.

**No AI key is needed for this flow.** You bring your own video file, so nothing is generated. Only the **Write with AI** button next to the caption needs an AI provider (set in *System check*); skip it and type the caption yourself.

## 1. Install the test build

### Windows 10/11

1. Download `LumReels-Setup.zip` from the latest release: https://github.com/lumtekvn/lumreels/releases/latest
2. Extract the whole zip to a folder.
3. Open **cmd** in that folder (type `cmd` in the Explorer address bar and press Enter), then run:

   ```bat
   LumReels-Setup.cmd -Ref feat/zernio-tester
   ```

   The `.cmd` passes `-Ref` straight to `install.ps1`. It installs what is missing (Node 22+, ffmpeg, Google Chrome, Git) through `winget`, clones the repo into `%LOCALAPPDATA%\LumReels\app` on the branch `feat/zernio-tester`, runs `npm install`, adds a **LumReels** shortcut and opens the app at http://127.0.0.1:4400.
4. To update later, run the same command again. Always keep `-Ref feat/zernio-tester` when you re-run the installer from the release zip, otherwise it moves the install to the release tag, which does not have this test build.

### macOS / Linux

You need **Node 22+**, **ffmpeg**, **Google Chrome** and **git** (macOS: `brew install node ffmpeg git` and Chrome from google.com/chrome).

```bash
git clone -b feat/zernio-tester https://github.com/lumtekvn/lumreels.git
cd lumreels
npm install
npm start        # opens http://127.0.0.1:4400
```

### Updates stay on the test branch

`npm start` checks GitHub before starting, and the app shows a banner when there is something new. Both follow the branch you installed from: they only report and pull new commits of `feat/zernio-tester`, never `main` or a release tag. To update: quit the app, run `npm start` in the app folder (Windows: `%LOCALAPPDATA%\LumReels\app`), answer `Y`.

## 2. Publish one video

1. On first launch a *System check* screen may open and ask for an AI key. Close it, it is not needed here. Switch the UI to English with **EN** at the top right.
2. Open the **Publish** tab.
3. Paste your **Zernio API key** (Dashboard > API keys on zernio.com, `sk_…` or a restricted `zrk_…` key with write access) and press **Save and check key**. The key is verified before it is saved and stays on this computer only (`~/.lumreels/credentials.json`). Connect your social accounts on zernio.com first, then press **Reload** next to *Post to*.
4. Get a sample video: download https://reels.lumtek.net/media/017.mp4 (vertical mp4), or use any `.mp4` / `.mov` you have, up to 1 GB.
5. Press **Choose a video file on this computer** (shown when no video exists yet; later the button is called **Use a video file**) and pick the file. It uploads to the local app, is checked (extension, file signature, ffprobe) and appears in the video strip, already selected.
6. Tick one or more accounts under **Post to**. For TikTok, pick who can watch (there is no default, as TikTok requires) and tick the consent box.
7. Type a caption and hashtags, or press **Write with AI** if an AI provider is set up.
8. Choose **Post now** or **Schedule** (pick a time), then press **Publish**.
9. Watch the status under **Sent**: each platform shows *Publishing*, then *Published* with a **View post** link, or *Failed* with how to fix it and a **Retry** button. **Refresh** asks Zernio again.

Want to try the screens without posting anything? Start the app with a fake Zernio on this computer (any key shaped like `sk_` plus 20 or more letters and digits works). Quit the running app first, then in the app folder:

```bash
LUMREELS_ZERNIO_MOCK=1 npm start            # macOS / Linux
```

```bat
set LUMREELS_ZERNIO_MOCK=1 && npm start     & rem Windows cmd
```

```powershell
$env:LUMREELS_ZERNIO_MOCK = '1'; npm start  # Windows PowerShell
```

## 3. Try the CLI and MCP (optional)

Run these in the app folder. The CLI uses the key saved in the app, or `ZERNIO_API_KEY`. Output is in English (set `LUMREELS_LANG=vi` for Vietnamese). The YouTube title is the first line of the caption unless you pass `--title`.

```bash
node cli.mjs publish-accounts
node cli.mjs publish --file /path/to/video.mp4 --platforms youtube --caption "Hello from LumReels" --wait
node cli.mjs publish --file ./video.mp4 --accounts <accountId> --at 2026-12-20T19:00     # schedule, local time
node cli.mjs publish-status <postId>
```

TikTok also needs `--consent --privacy <level>` (levels are listed by `publish-accounts`).

MCP (Claude Desktop, Claude Code, Cursor, any MCP client):

```jsonc
{ "mcpServers": { "lumreels": { "command": "node", "args": ["/full/path/to/lumreels/mcp/server.mjs"] } } }
```

Tools: `list_publish_accounts`, `list_publish_videos`, `publish_video`, `get_publish_status`. For safety the agent can only post files LumReels already holds: pass `video` as `file/<id>` (a file you added in the Publish tab; `list_publish_videos` lists them), `job/<id>` or `edit/<id>`, or `file` with an absolute path inside the LumReels data folders or `OUTPUT_DIR`. Any other file on disk: add it in the Publish tab first, or use the CLI `--file`. Try asking the agent: *"List my publish accounts, then post my latest uploaded video to my YouTube account with the caption 'Test'."*

## 4. Send feedback

Open an issue at https://github.com/lumtekvn/lumreels/issues (add the label or title prefix `zernio`), or reply in our shared channel. Helpful to include: OS, what you clicked, the status line or error text, the post id, and the app log (**App log** at the bottom of the page). The log never contains your API key.

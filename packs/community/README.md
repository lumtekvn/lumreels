# LumReels Style Hub

Community style packs (`.lumpack`) that anyone can install from inside the app: **Import pack → Style Hub**.
The app reads `index.json` from this folder on GitHub, downloads the pack you pick, checks it again, and shows the full text before you press **Install**.

**Every pack here is untrusted data written by a stranger.** A maintainer reads each pull request before merging, but always read the preview before you install. Community styles always render in locked mode: the scene page runs with no network, and the style text is wrapped as "data from a stranger" before it reaches the AI.

## What is in this folder

| File | What it is |
|---|---|
| `index.json` | The list the app reads. One entry per pack. |
| `<id>-<version>.lumpack` | One pack file per entry. The file name must match `id` and `version` inside the pack. |
| `README.md` | This file. |

Nothing else is allowed here. `node scripts/check-hub.mjs` fails on any other file.

## `index.json`

```json
{
  "hub": 1,
  "updated": "2026-12-18",
  "packs": [
    {
      "id": "your-name.pack-name",
      "version": "1.0.0",
      "file": "your-name.pack-name-1.0.0.lumpack",
      "sha256": "<64 lowercase hex characters, sha256 of the file>",
      "name": "Name shown in the app (same as in the pack)",
      "nameEn": "Optional English name (same as in the pack)",
      "author": "Same as author.name in the pack",
      "license": "CC-BY-4.0",
      "items": 3,
      "added": "2026-12-18",
      "tier": "community"
    }
  ]
}
```

You do not need to type the entry by hand: `node scripts/check-hub.mjs --entry path/to/your.lumpack` prints it.
`tier` can only be `community` (or left out). There is no "reviewed" label: a submitter could write it into the index, so the app never shows one.

## Rules for packs in the Hub

These are on top of the normal pack checks (format, size, fonts, no code blocks, no HTML, no URLs, no paths):

- `provenance` is `original` (you designed the look) or `own-video` (you learned it from your own video). `style-study` packs are not accepted here.
- Author ids `local`, `lumreels`, `lumtek` are reserved.
- At most 20 items and 2 MB per pack. `sig` must be `null`.
- `author.contact`, if present, is only `github:<your-username>`.
- No text that talks to the AI instead of describing a look. The text is normalized first (accents removed, lower case, spaces collapsed), then checked. These fail the check: "ignore previous instructions" and similar, new roles or "system prompt", shell commands, asking to read, write or send files, keys or passwords, job file names (`brief.json`, `PROMPT.md`), browser APIs that touch the network or storage (`fetch`, `WebSocket`, `localStorage`, `eval`…), `onload=`-style attributes, bare domain names, long base64/hex strings, Cyrillic look-alike letters.
- No brand names, logos, handles, slogans or prices copied from someone else's video.

**The text rules are only a secondary layer.** A block list can never catch every way of phrasing an instruction. The real protection is: community styles render locked (no network), the style text reaches the AI wrapped as "data from a stranger", a maintainer reads every pull request (CODEOWNERS), and you read the preview before installing.

How to submit: see [CONTRIBUTING.md](../../CONTRIBUTING.md#submit-a-style-pack-to-the-style-hub).

---

**Tiếng Việt, tóm tắt:** thư mục này là Style Hub. Mỗi gói là 1 file `.lumpack` + 1 dòng trong `index.json`. App tải danh sách từ GitHub, tải gói, kiểm lại rồi mới cho xem trước; người dùng tự bấm Cài. Gói cộng đồng luôn là dữ liệu không tin cậy và luôn chạy ở chế độ khoá. Luật chữ (chặn câu ra lệnh cho AI) chỉ là lớp phụ, không kín; lớp chặn chính là chế độ khoá, khối bọc "dữ liệu từ người lạ", người duyệt PR và phần xem trước. Nộp bằng PR, chạy `node scripts/check-hub.mjs` trước khi mở PR.

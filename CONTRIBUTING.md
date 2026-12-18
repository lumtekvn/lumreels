# Contributing to LumReels

Thanks for helping. Bug reports and ideas go to [Issues](https://github.com/lumtekvn/lumreels/issues). This file covers sharing styles.

## Submit a style pack to the Style Hub

The Style Hub is the folder [`packs/community/`](packs/community/). Anyone using LumReels can browse it from **Import pack → Style Hub** and install a pack after reading its preview.

### 1. Make the style on your machine

1. In the app, use **Template from a video** with a video you made yourself, or write a style by hand (see `templates/GUIDANCE-SPEC.md`).
2. Test-render it with neutral content and check the 4×4 preview grid. Fix the style text until the result matches what you meant.
3. Open **My packs → Export**, pick your items, and export a `.lumpack`. Use your own author id (for example `your-name.pack-name`), a license (`CC-BY-4.0` is a good default), and provenance `original` or `own-video`.

### 2. Check it

```bash
node scripts/check-hub.mjs --entry path/to/your-name.pack-name-1.0.0.lumpack
```

It prints `FAIL` lines if something must change, and the line to add to `index.json` when the pack passes.

### 3. Open the pull request

1. Fork the repo and add **only** two changes inside `packs/community/`:
   - your file, named exactly `<id>-<version>.lumpack`
   - your entry in `packs/community/index.json` (from step 2)
2. Run `node scripts/check-hub.mjs` (checks the whole folder). It must end with `tất cả PASS`.
3. In the PR description, attach the `preview.jpg` of one test render per item, and say which engine wrote the test scene (Claude Code, API, local model, or by hand).

One pack per PR. To update a pack, raise its `version`, replace the file, and update the entry. A PR that touches files outside `packs/community/` fails CI. CI checks your files with the checker from `main`, not from your PR.

### What gets rejected

- Text that gives the AI instructions instead of describing a look (see the list in [`packs/community/README.md`](packs/community/README.md)).
- Brand names, logos, handles, slogans or prices taken from someone else's video. `style-study` packs.
- Styles that copy a specific creator's channel identity.

Maintainers may decline a pack without giving a detailed reason. Every merged pack is labelled `community`.

---

## Nộp style lên Style Hub (tiếng Việt)

1. Làm style trên máy (Tạo mẫu từ video bằng video của chính mày, hoặc tự viết), dựng thử, rồi **Gói của tôi → Xuất gói**. Chọn id tác giả của mày, giấy phép, nguồn gốc `original` hoặc `own-video`.
2. Chạy `node scripts/check-hub.mjs --entry <file.lumpack>`: hết dòng FAIL thì nó in dòng cần thêm vào `index.json`.
3. Fork repo, chỉ thêm file `.lumpack` và dòng index vào `packs/community/`, chạy `node scripts/check-hub.mjs`, mở PR kèm ảnh `preview.jpg` của bản dựng thử.

Gói bị từ chối nếu có câu ra lệnh cho AI, tên thương hiệu/kênh/giá chép từ video người khác, hoặc là `style-study`.

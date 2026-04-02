# -*- coding: utf-8 -*-
"""颯馬ストーリー投稿画像を PaddleOCR (lang=japan) で読み取り、Markdown に出力する。"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

# Paddle 2.6 + Windows: ログ抑制
os.environ.setdefault("GLOG_minloglevel", "2")

import cv2
from paddleocr import PaddleOCR

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "颯馬ストーリー投稿画像"
OUT_MD = ROOT / "颯馬ストーリー台本抽出.md"
TMP_FRAME_GLOB = ".ocr-frame-paddle-"


def parse_name(filename: str) -> tuple[str, int, str] | None:
    m = re.match(r"^(\d{8})-(\d+)\.(jpe?g|mp4)$", filename, re.I)
    if not m:
        return None
    return m.group(1), int(m.group(2), 10), m.group(3).lower()


def format_date(ymd: str) -> str:
    return f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:8]}"


def extract_video_frame(video_path: Path) -> Path | None:
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    frame_no = max(0, int(0.8 * fps))
    cap.set(cv2.CAP_PROP_POS_FRAMES, frame_no)
    ret, frame = cap.read()
    if not ret:
        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
        ret, frame = cap.read()
    cap.release()
    if not ret or frame is None:
        return None
    tmp = ROOT / f"{TMP_FRAME_GLOB}{video_path.stem}.jpg"
    ok = cv2.imwrite(str(tmp), frame)
    if not ok:
        return None
    return tmp


def ocr_image(ocr: PaddleOCR, path: Path) -> str:
    result = ocr.ocr(str(path), cls=True)
    if not result or not result[0]:
        return "（テキスト検出なし）"
    lines: list[str] = []
    for item in result[0]:
        if item and len(item) >= 2 and item[1]:
            lines.append(item[1][0])
    text = "\n".join(lines).strip()
    return text if text else "（テキスト検出なし）"


def main() -> None:
    if not IMG_DIR.is_dir():
        print(f"フォルダが見つかりません: {IMG_DIR}", file=sys.stderr)
        sys.exit(1)

    parsed: list[tuple[str, int, str, str]] = []
    for name in sorted(os.listdir(IMG_DIR)):
        p = parse_name(name)
        if p:
            date, ord_, ext = p
            parsed.append((date, ord_, ext, name))

    parsed.sort(key=lambda x: (x[0], x[1]))

    print(f"対象: {len(parsed)} ファイル", file=sys.stderr)
    ocr = PaddleOCR(use_angle_cls=True, lang="japan", show_log=False)

    results: list[tuple[str, int, str, str]] = []
    for i, (date, ord_, ext, filename) in enumerate(parsed, 1):
        full = IMG_DIR / filename
        print(f"[{i}/{len(parsed)}] {filename}", file=sys.stderr)
        try:
            if ext == "mp4":
                frame_path = extract_video_frame(full)
                if frame_path is None:
                    text = "（動画フレーム取得失敗）"
                else:
                    text = ocr_image(ocr, frame_path)
            else:
                text = ocr_image(ocr, full)
        except Exception as e:
            text = f"（OCR エラー: {e}）"
        results.append((date, ord_, filename, text))

    for p in ROOT.glob(f"{TMP_FRAME_GLOB}*.jpg"):
        try:
            p.unlink()
        except OSError:
            pass

    by_date: dict[str, list[tuple[int, str, str]]] = {}
    for date, ord_, filename, text in results:
        by_date.setdefault(date, []).append((ord_, filename, text))
    for items in by_date.values():
        items.sort(key=lambda x: x[0])

    lines_out = [
        "# 颯馬ストーリー テロップ・文字起こし",
        "",
        "出典: `颯馬ストーリー投稿画像/`（`YYYYMMDD-N` は日付とその日の投稿順）。",
        "抽出: **PaddleOCR 2.7**（`lang=japan`、PP-OCRv4 日本語 recognition / multilingual detection）。",
        "誤認識がある場合は元画像で確認してください。",
        "",
    ]

    for date in sorted(by_date.keys()):
        lines_out.append(f"## {format_date(date)}")
        lines_out.append("")
        for ord_, filename, text in by_date[date]:
            lines_out.append(f"### 投稿 {ord_}（`{filename}`）")
            lines_out.append("")
            lines_out.append(text)
            lines_out.append("")

    OUT_MD.write_text("\n".join(lines_out), encoding="utf-8")
    print(f"出力: {OUT_MD}", file=sys.stderr)


if __name__ == "__main__":
    main()

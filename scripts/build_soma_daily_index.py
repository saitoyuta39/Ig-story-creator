# -*- coding: utf-8 -*-
"""颯馬ストーリー台本抽出.md から 日次×投稿番号 の一覧 MD を生成する。"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "颯馬ストーリー台本抽出.md"
OUT = ROOT / "颯馬ストーリー投稿一覧_日次.md"

DATE_H = re.compile(r"^## (\d{4}-\d{2}-\d{2})\s*$")
POST_H = re.compile(r"^### 投稿 (\d+)（`([^`]+)`）\s*$")


# 語句はそのまま、間に改行だけ入れる（OCRでくっつきやすい境界）
_CLAUSE_BREAKS: list[tuple[str, str]] = [
    ("移せていません", "まさに"),
    ("言っていました", "でも"),
    ("やろう", "この"),
    ("している限り", "あなた"),
    ("勇気を持つ", "お金で"),
    ("タクシー)", "朝の1時間"),
    ("人間の自己規律です", "早朝から"),
    ("本質的なルーティン", "早寝早起き"),
    ("です!!", "楽して稼げる"),
    ("幻想です", "もし、"),
]


def reflow_japanese(body: str) -> str:
    """内容（文字の並び）は保ち、読みやすい改行に整える。"""
    raw_lines = body.splitlines()
    nonempty = [ln.rstrip() for ln in raw_lines if ln.strip()]
    if not nonempty:
        return ""
    text = "".join(ln.strip() for ln in nonempty)
    for a, b in _CLAUSE_BREAKS:
        if a + b in text:
            text = text.replace(a + b, a + "\n\n" + b)
    # 句点・感嘆・疑問の直後で段落を分ける（語句は増やさない）
    if re.search(r"[。！？]", text):
        text = re.sub(r"([。！？]+)", r"\1\n\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()
    # 句読点がほぼないスライドは、元の行区切りを活かす
    return "\n".join(nonempty).strip()


def main() -> None:
    raw = SRC.read_text(encoding="utf-8")
    lines = raw.splitlines()

    days: list[tuple[str, list[tuple[int, str, str]]]] = []
    cur_date: str | None = None
    cur_posts: list[tuple[int, str, str]] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        dm = DATE_H.match(line)
        if dm:
            if cur_date is not None:
                days.append((cur_date, cur_posts))
            cur_date = dm.group(1)
            cur_posts = []
            i += 1
            continue
        pm = POST_H.match(line)
        if pm and cur_date is not None:
            ord_ = int(pm.group(1))
            fname = pm.group(2)
            i += 1
            body_lines: list[str] = []
            while i < len(lines):
                if DATE_H.match(lines[i]) or POST_H.match(lines[i]):
                    break
                if lines[i].startswith("#"):
                    break
                body_lines.append(lines[i])
                i += 1
            body = "\n".join(body_lines).strip()
            cur_posts.append((ord_, fname, reflow_japanese(body)))
            continue
        i += 1
    if cur_date is not None:
        days.append((cur_date, cur_posts))

    out: list[str] = [
        "# 颯馬ストーリー 日次・投稿番号 一覧",
        "",
        "元データ: [`颯馬ストーリー台本抽出.md`](颯馬ストーリー台本抽出.md)。",
        "各日を「第1日」「第2日」…と通し、**その日の何投稿目**にどのファイルのテキストが対応するかを示します。",
        "本文の語句は元ファイルと同一で、**読みやすいよう改行位置のみ**調整しています。",
        "",
        "---",
        "",
    ]

    for idx, (ymd, posts) in enumerate(days, start=1):
        out.append(f"## 第{idx}日（{ymd}）")
        out.append("")
        for ord_, fname, text in posts:
            out.append(f"### その日の投稿{ord_}番目（`{fname}`）")
            out.append("")
            out.append(text if text else "（テキストなし）")
            out.append("")

    OUT.write_text("\n".join(out).rstrip() + "\n", encoding="utf-8")
    print("wrote", OUT, "days=", len(days))


if __name__ == "__main__":
    main()

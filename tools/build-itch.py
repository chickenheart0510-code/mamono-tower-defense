#!/usr/bin/env python3
"""itch.io 用の zip を作る。使い方: python3 tools/build-itch.py
release/mamono-itch.zip を作り直す（zip の一番上に index.html）。
入れるもの: index.html / style.css / js/*.js（courses.js 以外） / images の軽い絵（*-s.png と stageN-bg.png）
入れないもの: 元の大きい絵、stageN-layout.png、test/、tools/、courses.html、CLAUDE.md など
"""
import os, re, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'release', 'mamono-itch.zip')
JS_SKIP = {'courses.js'}  # 作る人用のコース一覧ページ専用


def collect():
    files = ['index.html', 'style.css']
    files += sorted('js/' + f for f in os.listdir(os.path.join(ROOT, 'js')) if f.endswith('.js') and f not in JS_SKIP)
    imgs = sorted(os.listdir(os.path.join(ROOT, 'images')))
    files += ['images/' + f for f in imgs if f.endswith('-s.png') or re.fullmatch(r'stage\d+-bg\.png', f)]
    return files


def check(files):
    """コードが読む images/... が全部入っているか確かめる（足りなければ止める）"""
    have = set(files)
    missing = set()
    for f in files:
        if f.endswith('.js') or f.endswith('.html') or f.endswith('.css'):
            text = open(os.path.join(ROOT, f), encoding='utf-8').read()
            for m in re.findall(r"images/[A-Za-z0-9_\-]+\.(?:png|webp|jpg)", text):
                if m not in have:
                    missing.add(m)
    # bgOf(n) で作るステージ背景
    cfg = open(os.path.join(ROOT, 'js/config.js'), encoding='utf-8').read()
    if 'images/stage${n}-bg.png' in cfg:
        for n in range(1, 11):
            p = f'images/stage{n}-bg.png'
            if p not in have:
                missing.add(p)
    if missing:
        sys.exit('足りない絵: ' + ', '.join(sorted(missing)))


def main():
    files = collect()
    check(files)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    if os.path.exists(OUT):
        os.remove(OUT)
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in files:
            info = zipfile.ZipInfo(f, date_time=(2026, 1, 1, 0, 0, 0))  # 毎回同じ中身になるよう日時を固定
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(os.path.join(ROOT, f), 'rb') as fh:
                z.writestr(info, fh.read())
    size = os.path.getsize(OUT)
    print(f'{len(files)} ファイル -> {os.path.relpath(OUT, ROOT)} ({size / 1024 / 1024:.2f} MB)')


main()

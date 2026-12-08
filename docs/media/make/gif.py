"""record.mjs 가 찍은 프레임을 GIF 로 묶고, 정지 그림을 docs/media 로 옮긴다.

쓰는 법: python docs/media/make/gif.py <작업 폴더> <나갈 폴더> [장면 ...]
- 프레임 길이는 찍은 시각 차이다. 같은 프레임이 이어지면 하나로 합친다.
- 파일 하나가 5MB 를 넘으면 폭을 줄여 다시 만든다.
"""
import json
import pathlib
import shutil
import sys

from PIL import Image, ImageChops

LIMIT = 5 * 1024 * 1024
SCENES = ["hero", "flow", "list", "follow"]


def frames(src):
    meta = json.loads((src / "frames.json").read_text(encoding="utf-8"))
    out = []
    for i, m in enumerate(meta):
        end = meta[i + 1]["t"] if i + 1 < len(meta) else m["t"] + 1500  # 끝 프레임은 1.5초 머문다
        im = Image.open(src / m["f"]).convert("RGB")
        ms = max(20, end - m["t"])
        if out and ImageChops.difference(out[-1][0], im).getbbox() is None:
            out[-1][1] += ms
        else:
            out.append([im, ms])
    return out


def save(fs, dst, width):
    w, h = fs[0][0].size
    size = (width, round(h * width / w)) if width < w else (w, h)
    ims = [im.resize(size, Image.LANCZOS).quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for im, _ in fs]
    ims[0].save(dst, save_all=True, append_images=ims[1:], duration=[ms for _, ms in fs], loop=0, optimize=True, disposal=1)
    return dst.stat().st_size


def main(argv):
    work, out = pathlib.Path(argv[1]), pathlib.Path(argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for name in argv[3:] or SCENES:
        src = work / name
        if not (src / "frames.json").exists():
            continue
        fs = frames(src)
        width = fs[0][0].size[0]
        while True:
            n = save(fs, out / f"{name}.gif", width)
            if n <= LIMIT or width < 600:
                break
            width = int(width * 0.85)
        print(f"{name}.gif {len(fs)}프레임 {width}px {n / 1024 / 1024:.2f}MB")
    for t in ("light", "dark"):
        parts = [work / f"style-{s}-{t}.png" for s in ("clean", "sketch", "chalk")]
        if all(p.exists() for p in parts):
            styles(parts, out / f"styles-{t}.png", (255, 255, 255) if t == "light" else (13, 17, 23))
            print(f"styles-{t}.png")
    for p in sorted(work.glob("*.png")):
        if p.name.startswith("style-"):
            continue
        shutil.copy(p, out / p.name)
        print(p.name)


def styles(parts, dst, bg, gap=16, width=1500):
    """깔끔 · 손그림 · 칠판 세 장을 나란히 붙인다. 바탕은 GitHub 테마 색."""
    ims = [Image.open(p).convert("RGB") for p in parts]
    w = sum(im.width for im in ims) + gap * (len(ims) - 1)
    h = max(im.height for im in ims)
    sheet = Image.new("RGB", (w, h), bg)
    x = 0
    for im in ims:
        sheet.paste(im, (x, 0))
        x += im.width + gap
    sheet.resize((width, round(h * width / w)), Image.LANCZOS).save(dst, optimize=True)


if __name__ == "__main__":
    main(sys.argv)

"""Gaegu-Bold.ttf 를 개념 보드가 쓰는 글자만 남겨 woff2 로 줄인다.

사용: python subset-gaegu.py <입력.ttf> <출력.woff2>
"""
import sys

from fontTools import subset


def kept_chars() -> str:
    ascii_ = "".join(chr(c) for c in range(0x20, 0x7F))
    # KS X 1001 한글 2,350자: EUC-KR 0xB0A1-0xC8FE 를 디코드한다 (행 0xB0-0xC8, 열 0xA1-0xFE)
    hangul = "".join(
        bytes([hi, lo]).decode("euc-kr")
        for hi in range(0xB0, 0xC9)
        for lo in range(0xA1, 0xFF)
    )
    symbols = "·→←↑↓…«»「」『』“”‘’?!~"
    jamo = "".join(chr(c) for c in range(0x3131, 0x3164))
    return ascii_ + hangul + symbols + jamo


def main(src: str, dst: str) -> None:
    chars = kept_chars()
    assert len([c for c in chars if 0xAC00 <= ord(c) <= 0xD7A3]) == 2350
    opts = subset.Options()
    opts.flavor = "woff2"
    font = subset.load_font(src, opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=chars)
    sub.subset(font)
    subset.save_font(font, dst, opts)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

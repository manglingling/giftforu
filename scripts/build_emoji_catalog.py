"""Build the local prize emoji catalog from Unicode Emoji and CLDR annotations."""

import argparse
import json
import re
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent.parent
EMOJI = "https://www.unicode.org/Public/18.0.0/emoji/emoji-test.txt"
CLDR = "https://raw.githubusercontent.com/unicode-org/cldr-json/49.0.0"
GROUPS = {
    "Smileys & Emotion": "表情与情绪",
    "People & Body": "人物与手势",
    "Component": "肤色与部件",
    "Animals & Nature": "动物与自然",
    "Food & Drink": "食物与饮料",
    "Travel & Places": "旅行与地点",
    "Activities": "运动与活动",
    "Objects": "物品与礼物",
    "Symbols": "符号",
    "Flags": "旗帜",
    "Icons": "备用图标",
}
COMMON = "🎁 🍬 🍭 🍡 🍪 🍫 🍩 🧸 ⭐ 🌟 ✨ 💎 🎀 💝 🧁 🍿 🧋 🍰 🍓 🐻 🌸 🌿 🔥".split()
ALIASES = {
    "🍬": "糖果 糖果糖 夹心糖 奶糖 水果糖 太妃糖 零食 小吃 甜食 棉花糖",
    "🍭": "棒棒糖 波板糖 旋纹糖 零食 甜食",
    "🍡": "棉花糖 彩虹棉花糖 串串 甜品 零食",
    "🍪": "曲奇 巧克力曲奇 饼干 小饼干 零食",
    "🍫": "巧克力 朱古力 巧克力威化 威化 零食",
    "🍩": "甜甜圈 多拿滋 甜品 零食",
    "🎁": "礼盒 礼物 奖品 礼品 礼包 送礼 赠品",
    "🧸": "玩具熊 泰迪熊 娃娃 毛绒公仔 玩偶",
    "🧋": "奶茶 珍珠奶茶 波霸奶茶",
    "💎": "水晶 宝石 钻石 晶体",
    "🌟": "发光 星星 星砂 星轨 星辉",
}
ICONS = [
    ("✦", "四角星", "闪光 星星 星砂"),
    ("✧", "空心四角星", "星辉 星砂 碎片"),
    ("★", "实心五角星", "星星 奖品"),
    ("☆", "空心五角星", "星星"),
    ("✵", "八芒星", "星星 星盘"),
    ("✶", "六芒星", "星星 光芒"),
    ("✷", "八角星花", "光芒 徽章"),
    ("❋", "花形星", "花朵 植物"),
    ("❀", "花朵符号", "花朵 装饰"),
    ("◈", "双层菱形", "宝石 水晶"),
    ("◆", "实心菱形", "晶体 钻石"),
    ("◇", "空心菱形", "通行证 晶体"),
    ("⬢", "实心六边形", "宝匣 箱子"),
    ("⬡", "空心六边形", "宝匣 箱子"),
    ("⊙", "圆形中心点", "罗盘 靶心"),
    ("◉", "同心圆", "圆环 标记"),
    ("♥", "实心爱心", "喜欢 心形"),
    ("♡", "空心爱心", "喜欢 心形"),
    ("♫", "双音符", "音乐 音乐盒"),
    ("♪", "单音符", "音乐"),
    ("☀", "太阳符号", "阳光 星轮"),
    ("☽", "月牙符号", "月亮 弯月"),
    ("✓", "勾号", "完成 记号"),
    ("◌", "点线圆", "圆环"),
    ("☘", "三叶草符号", "草 木 植物 叶子"),
    ("❖", "菱形花纹", "晶簇 宝石"),
]
PRESENTATION = re.compile("[\ufe0e\ufe0f]")
ENTRY = re.compile(r"^([\dA-F ]+);\s+(fully-qualified|component)\s+#\s+\S+\s+E[\d.]+\s+(.+)$")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Use pre-downloaded Unicode and CLDR data files.")
    options = parser.parse_args()

    def read(name, url):
        if options.source_dir:
            return (options.source_dir / name).read_bytes()
        with urlopen(url, timeout=30) as result:
            return result.read()

    def annotations(locale):
        result = {}
        for key, package in (("annotations", "cldr-annotations-full"),
                             ("annotationsDerived", "cldr-annotations-derived-full")):
            url = f"{CLDR}/cldr-json/{package}/{key}/{locale}/annotations.json"
            entries = json.loads(read(f"{locale}-{key}.json", url))[key]["annotations"]
            result.update((PRESENTATION.sub("", emoji), item) for emoji, item in entries.items())
        return result

    simplified, traditional, english = (annotations(locale) for locale in ("zh", "zh-Hant", "en"))
    source = read("emoji-test.txt", EMOJI).decode("utf-8")
    group_ids = {group: i for i, group in enumerate(GROUPS)}
    records = []
    for line in source.splitlines():
        if line.startswith("# group: "):
            group = group_ids[line.removeprefix("# group: ")]
            continue
        match = ENTRY.match(line)
        if not match:
            continue
        code, _, english_name = match.groups()
        glyph = "".join(chr(int(value, 16)) for value in code.split())
        if len(glyph.encode("utf-16-le")) // 2 > 24:
            continue
        key = PRESENTATION.sub("", glyph)
        locales = [items.get(key, {}) for items in (simplified, traditional, english)]
        name = next(iter(locales[0].get("tts", [])), english_name)
        terms = dict.fromkeys([name, english_name, *ALIASES.get(glyph, "").split()])
        for item in locales:
            for term in (*item.get("tts", []), *item.get("default", [])):
                terms[term] = None
        terms.pop(name, None)
        records.append([group, glyph, name, " ".join(terms)])

    records.extend([group_ids["Icons"], glyph, name, terms] for glyph, name, terms in ICONS)
    priority = {glyph: i for i, glyph in enumerate(COMMON)}
    records.sort(key=lambda entry: priority.get(entry[1], len(COMMON)))
    catalog = {"emojiVersion": "18.0", "cldrVersion": "49.0.0",
               "groups": list(GROUPS.values()), "entries": records}
    (ROOT / "dist/emoji-catalog.json").write_text(
        json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    (ROOT / "dist/emoji-catalog-LICENSE.txt").write_bytes(read("LICENSE", f"{CLDR}/LICENSE"))
    print(f"{len(records)} entries")


if __name__ == "__main__":
    main()


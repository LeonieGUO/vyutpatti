#!/usr/bin/env python3
"""
Build the curated 《西夏語佛教詞彙庫》 (Tangut Buddhist Lexicon) dataset.
"""

from __future__ import annotations

import collections
import json
import os
import re
import sqlite3
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TANGUT_CHAR_RE = re.compile(r"[\U00017000-\U000187FF\U00018D00-\U00018D7F]")
TANGUT_SPAN_RE = re.compile(r"[\U00017000-\U000187FF\U00018D00-\U00018D7F]+")
PAIR_RE = re.compile(
    r"([\U00017000-\U000187FF\U00018D00-\U00018D7F]{2,10})\s*[（(]([^（）()\n]{1,65})[）)]"
)
# Reverse academic citation pattern: 「無念」（𗆫𗤋，*yid la mi byed pa） / 境識俱有（𘃺𗹬𗍱𘟣） / 《大印究竟要集》（𘜶𘟩𗫡𘃪𘄴𗰖）
REV_PAIR_RE = re.compile(
    r"([「“《]?[\u4e00-\u9fff]{2,12}[」”》]?)\s*[（(]\s*([\U00017000-\U000187FF\U00018D00-\U00018D7F]{2,10})(?:[，,;；\s]+([^（）()\n]{0,55}))?[）)]"
)
# Arrow / equals correspondence pattern in KB & scholarly tables: 定／觀行 ↔ 𗅆𘝦（sgom spyod） or 𗹙𘎳𗎭 = chos 'byung（生法宮）
ARROW_ZH_TXG_RE = re.compile(
    r"([\u4e00-\u9fff／/]{2,14})\s*[↔=＝]\s*([\U00017000-\U000187FF\U00018D00-\U00018D7F]{2,10})(?:\s*[（(]([^（）()\n]{1,50})[）)])?"
)
ARROW_TXG_ZH_RE = re.compile(
    r"([\U00017000-\U000187FF\U00018D00-\U00018D7F]{2,10})\s*[↔=＝]\s*([^。\n;；｜|]{2,60})"
)

# ---------------------------------------------------------------------------
# Privacy-safe source citation sanitizer (neutral historical text titles only)
# ---------------------------------------------------------------------------
SOURCE_SANITIZE_MAP: list[tuple[str, str]] = [
    ("五部法界之都序", "《五部法界之都序下卷》"),
    ("docx-wulei-fajie", "《五部法界之都序下卷》"),
    ("令照體性", "俄藏 Tang. 2892 / 2546 / 5116《令照體性》"),
    ("lingzhao_tixing", "俄藏 Tang. 2892 / 2546 / 5116《令照體性》"),
    ("Инв.No.2821", "俄藏 Инв. No. 2821《吉祥普賢金剛勇識解惑下卷》"),
    ("Инв.No.6776", "俄藏 Инв. No. 6776《準提天母修習次第》"),
    ("真實名經", "《文殊真實名經》"),
    ("pdf-phd-zhang-2022-namasamgiti", "《文殊真實名經》"),
    ("zhang_2022_namasamgiti", "《文殊真實名經》"),
    ("namasamgiti", "《文殊真實名經》"),
    ("八千頌", "《八千頌般若經》"),
    ("pdf-ma-jiyue-2023-astasahasrika", "《八千頌般若經》"),
    ("捺囉六法", "《捺囉六法・六法自體要門》"),
    ("pdf-phd-cihang-2023-naro-six-yogas", "《捺囉六法・六法自體要門》"),
    ("naro_six_yogas", "《捺囉六法・六法自體要門》"),
    ("大印究竟", "《大印究竟要集》"),
    ("pdf-dayin-jiujing-yaojijie", "《大印究竟要集》"),
    ("大乘要道", "《大乘要道密集》西夏譯語"),
    ("pdf-zhao-2025-dacheng-yaodao", "《大乘要道密集》西夏譯語"),
    ("德慧", "西夏宗義學與德慧文獻"),
    ("pdf-zhao-2025-dehui-zongyixue", "西夏宗義學與德慧文獻"),
    ("xiazang_buddhist_glossary", "夏藏佛典對譯詞彙表"),
    ("夏藏佛典對譯詞彙表", "夏藏佛典對譯詞彙表"),
    ("《五部法界之都序下卷》", "《五部法界之都序下卷》"),
    ("《文殊真實名經》", "《文殊真實名經》"),
    ("《捺囉六法・六法自體要門》", "《捺囉六法・六法自體要門》"),
    ("《大印究竟要集》", "《大印究竟要集》"),
    ("《大乘要道密集》西夏譯語", "《大乘要道密集》西夏譯語"),
    ("西夏宗義學與德慧文獻", "西夏宗義學與德慧文獻"),
    ("《聖勝慧到彼岸功德寶集偈》", "《聖勝慧到彼岸功德寶集偈》"),
    ("《佛說守護大千國土經・護國三寶偈》", "《佛說守護大千國土經・護國三寶偈》"),
    ("《華嚴經》西夏譯本", "《華嚴經》西夏譯本"),
    ("《妙法蓮華經》西夏譯本", "《妙法蓮華經》西夏譯本"),
    ("《妙法蓮華心經》", "《妙法蓮華心經》"),
    ("《八千頌般若經》", "《八千頌般若經》"),
    ("《藥師七佛經》西夏譯本", "《藥師七佛經》西夏譯本"),
    ("桑普量論與中觀西夏譯本", "桑普量論與中觀西夏譯本"),
    ("桑普中觀西夏譯本", "桑普中觀西夏譯本"),
    ("《二諦論》桑普注疏西夏譯本", "《二諦論》桑普注疏西夏譯本"),
    ("阿底峽西夏文傳記", "阿底峽西夏文傳記"),
    ("西夏藏傳新舊譯密咒文獻", "西夏藏傳新舊譯密咒文獻"),
    ("西夏藏傳佛教文獻", "西夏藏傳佛教文獻"),
    ("俄藏 No. 2876《劫外錄鈔》", "俄藏 No. 2876《劫外錄鈔》"),
    ("《居庸關雲台東壁〈造塔功德記〉》", "《居庸關雲台東壁〈造塔功德記〉》"),
    ("大鵬展翅", "西夏藏傳新舊譯密咒文獻"),
    ("pdf-solonin-dapeng", "西夏藏傳新舊譯密咒文獻"),
    ("華嚴經", "《華嚴經》西夏譯本"),
    ("法華經", "《妙法蓮華經》西夏譯本"),
    ("妙法蓮華心經", "《妙法蓮華心經》"),
    ("海龍王", "《佛為海龍王說法印經》（T599）"),
    ("居庸關", "《居庸關雲台東壁〈造塔功德記〉》"),
    ("juyongguan_zaota_gongdeji", "《居庸關雲台東壁〈造塔功德記〉》"),
    ("守護大千", "《佛說守護大千國土經・護國三寶偈》"),
    ("huguosanbaoji", "《佛說守護大千國土經・護國三寶偈》"),
    ("功德寶集偈", "《聖勝慧到彼岸功德寶集偈》"),
    ("doc-027b57b6-7", "《聖勝慧到彼岸功德寶集偈》"),
    ("俄藏15", "《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》"),
    ("ezang-15-ocr", "《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》"),
    ("大般若", "《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》"),
    ("真歇清了", "俄藏 No. 2876《劫外錄鈔》"),
    ("docx-solonin-wang-2025-zhenxie-qingliao", "俄藏 No. 2876《劫外錄鈔》"),
    ("From Sūtra to Practice", "《藥師七佛經》西夏譯本"),
    ("pdf-phd-hu-2025-seven-tathagatas", "《藥師七佛經》西夏譯本"),
    ("Satyadvay", "《二諦論》桑普注疏西夏譯本"),
    ("pdf-ma-2024-gsang-phu-satyadvayavatara", "《二諦論》桑普注疏西夏譯本"),
    ("Speculative Thinking", "桑普量論與中觀西夏譯本"),
    ("pdf-ma-2025-brp15-speculative-thinking", "桑普量論與中觀西夏譯本"),
    ("Madhyamaka", "桑普中觀西夏譯本"),
    ("pdf-ma-2023-gsang-phu-madhyamaka", "桑普中觀西夏譯本"),
    ("pdf-ma-2021-nyayabindu", "《正理一滴論》西夏譯本"),
    ("pdf-ma-2023-buddhist-revolution", "西夏藏傳佛教文獻"),
    ("pdf-ma-2023-seven-treatises-dharmakirti", "法稱《七部量論》西夏譯本"),
    ("pdf-ma-2025-1502-pillars", "1502年西夏文陀羅尼經幢"),
    ("pdf-ma-2025-iabs-scholasticism", "西夏桑普經院哲學文獻"),
    ("pdf-ma-chutan-zhengli-chuyi-zhian", "《正理除意之暗》西夏譯本"),
    ("pdf-968d0cc5-f", "阿底峽西夏文傳記"),
    ("Atis", "阿底峽西夏文傳記"),
    ("Zhouyang Ma", "西夏量論與藏傳佛典"),
    ("馬洲洋", "西夏量論與藏傳佛典"),
    ("西夏佛典對勘語料", "西夏佛典對勘語料"),
    ("吉祥遍至", "《吉祥遍至口合本續》"),
    ("大寶積經", "《大寶積經》西夏譯本"),
]


def sanitize_source(src: str) -> str:
    s = (src or "").strip()
    if not s:
        return "西夏佛教文獻語料庫"
    for needle, clean in SOURCE_SANITIZE_MAP:
        if needle in s:
            return clean
    return "西夏佛教文獻語料庫"


# ---------------------------------------------------------------------------
# Curated Gold Core — Sino-Tibetan Buddhist collation + Flagship Buddhist Compound Entries
# ---------------------------------------------------------------------------
CURATED_ENTRIES: list[dict[str, Any]] = [
    # === Sino-Tibetan Buddhist collation p.5 & p.6 Sino-Tibetan Pairs ===
    {
        "tangut": "𗍥𘟙",
        "chinese": "金剛（藏式意譯「石王」）",
        "literal": "石王",
        "tibetan": "rdo rje",
        "sanskrit": "Vajra",
        "english": "vajra; diamond-thunderbolt (Tibetan-style calque: stone-king)",
        "style": "bilingual-pair",
        "pairedWith": ["𗷭𗑌"],
        "category": "tantra",
        "sources": ["西夏佛典對勘語料", "《文殊真實名經》", "西夏藏傳新舊譯密咒文獻"],
        "note": "意譯藏語 rdo rje（石之王），為判定藏傳底本西夏佛經的典型「藏式詞」；對照漢式音譯 𗷭𗑌（kjĩ¹-kiej¹）。",
        "ma2022": True,
    },
    # === Mahāmudrā, Doxography (宗義學) & Dacheng Yaodao Miji Sino-Tangut-Tibetan Calques ===
    {
        "tangut": "𗆫𗤋",
        "chinese": "無念；不作意",
        "literal": "念無",
        "tibetan": "yid la mi byed pa",
        "sanskrit": "amanasikāra",
        "english": "non-mentation; non-conceptualization (Mahāmudrā core practice)",
        "style": "tibetan-calque",
        "category": "meditation",
        "sources": ["《大印究竟要集》", "西夏宗義學與德慧文獻"],
        "note": "西夏大手印與宗義學體系最高階位核心術語，直譯藏語 yid la mi byed pa（梵 amanasikāra）。",
    },
    {
        "tangut": "𗅆𘝦",
        "chinese": "觀行；定行",
        "literal": "觀＋行",
        "tibetan": "sgom spyod",
        "sanskrit": "bhāvanā-caryā",
        "english": "meditative cultivation and conduct",
        "style": "tibetan-calque",
        "category": "meditation",
        "sources": ["《大乘要道密集》西夏譯語", "《大印究竟要集》"],
        "note": "《大乘要道密集》與西夏文密典共享譯語，對譯藏語 sgom spyod；與「見、行、定三法平等」並用。",
    },
    {
        "tangut": "𘟀𗰜",
        "chinese": "見宗；宗義",
        "literal": "見＋宗",
        "tibetan": "grub mtha'",
        "sanskrit": "siddhānta",
        "english": "philosophical tenet; doxography",
        "style": "tibetan-calque",
        "category": "texts",
        "sources": ["《大乘要道密集》西夏譯語", "西夏宗義學與德慧文獻"],
        "note": "對譯藏語 grub mtha'（宗義），另見藏式直譯 𗵆𗎘（成邊）與漢式譯語 𗱕𗰜（諸宗）。",
    },
    {
        "tangut": "𗵆𗎘",
        "chinese": "成邊；宗義（藏式直譯）",
        "literal": "成＋邊",
        "tibetan": "grub mtha'",
        "sanskrit": "siddhānta",
        "english": "established tenet; doxography (calque of grub mtha')",
        "style": "bilingual-pair",
        "pairedWith": ["𘟀𗰜", "𗱕𗰜"],
        "category": "texts",
        "sources": ["西夏宗義學與德慧文獻"],
        "note": "逐字直譯藏語 grub（成）＋ mtha'（邊）；對照漢傳風格譯語 𗱕𗰜（諸宗）與 𘟀𗰜（見宗）。",
    },
    {
        "tangut": "𘃺𗹬𗍱𘟣",
        "chinese": "境識俱有（宗義學第一階位）",
        "literal": "境＋識＋俱＋有",
        "tibetan": "yul dang shes pa gnyis ka yod pa",
        "english": "co-existence of object and consciousness (Vaibhāṣika/Sautrāntika tenet)",
        "style": "general",
        "category": "yogacara",
        "sources": ["西夏宗義學與德慧文獻"],
        "note": "西夏德慧宗義學四階判教第一重：境識俱有、境去識存、境識雙空、無念。",
    },
    {
        "tangut": "𘃺𗳭𗹬𘆨",
        "chinese": "境去識存（唯識宗義）",
        "literal": "境＋去＋識＋存",
        "english": "external object negated while consciousness remains (Yogācāra tenet)",
        "style": "general",
        "category": "yogacara",
        "sources": ["西夏宗義學與德慧文獻"],
        "note": "西夏德慧宗義學判教中概括唯識宗「無外境、唯有識」的核心術語。",
    },
    {
        "tangut": "𘃺𗹬𘂚𗲠",
        "chinese": "境識雙空（中觀宗義）",
        "literal": "境＋識＋雙＋空",
        "english": "emptiness of both object and consciousness (Madhyamaka tenet)",
        "style": "general",
        "category": "madhyamaka",
        "sources": ["西夏宗義學與德慧文獻"],
        "note": "西夏德慧宗義學判教中概括中觀宗「能取所取俱空」的核心術語。",
    },
    {
        "tangut": "𗦳𗨙",
        "chinese": "主授；灌頂（藏式意譯）",
        "literal": "主＋授／受",
        "tibetan": "dbang bskur",
        "sanskrit": "abhiṣeka",
        "english": "tantric empowerment; initiation (calque of dbang bskur)",
        "style": "bilingual-pair",
        "pairedWith": ["𗵣𗃊", "𗦳𗬩"],
        "category": "tantra",
        "sources": ["《大乘要道密集》西夏譯語", "《捺囉六法・六法自體要門》"],
        "note": "仿譯藏語 dbang（主／自在）bskur（授），亦作 𗦳𗬩（主戒）；對照漢式意譯 𗵣𗃊（灌頂）。",
    },
    {
        "tangut": "𗣼𘟙",
        "chinese": "德王；至尊（藏式意譯）",
        "literal": "德＋王",
        "tibetan": "rje btsun",
        "sanskrit": "bhaṭṭāraka / bhaṭṭārikā",
        "english": "Venerable Lord / Lady (honorific for tantric deities & masters)",
        "style": "tibetan-calque",
        "category": "tantra",
        "sources": ["《大乘要道密集》西夏譯語"],
        "note": "對譯藏語 rje btsun（至尊），如德王救度天母 𗣼𘟙𗏕𘖗𘓱𗴺（rje btsun sgrol ma lha mo）。",
    },
    {
        "tangut": "𗹙𘎳𗎭",
        "chinese": "生法宮；法源宮",
        "literal": "法＋生＋宮",
        "tibetan": "chos 'byung",
        "sanskrit": "dharmodaya",
        "english": "source of phenomena; inverted triangular tantric mandala matrix",
        "style": "tibetan-calque",
        "category": "tantra",
        "sources": ["《大乘要道密集》西夏譯語", "《捺囉六法・六法自體要門》"],
        "note": "直譯藏語 chos 'byung（法生源），密乘壇城觀修核心象徵「生法宮」。",
    },
    {
        "tangut": "𘄴𗑾",
        "chinese": "要門；劑門；口訣",
        "literal": "要＋門",
        "tibetan": "man ngag / gdams ngag",
        "sanskrit": "upadeśa",
        "english": "pith instruction; esoteric oral instruction",
        "style": "tibetan-calque",
        "category": "tantra",
        "sources": ["《大乘要道密集》西夏譯語", "《捺囉六法・六法自體要門》", "《大印究竟要集》"],
        "note": "對譯藏語 man ngag（口訣／要門），《大乘要道密集》漢譯中常音譯「𘄴 tshji¹」而作「劑門」。",
    },
    {
        "tangut": "𗷭𗑌",
        "chinese": "金剛（漢式音譯）",
        "literal": "音譯漢語「金剛」",
        "tibetan": "rdo rje",
        "sanskrit": "Vajra",
        "english": "vajra (Sinitic-based phonetic transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗍥𘟙"],
        "category": "tantra",
        "sources": ["西夏佛典對勘語料", "聶鴻音（2002/2005）"],
        "note": "譯自漢文底本之音譯「漢式詞」；對照藏式意譯 𗍥𘟙（石王，rdo rje）。",
        "ma2022": True,
    },
    {
        "tangut": "𗭼𘏋",
        "chinese": "佛；佛陀（藏式意譯「明滿」）",
        "literal": "明滿（淨覺圓滿）",
        "tibetan": "sangs rgyas",
        "sanskrit": "Buddha",
        "english": "Buddha (Tibetan-style calque: clear-full / awakened-expanded)",
        "style": "bilingual-pair",
        "pairedWith": ["𗢳"],
        "category": "deity",
        "sources": ["西夏佛典對勘語料", "《聖勝慧到彼岸功德寶集偈》（段玉泉 2014 等）", "《文殊真實名經》（張永富 2022）"],
        "note": "典型藏式佛教術語，直譯藏文 sangs rgyas（淨除障暗＝明、功德開敷＝滿）；對照漢傳常用詞 𗢳（佛）。",
        "ma2022": True,
    },
    {
        "tangut": "𗯵𘟣𗰛",
        "chinese": "世尊；薄伽梵（藏式意譯「出有壞」）",
        "literal": "壞有出（出有壞）",
        "tibetan": "bcom ldan 'das",
        "sanskrit": "Bhagavat",
        "english": "Bhagavat; Blessed One (Tibetan-style calque: destroyed-possessed-transcended)",
        "style": "bilingual-pair",
        "pairedWith": ["𗯨𗖻"],
        "category": "deity",
        "sources": ["西夏佛典對勘語料", "《佛說守護大千國土經・護國三寶偈》", "《八千頌般若經》（姬越 2023）", "《文殊真實名經》（張永富 2022）"],
        "note": "《大千國》《八千頌》《藏傳心經》等藏傳底本佛經核心標誌詞，直譯藏文 bcom ldan 'das；對照漢式意譯 𗯨𗖻（世尊）。",
        "ma2022": True,
    },
    {
        "tangut": "𗯨𗖻",
        "chinese": "世尊（漢式意譯）",
        "literal": "世尊",
        "tibetan": "bcom ldan 'das",
        "sanskrit": "Bhagavat / Lokajyeṣṭha",
        "english": "World-Honored One; Bhagavat (Sinitic-style translation)",
        "style": "bilingual-pair",
        "pairedWith": ["𗯵𘟣𗰛"],
        "category": "deity",
        "sources": ["西夏佛典對勘語料", "《大寶積經・無邊莊嚴會》"],
        "note": "見於《無邊莊嚴》等漢傳底本西夏佛經；對照藏式意譯 𗯵𘟣𗰛（出有壞）。",
        "ma2022": True,
    },
    {
        "tangut": "𗩴𗄈",
        "chinese": "比丘；苾芻（藏式意譯「善起／善乞」）",
        "literal": "善起",
        "tibetan": "dge slong",
        "sanskrit": "Bhikṣu",
        "english": "monk; bhikṣu (Tibetan-style calque of dge slong)",
        "style": "bilingual-pair",
        "pairedWith": ["𘜉𗴼"],
        "category": "sangha",
        "sources": ["西夏佛典對勘語料", "《佛說守護大千國土經・護國三寶偈》", "《文殊真實名經》（張永富 2022）"],
        "note": "意譯藏文 dge slong（善＋乞／起），見於《大千國》等藏傳佛經；對照漢式音譯 𘜉𗴼（phji²-khjiw²）。比丘尼作「善起女」𗩴𗄈𗡸。",
        "ma2022": True,
    },
    {
        "tangut": "𘜉𗴼",
        "chinese": "比丘；苾芻（漢式音譯）",
        "literal": "音譯漢語「比丘」",
        "tibetan": "dge slong",
        "sanskrit": "Bhikṣu",
        "english": "monk; bhikṣu (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗩴𗄈"],
        "category": "sangha",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大寶積經・無邊莊嚴會》"],
        "note": "音譯漢語「比丘」（phji²-khjiw²），見於《無邊莊嚴》《法華經》等漢傳佛經；對照藏式意譯 𗩴𗄈（善起）。",
        "ma2022": True,
    },
    {
        "tangut": "𘜉𗴼𘆵",
        "chinese": "比丘尼；苾芻尼（漢式音譯）",
        "literal": "比丘尼",
        "tibetan": "dge slong ma",
        "sanskrit": "Bhikṣuṇī",
        "english": "nun; bhikṣuṇī",
        "style": "sinitic-loan",
        "pairedWith": ["𗩴𗄈𗡸"],
        "category": "sangha",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
        "ma2022": False,
    },
    {
        "tangut": "𗩴𗄈𗡸",
        "chinese": "比丘尼（藏式意譯「善起女」）",
        "literal": "善起女",
        "tibetan": "dge slong ma",
        "sanskrit": "Bhikṣuṇī",
        "english": "nun; bhikṣuṇī (Tibetan-style calque of dge slong ma)",
        "style": "bilingual-pair",
        "pairedWith": ["𘜉𗴼𘆵"],
        "category": "sangha",
        "sources": ["西夏佛典對勘語料", "段玉泉（2010）"],
        "note": "見於《聖觀自在大悲心總持功能依經錄》等藏傳底本西夏佛經，與「出有壞」「善起」共現。",
        "ma2022": True,
    },
    {
        "tangut": "𘓱𗅔",
        "chinese": "阿修羅（藏式意譯「非天」）",
        "literal": "天非（非天）",
        "tibetan": "lha ma yin",
        "sanskrit": "Asura",
        "english": "asura; demi-god (Tibetan-style calque: non-deva)",
        "style": "bilingual-pair",
        "pairedWith": ["𗠝𘏱𗓽"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《文殊真實名經》（張永富 2022）", "《佛說守護大千國土經・護國三寶偈》"],
        "note": "直譯藏文 lha ma yin（非天），見於《大千國》《真實名經》；對照漢式音譯 𗠝𘏱𗓽（ˑja⁰-sew²-lo¹）。",
        "ma2022": True,
    },
    {
        "tangut": "𗠝𘏱𗓽",
        "chinese": "阿修羅（漢式音譯）",
        "literal": "音譯 Asura",
        "tibetan": "lha ma yin",
        "sanskrit": "Asura",
        "english": "asura (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𘓱𗅔"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大寶積經・無邊莊嚴會》"],
        "note": "漢傳西夏佛經音譯詞（ˑja⁰-sew²-lo¹）；對照藏式意譯 𘓱𗅔（非天）。",
        "ma2022": True,
    },
    {
        "tangut": "𗤓𗴀𘑗",
        "chinese": "須彌山（藏式意譯「妙高山」）",
        "literal": "妙高山",
        "tibetan": "ri rab",
        "sanskrit": "Sumeru",
        "english": "Mount Sumeru (Tibetan-style calque: wondrous high mountain)",
        "style": "bilingual-pair",
        "pairedWith": ["𗍏𗓁", "𗍏𗓁𘑗"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《佛說守護大千國土經・護國三寶偈》"],
        "note": "意譯藏文 ri rab（山之最勝＝妙高山），見於《大千國》；對照漢式音譯 𗍏𗓁（sju²-mji¹）。",
        "ma2022": True,
    },
    {
        "tangut": "𗍏𗓁",
        "chinese": "須彌（漢式音譯）",
        "literal": "音譯 Sumeru",
        "tibetan": "ri rab",
        "sanskrit": "Sumeru",
        "english": "Sumeru (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗤓𗴀𘑗"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
        "note": "音譯漢語「須彌」（sju²-mji¹），亦作 𗍏𗓁𘑗（須彌山）；對照藏式意譯 𗤓𗴀𘑗（妙高山）。",
        "ma2022": True,
    },
    {
        "tangut": "𗡎𗡅",
        "chinese": "乾闥婆；尋香（藏式意譯「食香」）",
        "literal": "香食（食香）",
        "tibetan": "dri za",
        "sanskrit": "Gandharva",
        "english": "gandharva (Tibetan-style calque: scent-eater)",
        "style": "bilingual-pair",
        "pairedWith": ["𗯊𗣩𗣧"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《吉祥遍至口合本續》（孫昌盛 2015）", "《文殊真實名經》（張永富 2022）"],
        "note": "直譯藏文 dri za（食香），見於《本續》《真實名經》；對照漢式音譯 𗯊𗣩𗣧（khjã²-tha²-pho¹）。",
        "ma2022": True,
    },
    {
        "tangut": "𗯊𗣩𗣧",
        "chinese": "乾闥婆（漢式音譯）",
        "literal": "音譯 Gandharva",
        "tibetan": "dri za",
        "sanskrit": "Gandharva",
        "english": "gandharva (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗡎𗡅"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大寶積經・善住意天子會》"],
        "note": "音譯漢語「乾闥婆」（khjã²-tha²-pho¹）；對照藏式意譯 𗡎𗡅（食香）。",
        "ma2022": True,
    },
    {
        "tangut": "𗓽𗽇",
        "chinese": "羅剎（漢式音譯）",
        "literal": "音譯 Rākṣasa",
        "tibetan": "srin po",
        "sanskrit": "Rākṣasa",
        "english": "rākṣasa demon (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗈆𗢛"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大寶積經・無邊莊嚴會》"],
        "note": "音譯漢語「羅剎」（lo¹-tśhia¹），見於《無邊莊嚴》《法華經》；藏式意譯作「魅鬼」（對譯 srin po）。",
        "ma2022": True,
    },
    {
        "tangut": "𗈆𗢛",
        "chinese": "羅剎（藏式意譯「魅鬼」）",
        "literal": "魅鬼",
        "tibetan": "srin po",
        "sanskrit": "Rākṣasa",
        "english": "rākṣasa; cannibal demon (Tibetan-style calque of srin po)",
        "style": "bilingual-pair",
        "pairedWith": ["𗓽𗽇"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《吉祥遍至口合本續》（孫昌盛 2015）"],
        "note": "見於《吉祥遍至口合本續》，意譯藏文 srin po；對照漢式音譯 𗓽𗽇（羅剎）。",
        "ma2022": True,
    },
    {
        "tangut": "𗦁𘈈",
        "chinese": "藥叉；夜叉（藏式意譯「施礙」）",
        "literal": "礙施（施礙）",
        "tibetan": "gnod sbyin",
        "sanskrit": "Yakṣa",
        "english": "yakṣa (Tibetan-style calque: harm-giver)",
        "style": "bilingual-pair",
        "pairedWith": ["𗥫𘀺"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《吉祥遍至口合本續》（孫昌盛 2015）", "《文殊真實名經》（張永富 2022）"],
        "note": "直譯藏文 gnod sbyin（障礙・損害＋施予＝施礙），見於《本續》《真實名經》；對照漢式音譯 𗥫𘀺（ˑjij¹-khja²）。",
        "ma2022": True,
    },
    {
        "tangut": "𗥫𘀺",
        "chinese": "藥叉；夜叉（漢式音譯）",
        "literal": "音譯 Yakṣa",
        "tibetan": "gnod sbyin",
        "sanskrit": "Yakṣa",
        "english": "yakṣa (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗦁𘈈"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大寶積經・善住意天子會》"],
        "note": "音譯「藥叉／夜叉」（ˑjij¹-khja²）；對照藏式意譯 𗦁𘈈（施礙）。",
        "ma2022": True,
    },
    {
        "tangut": "𘓐𗅋𘓐",
        "chinese": "緊那羅（藏式意譯「人非人」）",
        "literal": "人非人",
        "tibetan": "mi 'am ci",
        "sanskrit": "Kiṃnara",
        "english": "kiṃnara (Tibetan-style calque: human-or-what / non-human)",
        "style": "bilingual-pair",
        "pairedWith": ["𗷭𗅾𗓽", "𘙌𗅾𗓽"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《吉祥遍至口合本續》（孫昌盛 2015）", "《妙法蓮華經・普門品》（陳炳應 1985）"],
        "note": "意譯藏文 mi 'am ci（人非人），亦見 𗅋𘓐（非人）；對照漢式音譯 𗷭𗅾𗓽 / 𘙌𗅾𗓽（緊那羅）。",
        "ma2022": True,
    },
    {
        "tangut": "𗷭𗅾𗓽",
        "chinese": "緊那羅（漢式音譯）",
        "literal": "音譯 Kiṃnara",
        "tibetan": "mi 'am ci",
        "sanskrit": "Kiṃnara",
        "english": "kiṃnara (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𘓐𗅋𘓐"],
        "category": "cosmology",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）", "西夏佛典對勘語料"],
        "note": "《法華經》作 𗷭𗅾𗓽（kjĩ¹-no¹-lo¹），《善住意》作 𘙌𗅾𗓽（kjɨ¹-no¹-lo¹）；對照藏式意譯 𘓐𗅋𘓐（人非人）。",
        "ma2022": True,
    },
    {
        "tangut": "𘉍𗓑",
        "chinese": "迦葉（藏式意譯「護光」）",
        "literal": "光護（護光）",
        "tibetan": "'od srung",
        "sanskrit": "Kāśyapa",
        "english": "Kāśyapa (Tibetan-style calque: light-protector)",
        "style": "bilingual-pair",
        "pairedWith": ["𗡝𘛣", "𗡝𘛣𘏞"],
        "category": "deity",
        "sources": ["西夏佛典對勘語料", "《大隨求陀羅尼經》"],
        "note": "直譯藏文 'od srung（光＋護），見於《大隨求》等藏傳佛經；對照漢式音譯 𗡝𘛣（kja¹-śja¹）／𗡝𘛣𘏞（迦葉波）。",
        "ma2022": True,
    },
    {
        "tangut": "𗡝𘛣",
        "chinese": "迦葉（漢式音譯）",
        "literal": "音譯 Kāśyapa",
        "tibetan": "'od srung",
        "sanskrit": "Kāśyapa",
        "english": "Kāśyapa (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𘉍𗓑"],
        "category": "deity",
        "sources": ["西夏佛典對勘語料", "《大寶積經・善住意天子會》", "《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》"],
        "note": "音譯「迦葉」（kja¹-śja¹），三音節作 𗡝𘛣𘏞（迦葉波）；對照藏式意譯 𘉍𗓑（護光）。",
        "ma2022": True,
    },
    {
        "tangut": "𗵒𘝋𘎃",
        "chinese": "迦樓羅；大鵬金翅鳥（藏式意譯「金翅鳥」）",
        "literal": "金翅鳥",
        "tibetan": "nam mkha' lding",
        "sanskrit": "Garuḍa",
        "english": "garuḍa; golden-winged bird (semantic translation)",
        "style": "bilingual-pair",
        "pairedWith": ["𗡝𗜪𗓽"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《大隨求陀羅尼經》"],
        "note": "意譯「金翅鳥」，對應藏文 nam mkha' lding，見於《大隨求》；對照漢式音譯 𗡝𗜪𗓽（kja¹-lew¹-lo¹）。",
        "ma2022": True,
    },
    {
        "tangut": "𗡝𗜪𗓽",
        "chinese": "迦樓羅（漢式音譯）",
        "literal": "音譯 Garuḍa",
        "tibetan": "nam mkha' lding / khyung",
        "sanskrit": "Garuḍa",
        "english": "garuḍa (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗵒𘝋𘎃"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大寶積經・善住意天子會》"],
        "note": "音譯漢語「迦樓羅」（kja¹-lew¹-lo¹）；對照意譯 𗵒𘝋𘎃（金翅鳥）。",
        "ma2022": True,
    },
    {
        "tangut": "𗲠𘕂",
        "chinese": "空行；空行母；拏吉儞（藏式意譯「空行」）",
        "literal": "空行",
        "tibetan": "mkha' 'gro ma",
        "sanskrit": "Ḍākinī",
        "english": "ḍākinī; sky-goer (Tibetan-style calque of mkha' 'gro)",
        "style": "bilingual-pair",
        "pairedWith": ["𗲠𘕂𗴺"],
        "category": "tantra",
        "sources": ["西夏佛典對勘語料", "《大隨求陀羅尼經》", "《文殊真實名經》（張永富 2022）"],
        "note": "直譯藏文 mkha' 'gro（空行），全稱「空行母」作 𗲠𘕂𗴺（mkha' 'gro ma）；漢傳《大寶樓閣》則音譯為「拏吉儞」（dźiã¹-kjɨ¹-njij²）。",
        "ma2022": True,
    },
    {
        "tangut": "𗲠𘕂𗴺",
        "chinese": "空行母（藏式意譯）",
        "literal": "空行母",
        "tibetan": "mkha' 'gro ma",
        "sanskrit": "Ḍākinī",
        "english": "ḍākinī (female sky-goer)",
        "style": "tibetan-calque",
        "pairedWith": ["𗲠𘕂"],
        "category": "tantra",
        "sources": ["《文殊真實名經》（張永富 2022）", "《捺囉六法・六法自體要門》（喻曉剛 2023）", "西夏佛典對勘語料"],
        "ma2022": True,
    },
    {
        "tangut": "𗯹𗴺",
        "chinese": "訶利帝母；鬼子母（藏式意譯「奪母」）",
        "literal": "奪母",
        "tibetan": "'phrog ma",
        "sanskrit": "Hāritī",
        "english": "Hāritī (Tibetan-style calque: snatcher-mother)",
        "style": "bilingual-pair",
        "pairedWith": ["𗊡𘜘𘆨"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《大隨求陀羅尼經》"],
        "note": "直譯藏文 'phrog ma（奪母），見於《大隨求》；對照漢傳《大寶樓閣》音譯 𗊡𘜘𘆨（xa¹-rjir¹-tji²，訶利帝）。",
        "ma2022": True,
    },
    {
        "tangut": "𗊡𘜘𘆨",
        "chinese": "訶利帝；鬼子母（漢式音譯）",
        "literal": "音譯 Hāritī",
        "tibetan": "'phrog ma",
        "sanskrit": "Hāritī",
        "english": "Hāritī (Sinitic-based transcription)",
        "style": "bilingual-pair",
        "pairedWith": ["𗯹𗴺"],
        "category": "cosmology",
        "sources": ["西夏佛典對勘語料", "《大寶廣博樓閣善住秘密陀羅尼經》"],
        "note": "音譯漢語「訶利帝」（xa⁰-rjir¹-tji²）；對照藏式意譯 𗯹𗴺（奪母）。",
        "ma2022": True,
    },
    {
        "tangut": "𗣼𗟭",
        "chinese": "正理；量；量論",
        "literal": "正理",
        "tibetan": "tshad ma / rigs pa",
        "sanskrit": "Pramāṇa / Nyāya",
        "english": "epistemology; valid cognition; logic (pramāṇa / nyāya)",
        "style": "tibetan-calque",
        "category": "pramana",
        "sources": ["西夏佛典對勘語料", "《正理一滴論》西夏譯本（馬洲洋 2021）", "《正理除意之暗》（馬洲洋 2021）"],
        "note": "西夏翻譯藏傳量論經典（如《正理一滴論》《正理除意之暗》《正理空幢要門》）常以「正理」𗣼𗟭 開首，對譯藏文 tshad ma（量）與 rigs pa（正理）。",
        "ma2022": True,
    },
    {
        "tangut": "𗳦𗧯",
        "chinese": "等持；三摩地；正定",
        "literal": "平持（等持）",
        "tibetan": "ting nge 'dzin",
        "sanskrit": "Samādhi",
        "english": "meditative absorption; samādhi",
        "style": "tibetan-calque",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《文殊真實名經》（張永富 2022）", "《五部法界之都序下卷》"],
        "note": "藏傳《般若心經》（Инв. № 4366）出現指示代詞後置句式「等持彼」對譯藏文 ting nge 'dzin de。",
        "ma2022": True,
    },
    {
        "tangut": "𗏁𗚊",
        "chinese": "五蘊",
        "literal": "五聚／五蘊",
        "tibetan": "phung po lnga",
        "sanskrit": "Pañcaskandha",
        "english": "the five aggregates (skandhas)",
        "style": "general",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《般若波羅蜜多心經》"],
        "ma2022": True,
    },
    {
        "tangut": "𘝵𗎫",
        "chinese": "自性；本性",
        "literal": "自性",
        "tibetan": "rang bzhin",
        "sanskrit": "Svabhāva",
        "english": "intrinsic nature; own-being (svabhāva)",
        "style": "general",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《華嚴經》卷七十七（荒川慎太郎 2011）", "俄藏 Инв. No. 2821《吉祥普賢金剛勇識解惑下卷》"],
        "ma2022": True,
    },
    {
        "tangut": "𘝦𘃡",
        "chinese": "具格／施事主語標記（藏式佛經語法助詞）",
        "literal": "具格助詞（由／以）",
        "tibetan": "kyis / gis / gyis / s",
        "sanskrit": "Instrumental / Agentive",
        "english": "ergative/instrumental/agentive marker frequent in Tibetan-based Tangut sūtras",
        "style": "tibetan-calque",
        "category": "grammar_dharani",
        "sources": ["西夏佛典對勘語料", "《八千頌般若經》（姬越 2023）"],
        "note": "藏傳《心經》（№ 4366）反覆用 𘝦𘃡 對譯藏文具格助詞 kyis/s，甚至不及物動詞主語（「出有壞」）後亦加此標記，顯露藏文底本影響。",
        "ma2022": True,
    },
    {
        "tangut": "𗳌𘋟",
        "chinese": "彼岸；波羅蜜多（到彼岸）",
        "literal": "彼岸",
        "tibetan": "pha rol tu phyin pa",
        "sanskrit": "Pāramitā",
        "english": "the other shore; perfection (pāramitā)",
        "style": "general",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《西夏文初階》（馬洲洋）"],
        "ma2022": True,
    },
    {
        "tangut": "𘒣𗒘",
        "chinese": "真言；密咒；陀羅尼",
        "literal": "真實語",
        "tibetan": "gsang sngags / sngags",
        "sanskrit": "Mantra / Dhāraṇī",
        "english": "mantra; true word; dhāraṇī",
        "style": "general",
        "category": "tantra",
        "sources": ["西夏佛典對勘語料", "《文殊真實名經》（張永富 2022）"],
        "ma2022": True,
    },
    # === Core Flagship Multi-Syllable Buddhist Terms Verified from User Corpora ===
    {
        "tangut": "𗌮𗆐",
        "chinese": "如來",
        "literal": "真來／如來",
        "tibetan": "de bzhin gshegs pa",
        "sanskrit": "Tathāgata",
        "english": "Tathāgata; Thus-Come One",
        "style": "general",
        "category": "deity",
        "sources": ["A Tangut Primer（姬越）", "《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𘏞𘛛𗹡𗹬",
        "chinese": "菩薩；菩提薩埵（半音半意「菩提勇識」）",
        "literal": "菩提勇識",
        "tibetan": "byang chub sems dpa'",
        "sanskrit": "Bodhisattva",
        "english": "bodhisattva (hybrid phonetic bodhi + calque brave-mind)",
        "style": "tibetan-calque",
        "pairedWith": ["𘏞𗢈", "𘋢𗥤"],
        "category": "deity",
        "sources": ["A Tangut Primer（姬越）", "《八千頌般若經》（姬越 2023）", "《聖勝慧到彼岸功德寶集偈》（段玉泉 2014 等）"],
    },
    {
        "tangut": "𘏞𗢈",
        "chinese": "菩薩（漢式音譯簡稱）",
        "literal": "音譯「菩薩」",
        "tibetan": "byang chub sems dpa'",
        "sanskrit": "Bodhisattva",
        "english": "bodhisattva (Sinitic phonetic loan)",
        "style": "bilingual-pair",
        "pairedWith": ["𘏞𘛛𗹡𗹬", "𘋢𗥤"],
        "category": "deity",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𘋢𗥤",
        "chinese": "菩薩；覺有情（意譯）",
        "literal": "識覺（覺有情）",
        "tibetan": "byang chub sems dpa'",
        "sanskrit": "Bodhisattva",
        "english": "bodhisattva (awakened sentient being)",
        "style": "general",
        "pairedWith": ["𘏞𘛛𗹡𗹬", "𘏞𗢈"],
        "category": "deity",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗹡𗹬",
        "chinese": "勇識；薩埵",
        "literal": "勇心（勇識）",
        "tibetan": "sems dpa'",
        "sanskrit": "Sattva",
        "english": "heroic being; sattva (Tibetan calque of sems dpa')",
        "style": "tibetan-calque",
        "category": "deity",
        "sources": ["《文殊真實名經》（張永富 2022）", "《八千頌般若經》（姬越 2023）"],
    },
    {
        "tangut": "𘜶𗹡𗹬",
        "chinese": "摩訶薩；大勇識；大菩薩",
        "literal": "大勇識",
        "tibetan": "sems dpa' chen po",
        "sanskrit": "Mahāsattva",
        "english": "mahāsattva; great heroic being",
        "style": "tibetan-calque",
        "pairedWith": ["𘴈𗹡𗹬"],
        "category": "deity",
        "sources": ["A Tangut Primer（姬越）", "《八千頌般若經》（姬越 2023）"],
    },
    {
        "tangut": "𘴈𗹡𗹬",
        "chinese": "大勇識；摩訶薩",
        "literal": "大勇識",
        "tibetan": "sems dpa' chen po",
        "sanskrit": "Mahāsattva",
        "english": "mahāsattva; great heroic being",
        "style": "tibetan-calque",
        "pairedWith": ["𘜶𗹡𗹬"],
        "category": "deity",
        "sources": ["《文殊真實名經》（張永富 2022）"],
    },
    {
        "tangut": "𘏞𘛛",
        "chinese": "菩提；正覺",
        "literal": "音譯 Bodhi",
        "tibetan": "byang chub",
        "sanskrit": "Bodhi",
        "english": "awakening; enlightenment (bodhi)",
        "style": "sinitic-loan",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《西夏文初階》（馬洲洋）", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗠝𗷧𗸰𗓽",
        "chinese": "阿耨多羅（無上）",
        "literal": "音譯 Anuttara",
        "tibetan": "bla na med pa",
        "sanskrit": "Anuttara",
        "english": "unsurpassed; unexcelled (anuttara)",
        "style": "sinitic-loan",
        "category": "prajna",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𘋅𗴥𘋅𘏞𘛛",
        "chinese": "三藐三菩提（正等正覺）",
        "literal": "音譯 Samyaksambodhi",
        "tibetan": "yang dag par rdzogs pa'i byang chub",
        "sanskrit": "Samyaksambodhi",
        "english": "complete perfect enlightenment",
        "style": "sinitic-loan",
        "category": "prajna",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𗯨𗙏𘝯",
        "chinese": "觀世音；觀自在",
        "literal": "世音觀",
        "tibetan": "spyan ras gzigs",
        "sanskrit": "Avalokiteśvara",
        "english": "Avalokiteśvara",
        "style": "general",
        "category": "deity",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𗄱𗨨𗉅𘀍",
        "chinese": "毗盧遮那（大日如來）",
        "literal": "音譯 Vairocana",
        "tibetan": "rnam par snang mdzad",
        "sanskrit": "Vairocana",
        "english": "Vairocana Buddha",
        "style": "sinitic-loan",
        "category": "deity",
        "sources": ["《五部法界之都序下卷》", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗓦𗸮",
        "chinese": "秘密主（金剛手菩薩）",
        "literal": "秘密主",
        "tibetan": "gsang ba'i bdag po",
        "sanskrit": "Guhyapati",
        "english": "Lord of Secrets (Vajrapāṇi / Guhyapati)",
        "style": "tibetan-calque",
        "category": "deity",
        "sources": ["《文殊真實名經》（張永富 2022）", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗹙𗐯",
        "chinese": "法界",
        "literal": "法界",
        "tibetan": "chos kyi dbyings",
        "sanskrit": "Dharmadhātu",
        "english": "realm of reality; dharmadhātu",
        "style": "general",
        "category": "prajna",
        "sources": ["A Tangut Primer（姬越）", "《五部法界之都序下卷》", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗹙𘛽",
        "chinese": "法身",
        "literal": "法身",
        "tibetan": "chos sku",
        "sanskrit": "Dharmakāya",
        "english": "Dharma-body (dharmakāya)",
        "style": "general",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《五部法界之都序下卷》", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗣼𗫨",
        "chinese": "正覺；等正覺",
        "literal": "正覺",
        "tibetan": "yang dag par rdzogs pa'i sangs rgyas",
        "sanskrit": "Sambuddha / Sambodhi",
        "english": "perfect awakening; rightly awakened",
        "style": "general",
        "category": "deity",
        "sources": ["《文殊真實名經》（張永富 2022）", "《居庸關雲台東壁〈造塔功德記〉》"],
    },
    {
        "tangut": "𗹬𘟣",
        "chinese": "有情；眾生",
        "literal": "心有（有情）",
        "tibetan": "sems can",
        "sanskrit": "Sattva",
        "english": "sentient being (calque of Tib. sems can)",
        "style": "tibetan-calque",
        "category": "cosmology",
        "sources": ["《文殊真實名經》（張永富 2022）", "《佛說守護大千國土經・護國三寶偈》", "《居庸關雲台東壁〈造塔功德記〉》"],
    },
    {
        "tangut": "𘄴𗑾",
        "chinese": "要門；口訣；教授",
        "literal": "要門",
        "tibetan": "man ngag / gdams ngag",
        "sanskrit": "Upadeśa",
        "english": "pith instruction; esoteric oral transmission (upadeśa)",
        "style": "tibetan-calque",
        "category": "tantra",
        "sources": ["《捺囉六法・六法自體要門》（喻曉剛 2023）", "《大鵬展翅》（Kirill Solonin）", "《五部法界之都序下卷》"],
    },
    {
        "tangut": "𘄴𗑾𘜶𗄭𘃪",
        "chinese": "要門大圓滿；口訣部大圓滿",
        "literal": "要門大圓滿",
        "tibetan": "man ngag rdzogs pa chen po",
        "sanskrit": "Upadeśa-Mahāsandhi",
        "english": "Pith-Instruction Dzogchen (Great Perfection)",
        "style": "tibetan-calque",
        "category": "tantra",
        "sources": ["《五部法界之都序下卷》"],
    },
    {
        "tangut": "𘓷𗎫𗮔𗟻",
        "chinese": "令照體性；顯明實相",
        "literal": "體性照使",
        "tibetan": "dngos po gsal bar byed pa",
        "sanskrit": "Vastuvidyotana / Bhāvaprakāśana",
        "english": "Illuminating Reality (title of a Tangut-Tibetan scholastic treatise)",
        "style": "tibetan-calque",
        "category": "scripture",
        "sources": ["俄藏 Tang. 2892 / 2546 / 5116《令照體性》"],
    },
    {
        "tangut": "𘘝𗧗",
        "chinese": "論；教制；論典",
        "literal": "教制",
        "tibetan": "bstan bcos",
        "sanskrit": "Śāstra",
        "english": "treatise; śāstra (calque of Tib. bstan bcos)",
        "style": "tibetan-calque",
        "category": "scripture",
        "sources": ["西夏量論與藏傳佛典研究（馬洲洋 2021–2025）", "《正理一滴論》西夏譯本（馬洲洋 2021）"],
    },
    {
        "tangut": "𘌥𗩍",
        "chinese": "相屬；聯繫（量論術語）",
        "literal": "相屬",
        "tibetan": "'brel ba",
        "sanskrit": "Sambandha",
        "english": "necessary relation; logical connection (pramāṇa)",
        "style": "tibetan-calque",
        "category": "pramana",
        "sources": ["西夏量論與藏傳佛典研究（馬洲洋 2021–2025）", "《正理一滴論》西夏譯本（馬洲洋 2021）"],
    },
    {
        "tangut": "𘙌𗅆𗧘",
        "chinese": "了義（決定義）",
        "literal": "定決義",
        "tibetan": "nges don",
        "sanskrit": "Nītārtha",
        "english": "definitive meaning (nītārtha)",
        "style": "tibetan-calque",
        "category": "prajna",
        "sources": ["《五部法界之都序下卷》", "桑普中觀西夏譯本（馬洲洋 2023）"],
    },
    {
        "tangut": "𗉅𘉑𘆨",
        "chinese": "準提天母；戰吒天母",
        "literal": "音譯 Caṇḍī / Cundī",
        "tibetan": "tsan ti",
        "sanskrit": "Caṇḍī / Cundī",
        "english": "Goddess Caṇḍī / Cundī",
        "style": "sinitic-loan",
        "category": "tantra",
        "sources": ["俄藏 Инв. No. 6776《準提天母修習次第》"],
    },
    {
        "tangut": "𗰨𗣧𗁸",
        "chinese": "優婆塞；近事男",
        "literal": "音譯 Upāsaka",
        "tibetan": "dge bsnyen",
        "sanskrit": "Upāsaka",
        "english": "male lay Buddhist devotee",
        "style": "sinitic-loan",
        "category": "sangha",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𗰨𗣧𗱪",
        "chinese": "優婆夷；近事女",
        "literal": "音譯 Upāsikā",
        "tibetan": "dge bsnyen ma",
        "sanskrit": "Upāsikā",
        "english": "female lay Buddhist devotee",
        "style": "sinitic-loan",
        "category": "sangha",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𘉒𗺹𗓽𘀺",
        "chinese": "摩睺羅伽（大蟒神）",
        "literal": "音譯 Mahoraga",
        "tibetan": "lto 'phye chen po",
        "sanskrit": "Mahoraga",
        "english": "mahoraga (great serpent deity of the eight classes)",
        "style": "sinitic-loan",
        "category": "cosmology",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𗕾𗶃",
        "chinese": "俱胝（千萬／億）",
        "literal": "音譯 Koṭi",
        "tibetan": "bye ba",
        "sanskrit": "Koṭi",
        "english": "koṭi (ten million; Buddhist large numeral)",
        "style": "sinitic-loan",
        "category": "cosmology",
        "sources": ["《聖勝慧到彼岸功德寶集偈》"],
    },
    {
        "tangut": "𗅾𘝖",
        "chinese": "那由他（億兆）",
        "literal": "音譯 Nayuta",
        "tibetan": "khrag khrig",
        "sanskrit": "Nayuta",
        "english": "nayuta (Buddhist large numeral)",
        "style": "sinitic-loan",
        "category": "cosmology",
        "sources": ["《聖勝慧到彼岸功德寶集偈》"],
    },
    {
        "tangut": "𗣼𗟭𘞫𘈃𘍳𘃨",
        "chinese": "《正理一滴論》",
        "literal": "正理滴論",
        "tibetan": "rigs pa'i thigs pa",
        "sanskrit": "Nyāyabindu",
        "english": "Nyāyabindu (Dharmakīrti's Drop of Logic)",
        "style": "tibetan-calque",
        "category": "scripture",
        "sources": ["《正理一滴論》西夏譯本（馬洲洋 2021）", "西夏佛典對勘語料"],
        "ma2022": True,
    },
    {
        "tangut": "𗨁𘘚",
        "chinese": "上師；阿闍梨",
        "literal": "上師",
        "tibetan": "bla ma",
        "sanskrit": "Guru",
        "english": "guru; lama; spiritual master",
        "style": "tibetan-calque",
        "category": "sangha",
        "sources": ["《文殊真實名經》（張永富 2022）", "《捺囉六法・六法自體要門》（喻曉剛 2023）", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗂧𘘚",
        "chinese": "國師",
        "literal": "國師",
        "tibetan": "gu shri",
        "sanskrit": "Rājaguru",
        "english": "State Preceptor (official Buddhist title in Tangut Xia)",
        "style": "general",
        "category": "sangha",
        "sources": ["西夏佛典對勘語料", "西夏量論與藏傳佛典研究（馬洲洋 2021–2025）"],
        "ma2022": True,
    },
    {
        "tangut": "𗷅𗡝",
        "chinese": "釋迦",
        "literal": "音譯 Śākya",
        "tibetan": "shA kya",
        "sanskrit": "Śākya",
        "english": "Śākya (clan name of Śākyamuni Buddha)",
        "style": "sinitic-loan",
        "category": "deity",
        "sources": ["西夏量論與藏傳佛典研究（馬洲洋 2021–2025）", "《居庸關雲台東壁〈造塔功德記〉》"],
    },
    {
        "tangut": "𗉏𗲠",
        "chinese": "虛空；空界",
        "literal": "虛空",
        "tibetan": "nam mkha'",
        "sanskrit": "Ākāśa",
        "english": "space; sky (ākāśa)",
        "style": "general",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗍺𘐔",
        "chinese": "頂禮；敬禮；禮拜",
        "literal": "頂禮",
        "tibetan": "phyag 'tshal ba",
        "sanskrit": "Namas / Vandana",
        "english": "prostration; homage; veneration",
        "style": "general",
        "category": "sangha",
        "sources": ["《五部法界之都序下卷》", "《居庸關雲台東壁〈造塔功德記〉》", "《文殊真實名經》（張永富 2022）"],
    },
    {
        "tangut": "𗴿𗒀",
        "chinese": "供養",
        "literal": "供養",
        "tibetan": "mchod pa",
        "sanskrit": "Pūjā",
        "english": "offering; ritual veneration (pūjā)",
        "style": "general",
        "category": "sangha",
        "sources": ["《文殊真實名經》（張永富 2022）", "《居庸關雲台東壁〈造塔功德記〉》", "《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𗧐𗇘",
        "chinese": "解脫",
        "literal": "解脫",
        "tibetan": "thar pa / rnam par grol ba",
        "sanskrit": "Mokṣa / Vimukti",
        "english": "liberation; emancipation",
        "style": "general",
        "category": "prajna",
        "sources": ["《妙法蓮華經・普門品》（陳炳應 1985）", "《華嚴經》卷七十七（荒川慎太郎 2011）", "《居庸關雲台東壁〈造塔功德記〉》"],
    },
    {
        "tangut": "𗉛𗷫",
        "chinese": "煩惱；惑",
        "literal": "煩惱",
        "tibetan": "nyon mongs",
        "sanskrit": "Kleśa",
        "english": "affliction; mental defilement (kleśa)",
        "style": "general",
        "category": "prajna",
        "sources": ["《聖勝慧到彼岸功德寶集偈》", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗼄𘕤",
        "chinese": "方便；善巧方便",
        "literal": "方便",
        "tibetan": "thabs",
        "sanskrit": "Upāya",
        "english": "skillful means (upāya)",
        "style": "general",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗵆𗨄",
        "chinese": "成就；悉地",
        "literal": "成就",
        "tibetan": "dngos grub / grub pa",
        "sanskrit": "Siddhi",
        "english": "spiritual attainment; accomplishment (siddhi)",
        "style": "general",
        "category": "tantra",
        "sources": ["《文殊真實名經》（張永富 2022）", "《捺囉六法・六法自體要門》（喻曉剛 2023）", "《大鵬展翅》（Kirill Solonin）"],
    },
    {
        "tangut": "𗣼𘉐",
        "chinese": "功德",
        "literal": "德功",
        "tibetan": "yon tan / bsod nams",
        "sanskrit": "Guṇa / Puṇya",
        "english": "merit; spiritual qualities (guṇa / puṇya)",
        "style": "general",
        "category": "sangha",
        "sources": ["《居庸關雲台東壁〈造塔功德記〉》", "《文殊真實名經》（張永富 2022）", "《佛說守護大千國土經・護國三寶偈》"],
    },
    {
        "tangut": "𘄎𗑗",
        "chinese": "清淨",
        "literal": "清淨",
        "tibetan": "rnam par dag pa",
        "sanskrit": "Viśuddha / Pariśuddhi",
        "english": "purity; utterly pure",
        "style": "general",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗣼𗳦",
        "chinese": "平等",
        "literal": "正齊（平等）",
        "tibetan": "mnyam pa nyid",
        "sanskrit": "Samatā",
        "english": "equality; equanimity; sameness",
        "style": "general",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗓚𘄽",
        "chinese": "摩訶（大）",
        "literal": "音譯 Mahā",
        "tibetan": "chen po",
        "sanskrit": "Mahā",
        "english": "great (mahā)",
        "style": "sinitic-loan",
        "category": "prajna",
        "sources": ["《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》", "《妙法蓮華經・普門品》（陳炳應 1985）"],
    },
    {
        "tangut": "𗖰𗚩",
        "chinese": "契經；經典；修多羅",
        "literal": "經典",
        "tibetan": "mdo",
        "sanskrit": "Sūtra",
        "english": "Buddhist scripture; sūtra",
        "style": "general",
        "category": "scripture",
        "sources": ["《佛說守護大千國土經・護國三寶偈》", "《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》"],
    },
    {
        "tangut": "𗠁𘟛",
        "chinese": "勝慧；般若（藏式意譯）",
        "literal": "勝慧",
        "tibetan": "shes rab",
        "sanskrit": "Prajñā",
        "english": "transcendent wisdom; prajñā (Tibetan-style calque of shes rab)",
        "style": "tibetan-calque",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《聖勝慧到彼岸功德寶集偈》（段玉泉 2014 等）", "《八千頌般若經》（姬越 2023）"],
        "note": "藏傳《心經》《八千頌》《功德寶集偈》皆以「勝慧」𗠁𘟛 意譯藏文 shes rab（般若）；漢傳則多音譯「般若」。",
        "ma2022": True,
    },
    {
        "tangut": "𗹙𗎫",
        "chinese": "法性；諸法實相",
        "literal": "法性",
        "tibetan": "chos nyid",
        "sanskrit": "Dharmatā",
        "english": "true nature of phenomena; dharmatā",
        "style": "general",
        "category": "prajna",
        "sources": ["俄藏 Инв. No. 2821《吉祥普賢金剛勇識解惑下卷》", "《五部法界之都序下卷》"],
    },
    {
        "tangut": "𗮀𗤋",
        "chinese": "無明（十二因緣之首）",
        "literal": "明無（無明）",
        "tibetan": "ma rig pa",
        "sanskrit": "Avidyā",
        "english": "ignorance; spiritual nescience (avidyā)",
        "style": "general",
        "category": "prajna",
        "sources": ["俄藏 Инв. No. 2821《吉祥普賢金剛勇識解惑下卷》", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗘺𗈞",
        "chinese": "寂滅；涅槃",
        "literal": "寂滅",
        "tibetan": "mya ngan las 'das pa / zhi ba",
        "sanskrit": "Nirvāṇa / Śānti",
        "english": "quiescence; nirvāṇa; cessation",
        "style": "general",
        "category": "prajna",
        "sources": ["《文殊真實名經》（張永富 2022）", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𗺌𗟜",
        "chinese": "神足；神通",
        "literal": "神足",
        "tibetan": "rdzu 'phrul",
        "sanskrit": "Ṛddhi / Ṛddhipāda",
        "english": "supernormal power; miraculous ability (ṛddhi)",
        "style": "general",
        "category": "tantra",
        "sources": ["《五部法界之都序下卷》", "《華嚴經》卷七十七（荒川慎太郎 2011）"],
    },
    {
        "tangut": "𘏞𘛛𗤶",
        "chinese": "菩提心",
        "literal": "菩提心",
        "tibetan": "byang chub kyi sems",
        "sanskrit": "Bodhicitta",
        "english": "mind of enlightenment (bodhicitta)",
        "style": "general",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《妙法蓮華經・普門品》（陳炳應 1985）", "《大鵬展翅》（Kirill Solonin）"],
        "ma2022": True,
    },
    # === Sino-Tibetan Buddhist collation Tibetan-style Grammar Markers & Dharani Features ===
    {
        "tangut": "𗳦𗧯𗋕",
        "chinese": "等持彼（藏式指示代詞後置句式）",
        "literal": "等持＋彼",
        "tibetan": "ting nge 'dzin de",
        "sanskrit": "taṃ samādhim",
        "english": "that samādhi (postposed demonstrative calquing Tibetan word order)",
        "style": "tibetan-calque",
        "category": "grammar_dharani",
        "sources": ["西夏佛典對勘語料", "俄藏 Инв. № 4366 藏傳《般若心經》"],
        "note": "西夏語指示代詞通常前置，但藏傳《心經》（№ 4366）出現後置語序「等持彼」，嚴格對譯藏文 ting nge 'dzin de。",
        "ma2022": True,
    },
    {
        "tangut": "𘘣𗌭",
        "chinese": "謂則；若言……者（藏式量論設問句末結構）",
        "literal": "謂則（QUOT＋條件則）",
        "tibetan": "zhe na / she na",
        "sanskrit": "iti cet",
        "english": "if one asks/says ... (rhetorical question marker in Tibetan-based scholastic texts)",
        "style": "tibetan-calque",
        "category": "grammar_dharani",
        "sources": ["西夏佛典對勘語料", "《正理除意之暗》（馬洲洋 2021）"],
        "note": "藏傳量論與中觀文獻（如《正理除意之暗》）以「引文虛詞 𘘣 ＋ 條件連詞 𗌭」逐詞素對譯藏文設問結句 zhe na / she na，為藏式譯經句法的重要指標。",
        "ma2022": True,
    },
    {
        "tangut": "𗳌𘋟𗫡",
        "chinese": "到彼岸；度彼岸；波羅蜜多（藏式意譯）",
        "literal": "彼岸至",
        "tibetan": "pha rol tu phyin pa",
        "sanskrit": "Pāramitā",
        "english": "perfection; gone to the other shore (pāramitā)",
        "style": "tibetan-calque",
        "category": "prajna",
        "sources": ["西夏佛典對勘語料", "《西夏文初階》（馬洲洋）", "《聖勝慧到彼岸功德寶集偈》（段玉泉 2014 等）"],
        "note": "藏傳《般若心經》《功德寶集偈》等以「勝慧彼岸到」意譯藏文 shes rab kyi pha rol tu phyin pa；漢傳本多音譯為「般若波羅蜜多」。",
        "ma2022": True,
    },
    {
        "tangut": "𗍺𗡦",
        "chinese": "敬禮；歸命（經首頂禮用語）",
        "literal": "敬禮",
        "tibetan": "phyag 'tshal lo",
        "sanskrit": "Namaḥ",
        "english": "homage to; salutation (sūtra opening formula)",
        "style": "general",
        "category": "sangha",
        "sources": ["《居庸關雲台東壁〈造塔功德記〉》", "《佛說守護大千國土經・護國三寶偈》"],
    },
]

# ---------------------------------------------------------------------------
# Buddhist domain classification & filtering keywords
# ---------------------------------------------------------------------------
BUDDHIST_KEYWORDS = [
    # Deities / Figures / Titles
    "佛", "如來", "如来", "世尊", "薄伽梵", "出有壞", "出有坏", "明滿", "明满", "菩薩", "菩萨",
    "勇識", "勇识", "摩訶薩", "摩诃萨", "文殊", "觀音", "观音", "觀世音", "观世音", "普賢", "普贤",
    "彌勒", "弥勒", "阿彌陀", "阿弥陀", "釋迦", "释迦", "牟尼", "毗盧遮那", "毗卢遮那", "藥師", "药师",
    "準提", "准提", "度母", "空行", "亥母", "金剛手", "金刚手", "金剛薩埵", "金刚萨埵", "秘密主",
    "喜金剛", "喜金刚", "勝樂", "胜乐", "密集", "不動", "不动", "大日", "盧舍那", "卢舍那",
    "帝釋", "帝释", "梵天", "大梵", "護法", "护法", "天女", "天母", "明王", "本尊", "上師", "上师",
    "阿闍梨", "阿阇梨", "國師", "国师", "帝師", "帝师", "羅漢", "罗汉", "阿羅漢", "阿罗汉",
    "獨覺", "独觉", "辟支佛", "緣覺", "缘觉", "聲聞", "声闻", "比丘", "苾芻", "善起", "沙門", "沙门",
    "優婆塞", "优婆塞", "優婆夷", "优婆夷", "居士", "善知識", "善知识", "迦葉", "迦叶", "阿難", "阿难",
    "舍利弗", "須菩提", "须菩提", "目犍連", "目犍连", "龍樹", "龙树", "無著", "无著", "世親", "世亲",
    "法稱", "法称", "陳那", "陈那", "阿底峽", "阿底峡", "蓮花生", "莲花生", "那洛", "捺囉", "捺啰",
    "馬爾巴", "米拉", "薩迦", "萨迦", "噶舉", "噶举", "寧瑪", "宁玛", "禪師", "禅师", "法師", "法师",
    "論師", "论师", "譯師", "译师", "堪布", "班智達", "班智达", "善逝", "調御", "调御", "導師", "导师",
    # Cosmology / Eight Classes / Realms
    "阿修羅", "阿修罗", "非天", "乾闥婆", "乾闼婆", "食香", "羅剎", "罗刹", "魅鬼", "藥叉", "药叉",
    "夜叉", "施礙", "施碍", "緊那羅", "紧那罗", "人非人", "迦樓羅", "迦楼罗", "金翅鳥", "金翅鸟",
    "大鵬", "大鹏", "摩睺羅伽", "摩睺罗伽", "天龍", "天龙", "龍王", "龙王", "諸天", "诸天", "魔羅", "魔罗",
    "魔王", "餓鬼", "饿鬼", "地獄", "地狱", "畜生", "傍生", "六道", "三界", "欲界", "色界", "無色界", "无色界",
    "須彌", "须弥", "妙高", "娑婆", "淨土", "净土", "極樂", "极乐", "贍部", "赡部", "閻浮", "阎浮",
    "大千", "三千", "剎土", "刹土", "佛土", "佛國", "佛国", "劫", "俱胝", "那由他", "阿僧祇", "剎那", "刹那",
    "輪迴", "轮回", "輪回", "生死", "有情", "眾生", "众生", "六趣", "三惡道", "三恶道", "惡趣", "恶趣", "善趣",
    "寶洲", "宝洲", "海會", "海会", "法輪", "法轮", "轉法輪", "转法轮",
    # Prajñā / Mahāyāna / Abhidharma Doctrine
    "般若", "波羅蜜", "波罗蜜", "彼岸", "勝慧", "胜慧", "智慧", "妙智", "大智", "智身", "智藏",
    "菩提", "正覺", "正觉", "等覺", "等觉", "妙覺", "妙觉", "覺悟", "觉悟", "阿耨多羅", "阿耨多罗",
    "三藐", "涅槃", "圓寂", "圆寂", "寂滅", "寂灭", "解脫", "解脱", "空性", "真空", "性空", "無自性", "无自性",
    "自性", "本性", "法性", "真如", "實相", "实相", "法界", "法身", "報身", "报身", "化身", "應身", "应身",
    "三身", "五智", "佛性", "如來藏", "如来藏", "唯識", "唯识", "阿賴耶", "阿赖耶", "末那", "識", "五蘊", "五蕴",
    "十二處", "十二处", "十八界", "緣起", "缘起", "因緣", "因缘", "十二因緣", "無明", "无明", "業障", "业障",
    "業報", "业报", "因果", "煩惱", "烦恼", "所知障", "二障", "執著", "执著", "執着", "分別", "分别",
    "無分別", "无分别", "戲論", "戏论", "顛倒", "颠倒", "無常", "无常", "無我", "无我", "苦諦", "苦谛",
    "集諦", "集谛", "滅諦", "灭谛", "道諦", "道谛", "四諦", "四谛", "四聖諦", "八正道", "三十七道品",
    "六度", "布施", "持戒", "忍辱", "精進", "精进", "禪定", "禅定", "等持", "三摩地", "三昧", "止觀", "止观",
    "無念", "无念", "觀行", "观行", "境識", "境识", "見宗", "见宗", "宗義", "宗义", "諸宗", "诸宗",
    "成邊", "成边", "生法宮", "生法宫", "主授", "主戒", "德王", "至尊", "劑門", "剂门", "大印", "返本還源",
    "奢摩他", "毗缽舍那", "方便", "慈悲", "大悲", "大慈", "四無量", "四无量", "菩提心", "發心", "发心",
    "迴向", "回向", "隨喜", "随喜", "懺悔", "忏悔", "清淨", "清净", "無漏", "无漏", "有漏", "無為", "无为",
    "有為", "有为", "平等", "莊嚴", "庄严", "功德", "福德", "善根", "資糧", "资粮", "波羅蜜多",
    "一切法", "諸法", "诸法", "妙法", "正法", "佛法", "法門", "法门", "大乘", "小乘", "一乘", "三乘",
    "金剛乘", "金刚乘", "密乘", "顯教", "显教", "密教", "密宗", "了義", "了义", "不了義", "不了义",
    "不可思議", "不可思议", "無邊", "无边", "無量", "无量", "無盡", "无尽", "無上", "无上", "殊勝", "殊胜",
    "不退轉", "不退转", "無生", "无生", "無滅", "无灭", "無相", "无相", "無願", "无愿", "無所得", "无所得",
    "虛空", "虚空", "摩訶", "摩诃", "三寶", "三宝", "佛寶", "法寶", "僧寶", "皈依", "歸依", "归依",
    # Pramāṇa & Madhyamaka
    "正理", "量論", "量论", "現量", "现量", "比量", "自證", "自证", "相屬", "相属", "遍充", "因明",
    "宗因喻", "能立", "所立", "能遍", "所遍", "遮遣", "他遮", "二諦", "二谛", "勝義", "胜义", "世俗",
    "中觀", "中观", "中道", "應成", "应成", "自續", "自续", "桑普", "體性", "体性", "名言", "實有", "实有",
    "假有", "共相", "自相", "無遮", "非遮", "總相", "別相",
    # Tantra / Ritual / Practice
    "金剛", "金刚", "石王", "陀羅尼", "陀罗尼", "真言", "密咒", "神咒", "明咒", "咒語", "咒语", "總持", "总持",
    "灌頂", "灌顶", "曼荼羅", "曼荼罗", "曼陀羅", "壇城", "坛城", "儀軌", "仪轨", "修法", "成就", "悉地",
    "本續", "本续", "續部", "续部", "密續", "密续", "要門", "要门", "口訣", "口诀", "大圓滿", "大圆满",
    "大手印", "拙火", "幻身", "光明", "夢瑜珈", "梦瑜伽", "中陰", "中阴", "中有", "頗瓦", "迁识", "遷識",
    "六法", "氣脈", "气脉", "明點", "明点", "脈輪", "脉轮", "手印", "結印", "结印", "觀想", "观想",
    "生起次第", "圓滿次第", "圆满次第", "瑜伽", "瑜珈", "三昧耶", "誓句", "施食", "朵瑪", "護摩", "护摩",
    "火供", "伏藏", "加持", "開光", "开光", "降伏", "息災", "息灾", "增益", "懷愛", "怀爱", "誅法",
    "神通", "神足", "化身", "現證", "现证", "實修", "实修", "觀修", "观修", "禪修", "禅修", "修習", "修习",
    "五部", "佛部", "蓮華部", "莲华部", "寶部", "宝部", "羯磨部", "金剛部", "金刚部", "種姓", "种姓",
    "種子字", "种子字", "心咒", "根本咒", "隨心咒", "天杖", "月刀", "顱器", "颅器", "嘎巴拉", "鈴杵",
    # Sangha / Worship / Ritual Actions
    "頂禮", "顶礼", "敬禮", "敬礼", "禮敬", "礼敬", "禮拜", "礼拜", "供養", "供养", "讚歎", "赞叹",
    "讚頌", "赞颂", "稱讚", "称赞", "宣說", "宣说", "演說", "演说", "說法", "说法", "聽法", "听法",
    "受持", "讀誦", "读诵", "書寫", "书写", "轉讀", "转读", "發願", "发愿", "大願", "大愿", "誓願", "誓愿",
    "祈請", "祈请", "祈願", "祈愿", "護持", "护持", "守護", "守护", "救度", "度化", "濟度", "济度",
    "出家", "剃度", "受戒", "戒律", "毗奈耶", "律藏", "經藏", "经藏", "論藏", "论藏", "三藏", "僧伽",
    "僧眾", "僧众", "僧團", "僧团", "寺院", "精舍", "伽藍", "伽蓝", "佛塔", "寶塔", "宝塔", "浮屠",
    "舍利", "塔廟", "造塔", "經幢", "经幢", "施印", "法會", "法会", "齋戒", "斋戒", "袈裟", "法衣",
    "缽盂", "錫杖", "念珠", "寶珠", "瓔珞", "璎珞", "蓮花", "莲花", "蓮華", "莲华", "勝幢", "胜幢",
    "寶幢", "宝幢", "寶蓋", "宝盖", "寶座", "宝座", "獅子座", "狮子座", "吉祥", "瑞相", "神變", "神变",
    "加持", "感應", "感应", "靈驗", "灵验", "慈憫", "慈悯", "悲憫", "悲悯", "哀憫", "哀悯",
    # Scripture / Texts
    "契經", "契经", "佛經", "佛经", "經論", "经论", "教制", "疏鈔", "注疏", "釋論", "释论", "偈頌", "偈颂",
    "法華", "法华", "華嚴", "华严", "心經", "心经", "金剛經", "金刚经", "大般若", "真實名", "真实名",
    "功德寶集", "寶積", "宝积", "仁王", "涅槃經", "維摩", "维摩", "楞伽", "解深密", "入菩薩行", "現觀", "现观",
    # English / Sanskrit / Tibetan markers in glosses
    "buddha", "bodhisattva", "bodhi", "dharma", "saṅgha", "sangha", "sūtra", "sutra", "tantra",
    "śāstra", "sastra", "mantra", "dhāraṇī", "dharani", "vajra", "prajñā", "prajna", "pāramitā",
    "paramita", "samādhi", "samadhi", "nirvāṇa", "nirvana", "saṃsāra", "samsara", "karma",
    "kleśa", "klesa", "śūnyatā", "sunyata", "svabhāva", "svabhava", "tathāgata", "tathagata",
    "bhagavat", "arhat", "bhikṣu", "bhiksu", "upāsaka", "upasaka", "yakṣa", "yaksa", "rākṣasa",
    "gandharva", "asura", "garuḍa", "garuda", "kiṃnara", "kimnara", "mahoraga", "ḍākinī", "dakini",
    "maṇḍala", "mandala", "siddhi", "upāya", "upaya", "upadeśa", "upadesa", "pramāṇa", "pramana",
    "pratyakṣa", "anumāna", "sambandha", "madhyamaka", "yogācāra", "abhidharma", "vinaya",
    "mañjuśrī", "manjusri", "avalokiteśvara", "vairocana", "amitābha", "maitreya", "śākyamuni",
    "kāśyapa", "caṇḍī", "cundī", "guhyapati", "mahāsattva", "mahasattva", "samyak", "anuttara",
    "stūpa", "stupa", "pūjā", "puja", "mudrā", "mudra", "yoga", "lama", "guru", "deva", "nāga",
    "māra", "mara", "sumeru", "koṭi", "nayuta", "kalpa", "sattva", "rdo rje", "bcom ldan",
    "sangs rgyas", "byang chub", "sems dpa'", "sems can", "chos", "tshad ma", "rigs pa", "bstan bcos",
    "man ngag", "dge slong", "lha ma yin", "dri za", "gnod sbyin", "mkha' 'gro", "ting nge 'dzin",
    "nges don", "rang bzhin", "dngos po", "snying po", "rgyud", "bla ma", "gsang", "rdzogs",
    "phyag 'tshal", "mchod pa", "thar pa", "nyon mongs", "thabs", "shes rab", "yon tan", "bsod nams",
]

BUDDHIST_KW_RE = re.compile(
    "|".join(re.escape(k) for k in sorted(set(BUDDHIST_KEYWORDS), key=len, reverse=True)),
    re.IGNORECASE,
)

# Reject pure grammar / inflectional gloss tokens
GRAMMAR_NOISE_RE = re.compile(
    r"^(PFV|PERF|IPFV|IRR|DIR\d?|NEG|PROH|OPT|IMP|INTER|CAUS|CAU|VAL|PASS|REFL|"
    r"TOP|FOC|ERG|AGT|PAT|DAT|ACC|GEN|INS|INST|LOC|ABL|ALL|COM|INE|INESS|SUPE|SUBE|ADE|"
    r"PL|SG|DU|1SG|2SG|3SG|1PL|2PL|3PL|DEM|PRO|COP|AUX|CVB|CONV|SFP|QUOT|Q|CONJ|ADP|ADV|"
    r"NMLZ|NMLS|NOM|REL|ORD|CLF|NUM|EXCL|INTJ|REDUP|V|N|A|B)(\b|[:\-\.\[\]=/])",
    re.IGNORECASE,
)

SECULAR_STOP_GLOSSES = {
    "全部", "一切", "如此", "云何", "如何", "何", "彼", "此", "其", "之", "也", "矣", "乎", "哉",
    "第一", "第二", "第三", "第四", "第五", "第六", "第七", "第八", "第九", "第十",
    "國王", "国王", "天子", "大臣", "父母", "兄弟", "姊妹", "夫婦", "男女", "老少",
    "猶如", "犹如", "如同", "譬如", "假若", "或者", "若", "則", "故", "以", "於", "由", "從",
    "時候", "时间", "當時", "尔时", "爾時", "現在", "過去", "未來", "地方", "東西", "南北",
    "自己", "自身", "自體", "他人", "人們", "眾人", "大人", "小人", "男子", "女人", "婦人",
    "吐蕃", "吐蕃国", "西藏", "中國", "西夏", "大夏", "番漢", "漢人", "夏人",
    "無", "无", "不", "非", "有", "是", "為", "作", "說", "言", "語", "見", "聞", "知", "行", "住", "坐", "臥",
    "許多", "众多", "所有", "種種", "种种", "各自", "互相", "一起", "同時", "然後", "之後", "以前",
}

TIBETAN_RE = re.compile(r"[\u0F00-\u0FFF]+")
WYLIE_HINT_RE = re.compile(
    r"\b(?:bcom ldan|sangs rgyas|byang chub|sems dpa'|sems can|rdo rje|tshad ma|rigs pa|"
    r"bstan bcos|man ngag|gdams ngag|dge slong|lha ma yin|dri za|gnod sbyin|srin po|"
    r"mkha' 'gro|ting nge 'dzin|nges don|drang don|rang bzhin|dngos po|chos sku|chos dbyings|"
    r"bla ma|gsang ba|rdzogs pa|phyag 'tshal|mchod pa|thar pa|nyon mongs|thabs|shes rab|"
    r"yon tan|bsod nams|phung po|nam mkha'|'brel ba|mngon sum|rjes dpag|bden pa|stong pa|"
    r"rgyud|mdo|'dul ba|sngags|gzungs|dkyil 'khor|dbang bskur|'od gsal|sgyu lus|bar do|"
    r"'pho ba|gtum mo|phyag rgya|rnam par|de bzhin gshegs|spyan ras gzigs|'jam dpal|"
    r"kun tu bzang|rnam snang|mi bskyod|rin chen|snang ba|don yod|sgrol ma|shA kya|"
    r"dgra bcom|rang sangs rgyas|nyan thos|dge bsnyen|ri rab|mi 'am ci|'od srung|'phrog ma)[a-zA-Z' ]*",
    re.IGNORECASE,
)
SANSKRIT_HINT_RE = re.compile(
    r"\b(?:Buddha|Bodhisattva|Bodhi|Dharma\w*|Saṅgha|Sangha|Sūtra|Sutra|Tantra|Śāstra|Sastra|"
    r"Mantra|Dhāraṇī|Dharani|Vajra\w*|Prajñā\w*|Pāramitā|Samādhi|Nirvāṇa|Saṃsāra|Karma|Kleśa|"
    r"Śūnyatā|Svabhāva|Tathāgata|Bhagavat|Arhat|Bhikṣu\w*|Upāsak\w*|Yakṣa|Rākṣasa|Gandharva|"
    r"Asura|Garuḍa|Kiṃnara|Mahoraga|Ḍākinī|Hāritī|Maṇḍala|Siddhi|Upāya|Upadeśa|Pramāṇa|"
    r"Pratyakṣa|Anumāna|Sambandha|Madhyamaka|Yogācāra|Abhidharma|Vinaya|Mañjuśrī|"
    r"Avalokiteśvara|Vairocana|Amitābha|Maitreya|Śākyamuni|Kāśyapa|Caṇḍī|Cundī|Guhyapati|"
    r"Mahāsattva|Samyaksambodhi|Anuttara|Stūpa|Pūjā|Mudrā|Nītārtha|Neyārtha|Skandha|"
    r"Pañcaskandha|Ākāśa|Sumeru|Koṭi|Nayuta|Kalpa|Nyāyabindu|Satyadvaya\w*|Mahāsandhi|"
    r"Abhisamayālaṃkāra|Aṣṭasāhasrikā|Nāmasaṃgīti|Mahāsāhasrapramardanī|Vimalakīrti)\b",
    re.IGNORECASE,
)


def classify_category(text: str) -> str:
    """
    Classify into the 9 objective scholarly Buddhist-studies categories:
      tantra (密教), madhyamaka (中觀), pramana (因明量論), yogacara (唯識法相),
      vinaya (戒律), meditation (禪定), terms (基本名相), texts (經論), common (佛典常用詞).
    """
    t = text.lower()
    if any(k in t for k in [
        "正理", "量論", "量论", "現量", "现量", "比量", "相屬", "相属", "遍充", "因明",
        "宗因喻", "能立", "所立", "能遍", "所遍", "遮遣", "他遮", "自證", "自证", "無遮", "非遮",
        "pramāṇa", "pramana", "nyāya", "nyaya", "tshad ma", "rigs pa", "sambandha", "pratyakṣa", "anumāna",
    ]):
        return "pramana"
    if any(k in t for k in [
        "中觀", "中观", "中道", "應成", "应成", "自續", "自续", "二諦", "二谛", "勝義", "胜义",
        "世俗諦", "世俗谛", "空性", "無自性", "无自性", "畢竟空", "毕竟空", "戲論", "戏论", "離戲",
        "般若", "波羅蜜", "波罗蜜", "到彼岸", "勝慧", "胜慧", "體性", "体性", "無生", "无生", "不生不滅", "不生不灭",
        "緣起", "缘起", "無相", "无相", "無所得", "无所得", "實相", "实相", "法性", "真如", "空寂",
        "madhyamaka", "śūnyatā", "sunyata", "svabhāva", "satyadvaya", "prajñā", "prajna",
        "stong pa", "rang bzhin", "bden pa", "shes rab", "ma skyes", "anutpāda",
    ]):
        return "madhyamaka"
    if any(k in t for k in [
        "唯識", "唯识", "法相", "阿賴耶", "阿赖耶", "藏識", "藏识", "末那", "轉依", "转依",
        "三性", "遍計", "遍计", "依他起", "圓成實", "圆成实", "境識", "境识", "五蘊", "五蕴",
        "十二處", "十二处", "十八界", "心所", "心王", "煩惱", "烦恼", "隨煩惱", "業力", "业力",
        "阿毗達磨", "阿毗达磨", "俱舍", "名色", "識蘊", "识蕴", "受想行識", "無為", "无为", "有為", "有为",
        "有漏", "無漏", "无漏", "種子", "种子", "心意識", "顛倒", "颠倒", "無明", "无明", "我執", "法執",
        "yogācāra", "abhidharma", "skandha", "vijñāna", "vijnana", "kleśa", "klesa",
        "phung po", "nyon mongs", "rnam shes", "'dus ma byas", "'dus byas", "tshor ba",
    ]):
        return "yogacara"
    if any(k in t for k in [
        "金剛", "金刚", "石王", "密", "咒", "陀羅尼", "陀罗尼", "真言", "本續", "本续", "續部",
        "要門", "要门", "口訣", "口诀", "灌頂", "灌顶", "壇城", "坛城", "曼荼羅", "曼荼罗", "儀軌", "仪轨",
        "空行", "亥母", "大圓滿", "大圆满", "大手印", "大印", "六法", "拙火", "幻身", "光明", "中陰", "中阴",
        "中有", "頗瓦", "遷識", "迁识", "氣脈", "气脉", "明點", "明点", "脈輪", "脉轮", "生起次第", "圓滿次第",
        "三昧耶", "誓句", "悉地", "成就", "伏藏", "加持", "準提", "五部", "天杖", "顱器", "鈴杵", "火供", "護摩",
        "vajra", "tantra", "mantra", "dhāraṇī", "dharani", "ḍākinī", "dakini", "siddhi", "maṇḍala",
        "mandala", "upadeśa", "rdo rje", "man ngag", "mkha' 'gro", "rdzogs", "rgyud", "dkyil 'khor",
        "dbang bskur", "gtum mo", "sgyu lus", "bar do", "'pho ba", "phyag rgya", "gsang",
    ]):
        return "tantra"
    if any(k in t for k in [
        "禪定", "禅定", "禪宗", "禅宗", "等持", "三摩地", "三昧", "止觀", "止观", "奢摩他", "毗缽舍那",
        "寂止", "勝觀", "胜观", "無念", "无念", "觀行", "观行", "觀修", "观修", "禪修", "禅修", "靜慮", "静虑",
        "入定", "出定", "四禪", "四禅", "定慧", "明心見性", "samādhi", "samadhi", "dhyāna", "dhyana",
        "śamatha", "vipaśyanā", "ting nge 'dzin", "bsam gtan", "zhi gnas", "lhag mthong", "yid la mi byed",
    ]):
        return "meditation"
    if any(k in t for k in [
        "比丘", "苾芻", "善起", "沙門", "沙门", "優婆塞", "優婆夷", "戒律", "持戒", "受戒", "毗奈耶",
        "律藏", "波羅提木叉", "出家", "剃度", "僧伽", "僧眾", "僧众", "僧團", "僧团", "寺院", "精舍",
        "伽藍", "伽蓝", "齋戒", "斋戒", "袈裟", "法衣", "缽盂", "錫杖", "懺悔", "忏悔", "清淨戒", "三學",
        "vinaya", "śīla", "sila", "bhikṣu", "bhiksu", "upāsaka", "sangha", "saṅgha", "dge slong", "'dul ba", "tshul khrims",
    ]):
        return "vinaya"
    if any(k in t for k in [
        "《", "契經", "契经", "佛經", "佛经", "論典", "论典", "教制", "經論", "经论", "經題", "注疏",
        "釋論", "释论", "疏鈔", "法華經", "華嚴經", "心經", "金剛經", "大般若", "真實名", "八千頌",
        "功德寶集", "正理一滴", "令照體性", "現觀莊嚴", "宗義", "宗义", "諸宗", "诸宗",
        "sūtra", "sutra", "śāstra", "sastra", "bstan bcos", "mdo", "grub mtha'",
    ]):
        return "texts"
    if any(k in t for k in [
        "如來", "如来", "世尊", "薄伽梵", "出有壞", "出有坏", "明滿", "明满", "佛陀", "菩薩", "菩萨",
        "勇識", "勇识", "摩訶薩", "文殊", "觀世音", "觀音", "普賢", "彌勒", "阿彌陀", "釋迦", "毗盧遮那",
        "藥師", "迦葉", "護光", "阿難", "舍利弗", "須菩提", "阿羅漢", "羅漢", "獨覺", "辟支佛", "聲聞",
        "正覺", "正觉", "善逝", "佛母", "三寶", "三宝", "菩提", "涅槃", "法身", "報身", "化身", "法界",
        "真如", "四諦", "六度", "布施", "忍辱", "精進", "方便", "慈悲", "阿修羅", "乾闥婆", "羅剎",
        "藥叉", "夜叉", "緊那羅", "迦樓羅", "須彌", "三界", "六道", "輪迴", "上師", "國師", "佛塔", "舍利",
        "buddha", "bodhisattva", "tathāgata", "bhagavat", "arhat", "nirvāṇa", "dharma", "sangs rgyas", "bcom ldan", "byang chub",
    ]):
        return "terms"
    return "common"


LEGACY_CAT_MAP = {
    "tantra": "tantra",
    "madhyamaka": "madhyamaka",
    "pramana": "pramana",
    "yogacara": "yogacara",
    "vinaya": "vinaya",
    "meditation": "meditation",
    "terms": "terms",
    "texts": "texts",
    "common": "common",
    "scripture": "texts",
    "deity": "terms",
    "cosmology": "terms",
    "sangha": "vinaya",
    "prajna": "madhyamaka",
    "grammar_dharani": "tantra",
}


def detect_style(tangut: str, gloss: str, tibetan: str, sanskrit: str) -> str:
    g = gloss
    if any(k in g for k in ["藏式", "直譯藏文", "意譯藏", "石王", "善起", "出有壞", "出有坏", "明滿", "明满", "食香", "施礙", "施碍", "非天", "護光", "护光", "奪母", "夺母", "空行", "勇識", "勇识", "教制", "秘密主", "要門", "要门", "正理", "等持", "有情", "上師", "上师", "了義", "了义", "大圓滿", "大圆满", "相屬", "相属"]):
        return "tibetan-calque"
    if any(k in g for k in ["音譯", "音译", "漢式", "汉式", "摩訶", "摩诃", "菩提", "菩薩", "比丘", "阿修羅", "乾闥婆", "羅剎", "藥叉", "夜叉", "緊那羅", "迦樓羅", "迦葉", "阿耨多羅", "三藐", "優婆塞", "優婆夷", "毗盧遮那", "俱胝", "那由他", "剎那", "波羅蜜", "般若", "涅槃", "陀羅尼", "曼荼羅", "阿彌陀", "釋迦", "彌勒", "須彌", "摩睺羅伽", "準提", "薩埵"]):
        return "sinitic-loan"
    if tibetan and not sanskrit:
        return "tibetan-calque"
    return "general"


def load_library_dir() -> Path:
    env_dir = os.environ.get("VYUTPATTI_DATA_DIR")
    if env_dir and Path(env_dir).exists():
        return Path(env_dir)
    cfg = REPO_ROOT / ".vyutpatti_data_dir.json"
    if cfg.exists():
        data = json.loads(cfg.read_text(encoding="utf-8"))
        d = Path(data.get("dataDir", ""))
        if d.exists():
            return d
    raise RuntimeError("Cannot locate Vyutpatti-Library data directory. Set VYUTPATTI_DATA_DIR.")


def load_char_readings() -> dict[str, tuple[str, str]]:
    """Return {tangut_char: (gx202411, ghc)} from docs/webdata/tangut_chars.json."""
    chars_path = REPO_ROOT / "docs" / "webdata" / "tangut_chars.json"
    raw = json.loads(chars_path.read_text(encoding="utf-8"))
    out: dict[str, tuple[str, str]] = {}
    for row in raw:
        # [char, lfw_id, four_corner, gx202411, ghc, rhyme, strokes, en, cn]
        if len(row) >= 5:
            out[row[0]] = (row[3] or "", row[4] or "")
    return out


def compute_readings(word: str, char_map: dict[str, tuple[str, str]]) -> tuple[str, str]:
    gxs, ghcs = [], []
    for ch in word:
        if ch in char_map:
            gx, ghc = char_map[ch]
            gxs.append(gx or "?")
            ghcs.append(ghc or "?")
        elif TANGUT_CHAR_RE.match(ch):
            gxs.append("?")
            ghcs.append("?")
    return " ".join(gxs), " ".join(ghcs)


def load_han_headwords(lib_dir: Path) -> set[str]:
    candidates = [
        Path.home() / ".vyutpatti-dictionaries" / "tangut_dict_text.sqlite",
        lib_dir / "tangut_dict_text.sqlite",
    ]
    for p in candidates:
        if p.exists():
            conn = sqlite3.connect(str(p))
            rows = conn.execute("SELECT headword FROM han_entries").fetchall()
            conn.close()
            return {r[0] for r in rows}
    return set()


def clean_gloss_text(g: str) -> str:
    s = g.strip()
    # Strip trailing editorial/citation noise
    s = re.sub(r"\[藏文原字體CMap損毀[^\]]*\]", "", s)
    s = re.sub(r"[`\*]+", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = s.strip("[]「」『』“”\"'.,;；，。:：、")
    # Strip leading phonetic transcription like "lju² tshji·j² sji²，"
    s = re.sub(r"^[a-zA-Zŋśźńṭḍṇṣāīūṛḷṃḥˑɣχʁʔ¹²⁰̱̣̃·\s\-]+[，,]\s*(?=[\u4e00-\u9fff])", "", s)
    # Strip inline Sanskrit/prefix gloss slash like "實/pra-演說" -> "實演說"
    s = re.sub(r"/[a-zA-Z]+-", "", s)
    # Convert Leipzig-annotated gloss like "生-NEG.EX（無生）" or "定修習-NMLZ（瑜伽行者）" to clean Chinese "無生" / "瑜伽行者"
    m_lp = re.match(r"^[^（(]+-[A-Z][A-Z0-9\.]{1,8}[（(]([\u4e00-\u9fff、；;／/]{2,18})[）)]$", s)
    if m_lp:
        s = m_lp.group(1).strip()
    # Remove leading "直譯：" / "< " prefixes while keeping semantic content
    s = re.sub(r"^(?:直譯|直译|意譯|意译|音譯|音译)\s*[：:]\s*", "", s)
    s = re.sub(r"^<\s*[a-zA-Z\s\-]+", "", s).strip()
    # Strip unmatched opening/closing parentheses (do NOT strip matching outer parens last)
    if s.count("（") > s.count("）"):
        s = s.split("（", 1)[0].strip()
    if s.count("(") > s.count(")"):
        s = s.split("(", 1)[0].strip()
    if s.count("）") > s.count("（"):
        s = s.replace("）", "").strip()
    if s.count(")") > s.count("("):
        s = s.replace(")", "").strip()
    # Strip unmatched stray quotes
    if s.count("“") != s.count("”"):
        s = s.replace("“", "").replace("”", "").strip()
    if s.count("「") != s.count("」"):
        s = s.replace("「", "").replace("」", "").strip()
    # Clean hyphenated morpheme gloss like "勝-慧" -> "勝慧" when Chinese
    if re.search(r"[\u4e00-\u9fff]-[\u4e00-\u9fff]", s):
        s = re.sub(r"(?<=[\u4e00-\u9fff])-(?=[\u4e00-\u9fff])", "", s)
    return s.strip("[]「」『』“”\"'.,;；，。:：、")


# ---------------------------------------------------------------------------
# Tangut Grammatical Enclitic & Clause Boundary Guards
# ---------------------------------------------------------------------------
# 𗫂 (ta¹) is an enclitic topic / discourse-boundary marker (=TOP) attaching to
# the right edge of a preceding NP/clause. It must NEVER start or end a lexical
# compound, nor appear clause-medially except in verified Indic proper-name
# phonetic transcriptions (e.g. Vidākarasiṃha).
TA_TOP_PHONETIC_WHITELIST: set[str] = {
    "𗢪𗫂𘊹𘃜𘃸𗶴",  # Vidākarasiṃha (pi¹-ta¹-kaw¹-rar¹-lleh¹-ha̱¹)
}

# Enclitics that NEVER begin a genuine lexical Tangut Buddhist compound:
# NOTE: 𘃞 (lə¹) is intentionally EXCLUDED here because word-initially it is the
# numeral/determiner "one" (e.g. 𘃞𗦯 一時, 𘃞𘃞𗽇𗅾 一一剎那); it is only a
# sentence-final particle [EXLAM] word-finally (guarded in CLAUSE_FINAL_MARKERS).
FORBIDDEN_START_ENCLITICS: set[str] = set("𗫂𗗙𘂤𘋩𗳒𗀔𘂆𗯴𘓁𗗂")

# Enclitics that NEVER end a genuine lexical Tangut Buddhist compound unless
# explicitly whitelisted below as a lexicalized Tangut word/idiom:
#   𗫂 (ta¹ TOP), 𗗙 (ye¹ GEN/AntiERG), 𘂤 (qha̱¹ INTESS), 𘋩 (do̱² TERM),
#   𘕿 (ġha̱² LOC), 𗳒 (ŋwu̱² INS), 𗀔 (tśhaw¹ SUPE), 𘓁 (lləh¹ CONJ),
#   𗑠 (rir² COM/ACCS "with"), 𗖌 (gə² INDF "a/one"), 𘆄 (nə² PL "etc.")
FORBIDDEN_END_ENCLITICS: set[str] = set("𗫂𗗙𘂤𘋩𘕿𗳒𗀔𘓁𗑠𗖌𘆄")
LEXICALIZED_END_ENCLITIC_WHITELIST: set[str] = {
    "𗯨𘂤",  # 世間 (world, lexicalized INTESS)
    "𗩾𘂤",  # 甚、非常 (shin tu, lexicalized adverb)
    "𗭊𘆄",  # 等、等等 (la sogs)
}

# Clause-final / sentence-final / conjunction endings that only belong on curated or short lexicalized idioms:
#   𘃞 (lə¹ EXLAM "也"), 𘂆 (tsə¹ ALSO), 𗌭 (qu̱¹ COND "則/若")
CLAUSE_FINAL_MARKERS: set[str] = set("𘃞𘂆𗌭")
LEXICALIZED_CLAUSE_END_WHITELIST: set[str] = {
    "𘘣𗌭",  # zhe na (curated Tibetan-style question marker)
    "𘈒𘂆",  # gzhan yang (lexicalized "moreover/other")
    "𗤝𗦇𘃞",  # 應知 (shes par bya ba)
    "𘄩𗦇𘃞",  # 所觸 (reg bya)
    "𗋕𗍊𗌭",  # 如是則 (de lta bas na)
}

# Strict Leipzig / interlinear gloss tag pattern that should NEVER leak into dictionary definitions
# Catches both known tags and general uppercase grammatical abbreviations like -INE, -ALL, -PRF, -TIM, -NEC, -NE, -APPL, -CAUS, -NEG.EX, -NMLZ, -PL, REF-
LEIPZIG_GLOSS_LEAK_RE = re.compile(
    r"(?:(?:^|[\-\s\[=/（(])(?:PFV|PERF|PRF|IPFV|IRR|NEG(?:\.EX)?|DIR\d?|NMLZ|NMLS|CVB|CONV|SFP|QUOT|LOC|INE|ALL|GEN|ERG|AntiERG|AGT|PAT|DAT|INS|ABL|TOP|FOC|COP|AUX|DEM|REF|CAUS|TIM|NEC|NE|APPL|COM|ACCS|INDF|CISLOC|EXLAM|1SG|2SG|3SG|PL)(?:$|[\-\s\]=/:（()）)，,])|(?<=[\u4e00-\u9fff])-[A-Z]{2,}(?:\.[A-Z0-9]+)*)"
)

# Verse/footnote/colophon noise that marks a clause/line citation rather than a lexical entry
CLAUSE_NOISE_RE = re.compile(
    r"(?:第\s*\d+\s*[颂頌]|FN\s*\d+|殘訛|残讹|涉訛|涉讹|對譯[：:]|对译[：:]|^番言|^謂|^谓|^此為|^此为|虽在|雖在|恐殺我|恐杀我|如来之者|如來之者|此如言|有情皆之|諸之念|诸之念|字面义为|动词词根|動詞詞根|兩字均有|两字均有)"
)


def has_invalid_enclitic_boundary(word: str, curated: bool = False) -> bool:
    """Return True if `word` crosses a Tangut enclitic / clause boundary."""
    if curated:
        return False
    # 1. Strict 𗫂 (TOP ta¹) check: reject ALL non-whitelisted entries containing 𗫂
    if "𗫂" in word and word not in TA_TOP_PHONETIC_WHITELIST:
        return True
    # 2. Never start with an enclitic / case / discourse marker
    if word[0] in FORBIDDEN_START_ENCLITICS:
        return True
    # 3. Never start with 𘕿 (LOC) on long clause fragments (keep lexicalized 𘕿𗄈)
    if word.startswith("𘕿") and len(word) > 3:
        return True
    # 4. Never end with an enclitic / case / comitative / indefinite marker unless lexicalized
    if word[-1] in FORBIDDEN_END_ENCLITICS and word not in LEXICALIZED_END_ENCLITIC_WHITELIST:
        return True
    # 5. Never end with 𘝦𘃡 (ERG/INS compound enclitic attached to an NP, e.g. 𗅋𘓐𘝦𘃡)
    if word.endswith("𘝦𘃡") and len(word) >= 3:
        return True
    # 6. Reject clause-final SFP / CONJ phrases unless lexicalized
    if word[-1] in CLAUSE_FINAL_MARKERS and word not in LEXICALIZED_CLAUSE_END_WHITELIST:
        return True
    # 7. Reject trailing 𗖵 (REF/INS/ABL) on non-lexicalized phrases (keep 2-char lexicalized forms)
    if word.endswith("𗖵") and len(word) >= 3:
        return True
    return False


def is_clause_not_term(word: str, chinese: str, curated: bool = False) -> bool:
    """Reject whole clauses, verse lines, and sentence fragments masquerading as lexical terms."""
    if curated:
        return False
    if CLAUSE_NOISE_RE.search(chinese):
        return True
    # Long entries (>= 7 Tangut chars) must be genuine scripture/treatise titles or concise proper epithets,
    # NEVER multi-clause sentences or 7-syllable poetic lines with finite verbs/conjunctions.
    if len(word) >= 7:
        is_title = "《" in chinese or bool(
            re.search(r"(?:經|经|論|论|續|续|疏|記|记|教授|要門|要门|要集|儀軌|仪轨|修法|陀羅尼|陀罗尼|莊嚴|庄严)$", chinese)
        )
        if not is_title:
            if "，" in chinese or "," in chinese or " - " in chinese or " -" in chinese or "- " in chinese:
                return True
            if re.search(r"(?:也|令|及|亦|說|说|作|入|為|为|敬禮|敬礼|禮敬|礼敬|觀想|观想|持於|持于|具於|具于|是|之)$", chinese):
                return True
            if re.match(r"^(?:即|以|是|礼敬|禮敬|敬礼|敬禮|持于|持於|赞叹|讚歎)", chinese):
                return True
            if "𘓁" in word or "𗖵" in word or "𗍺𘐔" in word:
                return True
            if len(word) >= 8:
                return True
        else:
            if "，" in chinese or "," in chinese:
                return True
    # For 5-6 char entries with a comma, allow encyclopedic proper-noun appositives
    # (e.g. "毗達嘎拉辛哈，意譯「作慧獅子」，印度法師名" or "金剛空行母，吉祥喜金剛明妃之一"),
    # while rejecting multi-clause translations (e.g. "善依实出家，善依近竟为").
    if len(word) >= 5 and ("，" in chinese or "," in chinese):
        if "《" not in chinese:
            is_appositive = bool(re.search(r"[，,]\s*(?:意譯|意译|吉祥|印度|佛教|佛經|佛经|即|藏傳|藏传|西夏|天竺)", chinese))
            if not is_appositive:
                return True
    return False


# Lightweight Simplified -> Traditional normalization for gloss deduplication
S2T_MAP = str.maketrans(
    "萨来觉金刚须弥罗刹药叉紧楼叶护夺坏满蕴胜慧论属义圆净灭恼烦众门经语咒顶礼供养脱严功无圣观世音师国实真实名诸法界身虚空门续续诀导",
    "薩來覺金剛須彌羅剎藥叉緊樓葉護奪壞滿蘊勝慧論屬義圓淨滅惱煩眾門經語咒頂禮供養脫嚴功無聖觀世音師國實真實名諸法界身虛空門續續訣導",
)


def norm_zh_key(z: str) -> str:
    # Strip parenthetical notes and normalize simplified -> traditional for dedup
    base = re.sub(r"[（(][^）)]*[）)]", "", z)
    base = re.sub(r"[「」『』\s\-·・；;，,。:：]", "", base)
    return base.translate(S2T_MAP)


def is_clean_buddhist_gloss(word: str, gloss: str, tibetan: str, sanskrit: str) -> bool:
    if len(word) < 2 or len(word) > 10:
        return False
    if has_invalid_enclitic_boundary(word, curated=False):
        return False
    if not gloss or len(gloss) > 55:
        return False
    if GRAMMAR_NOISE_RE.match(gloss):
        return False
    if CLAUSE_NOISE_RE.search(gloss):
        return False
    # Reject glosses with internal grammatical hyphen codes like PFV:DIR- or -GEN or -INE or -CAUS or =PL
    if LEIPZIG_GLOSS_LEAK_RE.search(gloss):
        return False
    if "=" in gloss or "?" in gloss or "？" in gloss:
        return False
    # Reject if gloss itself contains Tangut chars or pure numbers/phonetics
    if TANGUT_CHAR_RE.search(gloss):
        return False
    if re.match(r"^[0-9a-zA-Z\.\-\s¹²⁰̱̣̃ŋśźńṭḍṇṣāīūṛḷṃḥˑɣχʁʔ]+$", gloss):
        # Allow if it's a recognized Sanskrit/Tibetan/English Buddhist term
        if not BUDDHIST_KW_RE.search(gloss):
            return False
    if gloss in SECULAR_STOP_GLOSSES:
        return False
    # Require explicit Buddhist signal (keyword in gloss, or Tibetan/Sanskrit parallel)
    if BUDDHIST_KW_RE.search(gloss) or tibetan or sanskrit:
        return True
    return False


def main() -> None:
    lib_dir = load_library_dir()
    char_map = load_char_readings()
    han_headwords = load_han_headwords(lib_dir)
    print(f"Loaded {len(char_map)} char readings, {len(han_headwords)} Han Xiaomang headwords.")

    # Master accumulator keyed by Tangut string
    entries: dict[str, dict[str, Any]] = {}

    def ensure_entry(w: str) -> dict[str, Any]:
        if w not in entries:
            gx, ghc = compute_readings(w, char_map)
            entries[w] = {
                "tangut": w,
                "gx": gx,
                "ghc": ghc,
                "chinese_counts": collections.Counter(),
                "literal": "",
                "tibetan": "",
                "sanskrit": "",
                "english": "",
                "style": "",
                "pairedWith": [],
                "category": "",
                "sources": collections.Counter(),
                "freq": 0,
                "inHanDict": w in han_headwords,
                "ma2022": False,
                "note": "",
                "example": None,
                "curated": False,
                "non_draft": False,
            }
        return entries[w]

    # 1. Seed curated entries first
    for item in CURATED_ENTRIES:
        w = item["tangut"]
        rec = ensure_entry(w)
        rec["curated"] = True
        rec["non_draft"] = True
        rec["chinese_counts"][item["chinese"]] += 100
        rec["literal"] = item.get("literal", "")
        rec["tibetan"] = item.get("tibetan", "")
        rec["sanskrit"] = item.get("sanskrit", "")
        rec["english"] = item.get("english", "")
        rec["style"] = item.get("style", "general")
        rec["pairedWith"] = list(item.get("pairedWith", []))
        raw_cat = item.get("category", "")
        combined_cur = f"{item['chinese']} {item.get('literal','')} {item.get('tibetan','')} {item.get('sanskrit','')} {item.get('note','')}"
        rec["category"] = classify_category(combined_cur) if raw_cat in ("", "prajna", "deity", "sangha", "cosmology") else LEGACY_CAT_MAP.get(raw_cat, classify_category(combined_cur))
        rec["ma2022"] = bool(item.get("ma2022", False))
        rec["note"] = item.get("note", "")
        for s in item.get("sources", []):
            rec["sources"][sanitize_source(s)] += 10
        rec["freq"] += 10

    # 1b. Mine top-level curated Tibetan-Tangut-Sanskrit-Chinese glossaries in Vyutpatti-Library
    # (a) namasamgiti_app2_4lang_glossary.md (204 4-language entries)
    nama_path = lib_dir / "namasamgiti_app2_4lang_glossary.md"
    if nama_path.exists():
        mined_nama = 0
        for ln in nama_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            if not ln.startswith("|"):
                continue
            cols = [c.strip().strip("`* ") for c in ln.strip("|").split("|")]
            if len(cols) < 6 or not cols[0].isdigit():
                continue
            txg_variants = [v.strip() for v in re.split(r"[/／、]", cols[1]) if v.strip()]
            tib_w = cols[3].strip("` ")
            zh_g = clean_gloss_text(cols[4])
            skt_i = cols[5].strip("* ")
            if not zh_g and not skt_i:
                continue
            for v_str in txg_variants:
                w = "".join(TANGUT_SPAN_RE.findall(v_str))
                if len(w) < 2 or len(w) > 10:
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 4
                rec["sources"]["《文殊真實名經》"] += 4
                if zh_g:
                    rec["chinese_counts"][zh_g] += 8
                if tib_w and not rec["tibetan"]:
                    rec["tibetan"] = tib_w
                if skt_i and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_i
                mined_nama += 1
        print(f"Mined {mined_nama} 4-language entries from namasamgiti_app2_4lang_glossary.md.")

    # (b) naro_six_yogas_tantric_glossary.md (104 tantric entries)
    naro_path = lib_dir / "naro_six_yogas_tantric_glossary.md"
    if naro_path.exists():
        mined_naro = 0
        for ln in naro_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            if not ln.startswith("|"):
                continue
            cols = [c.strip().strip("`* ") for c in ln.strip("|").split("|")]
            if len(cols) < 5 or cols[0] in ("西夏文", "---", ":---"):
                continue
            txg_variants = [v.strip() for v in re.split(r"[/／、]", cols[0]) if v.strip()]
            zh_g = clean_gloss_text(cols[2])
            tib_w = cols[3].strip("` ")
            skt_i = cols[4].strip("* ")
            note_s = cols[5].strip() if len(cols) > 5 else ""
            for v_str in txg_variants:
                w = "".join(TANGUT_SPAN_RE.findall(v_str))
                if len(w) < 2 or len(w) > 10:
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 4
                rec["sources"]["《捺囉六法・六法自體要門》"] += 4
                if zh_g:
                    rec["chinese_counts"][zh_g] += 8
                if tib_w and not rec["tibetan"]:
                    rec["tibetan"] = tib_w
                if skt_i and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_i
                if note_s and not rec["note"]:
                    rec["note"] = note_s[:140]
                mined_naro += 1
        print(f"Mined {mined_naro} tantric entries from naro_six_yogas_tantric_glossary.md.")

    # (c) xiazang_buddhist_glossary_ocr.json (1,056 Tibetan-Tangut Buddhist compounds)
    xz_path = lib_dir / "xiazang_buddhist_glossary_ocr.json"
    if xz_path.exists():
        mined_xz = 0
        try:
            xz = json.loads(xz_path.read_text(encoding="utf-8"))
            for item in xz.get("compounds", []):
                w = "".join(TANGUT_SPAN_RE.findall(str(item.get("tangut") or "")))
                if len(w) < 2 or len(w) > 6:
                    continue
                tib_w = str(item.get("wylie") or "").strip()
                zh_raw = str(item.get("zh") or item.get("raw_zh") or "").strip()
                # Strip editorial/OCR commentary notes appended after Chinese comma
                zh_raw = re.sub(r"[，,](?:[^，,]{0,4}(?:本義|本义|對譯|对译|原|按|見|见|參|参|同義|互注|即指|意指)).*$", "", zh_raw).strip()
                zh_g = clean_gloss_text(zh_raw)
                if not zh_g and not tib_w:
                    continue
                if zh_g and (len(zh_g) > 28 or GRAMMAR_NOISE_RE.match(zh_g) or zh_g in SECULAR_STOP_GLOSSES):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 3
                rec["sources"]["夏藏佛典對譯詞彙表"] += 3
                if zh_g and re.search(r"[\u4e00-\u9fff]", zh_g):
                    rec["chinese_counts"][zh_g] += 6
                if tib_w and not rec["tibetan"]:
                    rec["tibetan"] = tib_w[:80]
                mined_xz += 1
        except Exception as exc:
            print(f"Warning: failed reading xiazang glossary: {exc}")
        print(f"Mined {mined_xz} Tibetan-Tangut Buddhist compounds from xiazang_buddhist_glossary_ocr.json.")

    # 2. Mine gloss_cache.json (Buddhist corpora — supports V3 standalone & V4 clitic-attached tokens)
    gc_path = lib_dir / "gloss_cache.json"
    BUDDHIST_SRC_MARKERS = [
        "大鵬展翅", "五部法界", "華嚴經", "Инв.No.2821", "真實名經", "大般若",
        "俄藏15", "馬洲洋", "Zhouyang Ma", "捺囉六法", "居庸關", "Инв.No.6776",
        "令照體性", "八千頌", "功德寶集偈", "法華經", "守護大千", "Enbo Hu",
        "海龍王", "妙法蓮華心經", "Atis", "真歇清了", "西夏文初阶", "Tangut Primer",
        "西夏語語法導論", "大印", "德慧", "大乘要道",
    ]
    V4_STRIP_CLITICS = set("𗫂𗗙𗳒𗖵𘕿𘋩𗅁𘂤𗀔𗯴𗏣𘂆𘃞𗗂𘄢𗌭𘅍𘆄𗱕𗇋𘏚𗦇𗑠𗖌𘜔𗐱𘃡𗭪")
    GC_FORBIDDEN_END_CLITICS = set("𗑠𗖌𘜔𘆄𘅍𗦇𘃡𗐱")
    if gc_path.exists():
        gc = json.loads(gc_path.read_text(encoding="utf-8"))
        mined_gc = 0
        for _, v in gc.items():
            sd = v.get("sourceDoc", "")
            if not any(m in sd for m in BUDDHIST_SRC_MARKERS):
                continue
            is_verified_gc = str(v.get("status", "")).lower() in ("verified", "imported")
            clean_src = sanitize_source(sd)
            md = v.get("markdown", "")
            gla = glb = glc = ft = None
            for line in md.splitlines():
                s = line.strip()
                if s.startswith("\\gla "):
                    gla = s[5:].strip()
                elif s.startswith("\\glb "):
                    glb = s[5:].strip()
                elif s.startswith("\\glc "):
                    glc = s[5:].strip()
                elif s.startswith("\\ft "):
                    ft = s[4:].strip()
                elif s.startswith("```") and gla and glc:
                    a_toks = gla.split()
                    if "[" in glc and "]" in glc:
                        c_toks = re.findall(r"\[[^\]]*\]|\S+", glc)
                    else:
                        c_toks = glc.split()
                    if len(a_toks) == len(c_toks):
                        for at, ct_raw in zip(a_toks, c_toks):
                            # Strip V4 attached enclitics (=TOP, =OBJ, =ERG, =INS, =LOC, =GEN, =PL, =FOC) cleanly
                            # Also handles 2-char tokens like 𘉍=𗫂 (light=TOP) -> drops to 1-char 𘉍 and is skipped!
                            ct_core = ct_raw
                            clean_w = "".join(TANGUT_SPAN_RE.findall(at))
                            # First strip 2-char ERG/INS enclitic 𘝦𘃡 before single-char clitic stripping
                            if clean_w.endswith("𘝦𘃡") and len(clean_w) >= 4:
                                clean_w = clean_w[:-2]
                                if "=" in ct_core:
                                    ct_core = ct_core.split("=")[0]
                            if "=" in ct_core and len(clean_w) >= 2:
                                parts_c = ct_core.split("=")
                                ct_core = parts_c[0]
                                n_drop = len(parts_c) - 1
                                while n_drop > 0 and len(clean_w) >= 2 and clean_w[-1] in V4_STRIP_CLITICS:
                                    clean_w = clean_w[:-1]
                                    n_drop -= 1
                            # Also strip hyphenated case/enclitic suffix like 明點-INE / 寂滅-ALL / 頂禮-TIM / 說法-NEC
                            if "-" in ct_core and LEIPZIG_GLOSS_LEAK_RE.search(ct_core) and len(clean_w) >= 2:
                                parts_h = ct_core.split("-")
                                if len(parts_h) >= 2 and clean_w[-1] in V4_STRIP_CLITICS:
                                    ct_core = parts_h[0]
                                    clean_w = clean_w[:-1]
                            # Do NOT mint new lexical entries from gloss_cache with unstripped plural/comitative/indefinite/modal clitics
                            if len(clean_w) >= 2 and clean_w[-1] in GC_FORBIDDEN_END_CLITICS and clean_w not in entries:
                                continue
                            if len(clean_w) < 2 or len(clean_w) > 10:
                                continue
                            tib_m = WYLIE_HINT_RE.search(ct_core) or TIBETAN_RE.search(ct_core)
                            skt_m = SANSKRIT_HINT_RE.search(ct_core)
                            tib_str = tib_m.group(0).strip() if tib_m else ""
                            skt_str = skt_m.group(0).strip() if skt_m else ""
                            ct = clean_gloss_text(ct_core)
                            if not is_clean_buddhist_gloss(clean_w, ct, tib_str, skt_str):
                                continue
                            rec = ensure_entry(clean_w)
                            if is_verified_gc:
                                rec["non_draft"] = True
                            rec["freq"] += 1
                            rec["sources"][clean_src] += 1
                            if re.search(r"[\u4e00-\u9fff]", ct):
                                rec["chinese_counts"][ct] += 1
                            else:
                                if not rec["english"] and len(ct) <= 45:
                                    rec["english"] = ct
                                if skt_str and not rec["sanskrit"]:
                                    rec["sanskrit"] = skt_str
                            if tib_str and not rec["tibetan"]:
                                rec["tibetan"] = tib_str
                            if skt_str and not rec["sanskrit"]:
                                rec["sanskrit"] = skt_str
                            if rec["example"] is None and ft and len(gla) <= 90:
                                if "OCR 預標註草稿" not in ft and "[?]" not in gla:
                                    rec["example"] = {
                                        "tangut": gla.replace(" ", "")[:60],
                                        "chinese": ft[:110],
                                        "source": clean_src,
                                    }
                            mined_gc += 1
                    gla = glb = glc = ft = None
        print(f"Mined {mined_gc} Buddhist token attestations from gloss_cache.json.")

    # 3. Mine ALL Buddhist & Tangut philology Reader documents (documents/*/bilingual.md)
    #    Supports BOTH forward Tangut(Chinese), reverse Chinese(Tangut), AND Markdown tables!
    doc_dir = lib_dir / "documents"
    SKIP_SECULAR_DOCS = {"docx-shierguo", "pdf-ba-zhang-enfu-2025-shierguo", "pdf-leilin-quanwen-luwen", "pdf-phd-gao-2025-lunyu"}
    mined_docs = 0
    if doc_dir.exists():
        for doc_path in sorted(doc_dir.iterdir()):
            if not doc_path.is_dir():
                continue
            did = doc_path.name
            if did.startswith("dw-") or did in SKIP_SECULAR_DOCS:
                continue
            fp = doc_path / "bilingual.md"
            if not fp.exists():
                continue
            clean_src = sanitize_source(did)
            txt = fp.read_text(encoding="utf-8", errors="ignore")
            if not TANGUT_CHAR_RE.search(txt):
                continue

            # 3a. Forward pattern: Tangut (gloss)
            for m in PAIR_RE.finditer(txt):
                w = m.group(1)
                raw_g = m.group(2).strip()
                if any(bad in raw_g for bad in ("CMap", "損毀", "见上", "见下", "同上", "見上", "見下", "頁", "页")):
                    continue
                if re.match(r"^[0-9\.\-,\s:：]+$", raw_g):
                    continue
                ctx = txt[m.end() : m.end() + 60]
                tib_m = WYLIE_HINT_RE.search(raw_g) or WYLIE_HINT_RE.search(ctx)
                skt_m = SANSKRIT_HINT_RE.search(raw_g) or SANSKRIT_HINT_RE.search(ctx)
                tib_str = tib_m.group(0).strip() if tib_m else ""
                skt_str = skt_m.group(0).strip() if skt_m else ""
                g_clean = clean_gloss_text(raw_g)
                if len(g_clean) > 28:
                    first_part = re.split(r"[，,。；;]", g_clean)[0].strip()
                    if len(first_part) >= 2:
                        g_clean = first_part
                if not is_clean_buddhist_gloss(w, g_clean, tib_str, skt_str):
                    continue
                if not re.search(r"[\u4e00-\u9fff]", g_clean) and not BUDDHIST_KW_RE.search(g_clean):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 1
                rec["sources"][clean_src] += 1
                if re.search(r"[\u4e00-\u9fff]", g_clean):
                    rec["chinese_counts"][g_clean] += 1
                elif not rec["english"]:
                    rec["english"] = g_clean
                if tib_str and not rec["tibetan"]:
                    rec["tibetan"] = tib_str
                if skt_str and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_str
                mined_docs += 1

            # 3b. Reverse pattern: Chinese / 「Chinese」 / 《Title》 (Tangut [, Tibetan/Sanskrit])
            for m in REV_PAIR_RE.finditer(txt):
                raw_zh = m.group(1).strip()
                w = m.group(2).strip()
                extra = (m.group(3) or "").strip()
                g_clean = clean_gloss_text(raw_zh)
                # Strip leading non-term Chinese glue words like "即", "的", "为", "称", "谓", "曰", "作", "译"
                g_clean = re.sub(r"^(?:所謂|所谓|即為|即为|稱為|称为|譯作|译作|譯為|译为|作|謂|谓|為|为|即|的|之|其|此|該|该|與|与|及|或)", "", g_clean).strip()
                if len(g_clean) < 2 or len(g_clean) > 16:
                    continue
                ctx = extra + " " + txt[m.end() : m.end() + 50]
                tib_m = WYLIE_HINT_RE.search(ctx)
                skt_m = SANSKRIT_HINT_RE.search(ctx)
                tib_str = tib_m.group(0).strip() if tib_m else ""
                skt_str = skt_m.group(0).strip() if skt_m else ""
                if not is_clean_buddhist_gloss(w, g_clean, tib_str, skt_str):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 1
                rec["sources"][clean_src] += 1
                rec["chinese_counts"][g_clean] += 2
                if tib_str and not rec["tibetan"]:
                    rec["tibetan"] = tib_str
                if skt_str and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_str
                mined_docs += 1
    print(f"Mined {mined_docs} inline Buddhist attestations (forward + reverse) across all reader documents.")

    # 4. Mine grammar_kb.json Buddhist lexicon & syntax rules (reads `rule` + `title` + `summary`, forward + reverse)
    gkb_path = lib_dir / "grammar_kb.json"
    if gkb_path.exists():
        gkb = json.loads(gkb_path.read_text(encoding="utf-8"))
        mined_gkb = 0
        for r in gkb.get("rules", []):
            title = str(r.get("title") or "")
            body = str(r.get("rule") or "")
            summary = str(r.get("summary") or "")
            src_raw = str(r.get("source") or r.get("sourceId") or "")
            blob = f"{title} {body} {summary}"
            if not TANGUT_CHAR_RE.search(blob):
                continue
            for m in PAIR_RE.finditer(blob):
                w = m.group(1)
                raw_g = m.group(2).strip()
                ctx = raw_g + " " + blob[m.end() : m.end() + 55]
                tib_m = WYLIE_HINT_RE.search(ctx)
                skt_m = SANSKRIT_HINT_RE.search(ctx)
                tib_str = tib_m.group(0).strip() if tib_m else ""
                skt_str = skt_m.group(0).strip() if skt_m else ""
                g_clean = clean_gloss_text(raw_g)
                if len(g_clean) > 28:
                    g_clean = re.split(r"[，,。；;]", g_clean)[0].strip()
                if not is_clean_buddhist_gloss(w, g_clean, tib_str, skt_str):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 2
                rec["sources"][sanitize_source(src_raw)] += 1
                if re.search(r"[\u4e00-\u9fff]", g_clean):
                    rec["chinese_counts"][g_clean] += 2
                if tib_str and not rec["tibetan"]:
                    rec["tibetan"] = tib_str
                if skt_str and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_str
                mined_gkb += 1
            for m in REV_PAIR_RE.finditer(blob):
                raw_zh = m.group(1).strip()
                w = m.group(2).strip()
                extra = (m.group(3) or "").strip()
                g_clean = clean_gloss_text(raw_zh)
                g_clean = re.sub(r"^(?:所謂|所谓|即為|即为|稱為|称为|譯作|译作|譯為|译为|作|謂|谓|為|为|即|的|之|其|此|該|该|與|与|及|或)", "", g_clean).strip()
                if len(g_clean) < 2 or len(g_clean) > 16:
                    continue
                ctx = extra + " " + blob[m.end() : m.end() + 50]
                tib_m = WYLIE_HINT_RE.search(ctx)
                skt_m = SANSKRIT_HINT_RE.search(ctx)
                tib_str = tib_m.group(0).strip() if tib_m else ""
                skt_str = skt_m.group(0).strip() if skt_m else ""
                if not is_clean_buddhist_gloss(w, g_clean, tib_str, skt_str):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 2
                rec["sources"][sanitize_source(src_raw)] += 1
                rec["chinese_counts"][g_clean] += 2
                if tib_str and not rec["tibetan"]:
                    rec["tibetan"] = tib_str
                if skt_str and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_str
                mined_gkb += 1
            for m in ARROW_ZH_TXG_RE.finditer(blob):
                g_clean = clean_gloss_text(m.group(1))
                w = m.group(2).strip()
                extra = (m.group(3) or "").strip()
                tib_m = WYLIE_HINT_RE.search(extra)
                skt_m = SANSKRIT_HINT_RE.search(extra)
                tib_str = tib_m.group(0).strip() if tib_m else ""
                skt_str = skt_m.group(0).strip() if skt_m else ""
                if not is_clean_buddhist_gloss(w, g_clean, tib_str, skt_str):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 2
                rec["sources"][sanitize_source(src_raw)] += 1
                rec["chinese_counts"][g_clean] += 2
                if tib_str and not rec["tibetan"]:
                    rec["tibetan"] = tib_str
                if skt_str and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_str
                mined_gkb += 1
            for m in ARROW_TXG_ZH_RE.finditer(blob):
                w = m.group(1).strip()
                rhs = m.group(2).strip()
                tib_m = WYLIE_HINT_RE.search(rhs)
                skt_m = SANSKRIT_HINT_RE.search(rhs)
                tib_str = tib_m.group(0).strip() if tib_m else ""
                skt_str = skt_m.group(0).strip() if skt_m else ""
                zh_m = re.search(r"[（(]([\u4e00-\u9fff／/・、]{2,18})[）)]", rhs)
                g_clean = clean_gloss_text(zh_m.group(1) if zh_m else rhs)
                if len(g_clean) > 22:
                    g_clean = re.split(r"[，,。；;]", g_clean)[0].strip()
                if not is_clean_buddhist_gloss(w, g_clean, tib_str, skt_str):
                    continue
                rec = ensure_entry(w)
                rec["non_draft"] = True
                rec["freq"] += 2
                rec["sources"][sanitize_source(src_raw)] += 1
                if re.search(r"[\u4e00-\u9fff]", g_clean):
                    rec["chinese_counts"][g_clean] += 2
                if tib_str and not rec["tibetan"]:
                    rec["tibetan"] = tib_str
                if skt_str and not rec["sanskrit"]:
                    rec["sanskrit"] = skt_str
                mined_gkb += 1
        print(f"Mined {mined_gkb} Buddhist term attestations from grammar_kb.json.")

    # 5. Finalize, filter, deduplicate, and sort entries
    final_entries: list[dict[str, Any]] = []
    for w, rec in entries.items():
        # Must have a meaningful Chinese or English gloss
        if rec["curated"]:
            # Preserve hand-curated Chinese definition cleanly without noisy mined fragments
            chinese = rec["chinese_counts"].most_common(1)[0][0]
        else:
            top_zh = [k for k, _ in rec["chinese_counts"].most_common(4)]
            zh_clean_list: list[str] = []
            seen_norm: set[str] = set()
            for z in top_zh:
                z2 = z.strip()
                if not z2 or len(z2) > 40:
                    continue
                key_norm = norm_zh_key(z2)
                if not key_norm or key_norm in seen_norm:
                    continue
                seen_norm.add(key_norm)
                zh_clean_list.append(z2)
                if len(zh_clean_list) >= 3:
                    break
            chinese = "；".join(zh_clean_list)
        if not chinese and not rec["english"]:
            continue

        # Quality gate for non-curated entries
        if not rec["curated"]:
            # 1. Must have a non-empty Chinese definition (prevents empty zh="" ghosts)
            if not chinese:
                continue
            # 2. Strict Tangut enclitic boundary guard (𗫂 TOP, 𗗙 OBJ, 𘂤/𘋩 LOC, 𗳒 INS, 𗀔 FOC, etc.)
            if has_invalid_enclitic_boundary(w, curated=False):
                continue
            # 3. Reject gloss leaks (-INE, -CAUS, -NEG.EX, etc.) and whole-clause/verse fragments
            if LEIPZIG_GLOSS_LEAK_RE.search(chinese):
                continue
            if is_clause_not_term(w, chinese, curated=False):
                continue
            # 4. Reject unverified single-occurrence AI-draft gloss_cache tokens that are not in Han Xiaomang's dictionary
            if not rec["non_draft"] and rec["freq"] < 2 and not rec["inHanDict"]:
                continue
            # Skip overly long phrases (> 6 chars) unless attested >=2 times or a scripture title or Tibetan-aligned
            if len(w) > 6 and rec["freq"] < 2 and "《" not in chinese and not rec["tibetan"]:
                continue
            # Skip single-occurrence very noisy glosses that contain stray punctuation/digits
            if rec["freq"] < 2 and re.search(r"[0-9]{2,}|參見|参见|第\d|注\d|頁|页", chinese):
                continue
            # Must contain at least one Buddhist keyword OR verified Tibetan/Sanskrit parallel
            combined = f"{chinese} {rec['english']} {rec['tibetan']} {rec['sanskrit']}"
            if not BUDDHIST_KW_RE.search(combined) and not rec["tibetan"] and not rec["sanskrit"]:
                continue

        # Finalize category & style (strictly mapped to the 9 clean scholarly categories)
        combined_all = f"{chinese} {rec['literal']} {rec['tibetan']} {rec['sanskrit']} {rec['english']} {rec['note']}"
        raw_cat = rec["category"] or classify_category(combined_all)
        category = LEGACY_CAT_MAP.get(raw_cat, classify_category(combined_all))
        style = rec["style"] or detect_style(w, combined_all, rec["tibetan"], rec["sanskrit"])

        # Top 4 sanitized neutral historical text sources
        src_list = [sanitize_source(s) for s, _ in rec["sources"].most_common(4)]
        src_list = list(dict.fromkeys(src_list))

        entry_obj: dict[str, Any] = {
            "t": w,  # tangut
            "gx": rec["gx"],
            "ghc": rec["ghc"],
            "zh": chinese,
            "cat": category,
            "st": style,
            "src": src_list,
            "freq": rec["freq"],
        }
        if rec["literal"]:
            entry_obj["lit"] = rec["literal"]
        if rec["tibetan"]:
            entry_obj["tib"] = rec["tibetan"]
        if rec["sanskrit"]:
            entry_obj["skt"] = rec["sanskrit"]
        if rec["english"]:
            entry_obj["en"] = rec["english"]
        if rec["pairedWith"]:
            entry_obj["pair"] = rec["pairedWith"]
        if rec["note"]:
            entry_obj["note"] = rec["note"]
        if rec["example"]:
            entry_obj["ex"] = rec["example"]

        final_entries.append(entry_obj)

    # Sort: bilingual-pair flagship entries first, then curated/high-freq, then shorter compounds
    final_entries.sort(
        key=lambda e: (
            0 if e["st"] == "bilingual-pair" else (1 if e["freq"] >= 10 else 2),
            -e["freq"],
            len(e["t"]),
            e["t"],
        )
    )

    # Stats summary
    cat_counts = collections.Counter(e["cat"] for e in final_entries)
    style_counts = collections.Counter(e["st"] for e in final_entries)
    tib_count = sum(1 for e in final_entries if e.get("tib"))
    skt_count = sum(1 for e in final_entries if e.get("skt"))

    payload = {
        "version": "2.0.0",
        "title": "西夏語佛教詞彙庫",
        "titleEn": "Tangut Buddhist Lexicon",
        "totalEntries": len(final_entries),
        "withTibetan": tib_count,
        "withSanskrit": skt_count,
        "categories": dict(cat_counts),
        "styles": dict(style_counts),
        "entries": final_entries,
    }

    out_paths = [
        REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_buddhist_lexicon.json",
    ]
    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"Wrote {p} ({p.stat().st_size / 1024:.1f} KB)")

    print("\n=== 《西夏語佛教詞彙庫》 Summary ===")
    print(f"Total entries       : {len(final_entries)}")
    print(f"With Tibetan Wylie  : {tib_count}")
    print(f"With Sanskrit IAST  : {skt_count}")
    print(f"Categories          : {dict(cat_counts)}")
    print(f"Styles              : {dict(style_counts)}")


if __name__ == "__main__":
    main()

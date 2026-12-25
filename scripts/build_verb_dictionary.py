#!/usr/bin/env python3
"""
Build the multi-dimensional 《西夏語動詞詞典》 (Tangut Verb Dictionary) dataset.

Covers volitionality (Autonomous vs. Heteronomous), transitivity & valency,
morphological stem-alternation classes, syntactic case frames, directional
prefixes, person agreement, and derivational pairs.
"""

from __future__ import annotations

import collections
import gzip
import json
import os
import re
import sqlite3
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
TANGUT_CH = re.compile(r"[\U00017000-\U000187FF\U00018D00-\U00018D7F]")

# Functional particles / prefixes / suffixes / pronouns / case markers to EXCLUDE from verb headwords
NON_VERB_PARTICLES = {
    "𗫂", "𗞞", "𘙌", "𗳒", "𗋚", "𗌭", "𘂆", "𘉞", "𘆄", "𗱢", "𗗙", "𗕥", "𘕿", "𘋩",
    "𗅁", "𘂤", "𗅋", "𗷝", "𘖑", "𗃞", "𗧓", "𗐱", "𗈪", "𗭊", "𘀆", "𘊐", "𘘯", "𗏺",
    "𘗐", "𗌽", "𘙇", "𗖵", "𗑠", "𗀔", "𗯴", "𗏣", "𗅉", "𗸒", "𗗂", "𗾥", "𗄢", "𘄢",
    "𗇋", "𘏚", "𘌽", "𗋕", "𗣜", "𗤧", "𗉘", "𗳱", "𘝵", "𗭪", "𘝨",
    "𘅍", "𗓱", "𘎤", "𘓁", "𘔼", "𗰣", "𗱕", "𗄑", "𗄊", "𘝦", "𗢳", "𘓐", "𘓱", "𗹙",
    "𗤶", "𘛽", "𗯨", "𗂧", "𘟙", "𗨁", "𘘚", "𗴺", "𗡸", "𗸱", "𘑗", "𗹦", "𘓺", "𗾔",
    "𗼑", "𗜐", "𘈩", "𗍫", "𘕕", "𗥃", "𗏁", "𗒹", "𘉋", "𗢭", "𗰭", "𗊝", "𗡞", "𗕑",
    "𗈐", "𗿣", "𗢛", "𗳌", "𗋻", "𘈐", "𗰗", "𘏞", "𘛛", "𗹬", "𘋢", "𗦻", "𗣃",
    "𗧘", "𗎫", "𗐯", "𗵘", "𗙏", "𘍦", "𗪺", "𗀀", "𗵃", "𗏨", "𗱪", "𗁸", "𗄭", "𗜓",
    "𘍞", "𗓽", "𗠝", "𗷭", "𗡝", "𘀺", "𗅾", "𗣩", "𗣧", "𗫔", "𗡪", "𗿳", "𗍊", "𗜶",
    "𘜶", "𗠁", "𗩾", "𗣼", "𗩴", "𗮀", "𘟛", "𗠱", "𗎘", "𗵽", "𗤓", "𘂧", "𗇂", "𘇂",
    "𘘦", "𗫸", "𗡶", "𗄊", "𗄑", "𗰣", "𗱕", "𗦫", "𗍊", "𗿣", "𘏸", "𗵐", "𗹠", "𗢼",
}

DIR_PREFIXES = {
    "𗈪": "𗈪 UP(DIR1)",
    "𗭊": "𗭊 UP(DIR2/OPT/CONT)",
    "𗱢": "𗱢 DOWN(DIR1)",
    "𘀆": "𘀆 DOWN(DIR2/OPT)",
    "𘙌": "𘙌 IN(DIR1)",
    "𘊐": "𘊐 IN(DIR2/OPT)",
    "𗋚": "𗋚 OUT(DIR1)",
    "𘘯": "𘘯 OUT(DIR2/OPT)",
    "𗞞": "𗞞 TOW(DIR1)",
    "𘗐": "𘗐 TOW(DIR2/OPT)",
    "𘙇": "𘙇 AWAY(DIR1)",
    "𗏺": "𗏺 AWAY(DIR2/OPT)",
    "𗌽": "𗌽 AUTOB(DIR1)",
}
AGR_SUFFIXES = {
    "𗧓": "-𗧓 1SG",
    "𘉞": "-𘉞 2SG",
    "𗐱": "-𗐱 1/2PL",
    "𘂆": "-𘂆 2DU",
}
NEG_PREFIXES = {
    "𗅋": "𗅋 NEG.IPFV",
    "𗷝": "𗷝 NEG.PFV",
    "𘖑": "𘖑 PROH",
}



def load_library_dir() -> Path:
    env_dir = os.environ.get("VYUTPATTI_DATA_DIR")
    if env_dir and Path(env_dir).exists():
        return Path(env_dir)
    cfg = REPO_ROOT / ".vyutpatti_data_dir.json"
    if cfg.exists():
        d = Path(json.loads(cfg.read_text(encoding="utf-8")).get("dataDir", ""))
        if d.exists():
            return d
    raise RuntimeError("Cannot locate Vyutpatti-Library directory.")


# ---------------------------------------------------------------------------
# Gold Philologically Curated Core Verbs (All Stem-Alternating Strong Verbs,
# Voicing/Tense-Vowel Pairs, and Core High-Frequency Tangut Verbs)
# ---------------------------------------------------------------------------
# Fields:
#   a: Stem A (or primary verb char)
#   b: Stem B (optional)
#   zh: Chinese meaning
#   en: English meaning
#   vol: 'autonomous' | 'heteronomous' | 'both'
#   tr: 'vt' | 'vi' | 'vdt' | 'vi/vt' | 'aux'
#   cls: 'class1' | 'class2' | 'class3' | 'class4' | 'class5' | 'voicing' | 'tense_vowel' | 'invariant'
#   trigger: Stem B trigger description
#   frame: Case frame ID: 'ERG-ABS/AntiERG' | 'ERG/ABS-DAT-ABS' | 'EXP-ABS/AntiERG' | 'ABS' | 'ABS-LOC/ALL' | 'ABS-COM' | 'CAUS/APPL' | 'COP/EQU'
#   frameDetail: Exact syntactic alignment note
#   agr: Person agreement note
#   tib: Classical Tibetan parallel verb(s)
#   deriv: Paired derivational verb (voicing/tense-vowel/volitional twin) + relation
#   note: Detailed philological analysis from KB
#   dirs: Recommended / canonical directional prefixes
CURATED_VERBS: list[dict[str, Any]] = [
    # ==================== CLASS I (A: -i/-e → B: -o; Person 1SG/2SG→3) ====================
    {
        "a": "𗟻", "b": "𗠔", "zh": "使役；派遣；令（使動助動詞 CAUS）", "en": "cause, make, send (CAUS)",
        "vol": "autonomous", "tr": "aux", "cls": "class1",
        "trigger": "1SG/2SG→3 或反身賓語取 B 幹 𗠔",
        "frame": "CAUS/APPL",
        "frameDetail": "A(ERG 𘝦𘃡 / ABS) + Causee(AntiERG/DAT 𗗙 或 ABS) + V + 𗟻/𗠔（增價使動；可將非自主動詞轉為自主使動）",
        "agr": "極高頻槽位 +1 助動詞：1SG→3 作 𗠔𗧓、2SG→3 作 𗠔𘉞、1/2PL→3 仍用 A 幹 𗟻𗐱",
        "tib": "bcug / 'jug par byed (使動助動詞)",
        "note": "西夏語最具能產性的使動助動詞（Class I 典型代表詞）。位於主動詞之後，將一價不及物增價為及物、或將非自主動詞使動化。",
    },
    {
        "a": "𗓁", "b": "𗔘", "zh": "聽見；聽聞（非意願感知）", "en": "hear (non-volitional / involuntary)",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗔘 (mjo¹)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS，藏譯偶作 ERG 𘝦𘃡) + STIMULUS(ABS 或 𗗙) + 𗓁/𗔘；多不直接用禁止式 𘖑-",
        "agr": "1SG→3 𗔘𗧓（我聽見了）、2SG→3 𗔘𘉞；對立於意願性「傾聽」𘕎/𗨉",
        "tib": "thos (ཐོས，非自主「聽見」)",
        "deriv": {"ch": "𘕎", "rel": "意願性對立（自主「傾聽」𘕎/𗨉 ↔ 藏 nyan）"},
        "note": "𗓁/𗔘 屬及物非自主動詞（Transitive Heteronomous），精確對應藏語 ཐོས（thos，非意願聽到），與自主傾聽 𘕎/𗨉（nyan）形成嚴格意願性對立。",
    },
    {
        "a": "𘃡", "b": "𗣬", "zh": "做；為；作（兼輕動詞 LV 與施用助動詞 APPL）", "en": "do, make, act (also LV / APPL)",
        "vol": "autonomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 或反身賓語取 B 幹 𗣬 (wjo¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "一般及物：ERG(𘝦𘃡)/ABS + ABS/AntiERG(𗗙)；作施用助動詞 APPL（尤 𘙇𗋚𘃡）時將受惠/受損者提升為帶 𗗙 之核心賓語；雙賓語結構常見",
        "agr": "輕動詞複合詞中由 𘃡/𗣬 承載人稱交替與一致後綴（如 V-𗣬𗧓）",
        "tib": "byed / byas (བྱེད，自主「作」)",
        "note": "西夏語最高頻核心動詞之一（Class I 核心動詞）。兼作實義及物動詞、輕動詞（LV）、形容詞使動化及施用助動詞（APPL），亦為作格後綴 𘝦𘃡 之語法化來源。",
    },
    {
        "a": "𗡅", "b": "𗠈", "zh": "吃；食；受用", "en": "eat, consume",
        "vol": "autonomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗠈 (dzjo¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG(𘝦𘃡，可選)/ABS + Theme(ABS) + 𗡅/𗠈；接受命令式 DIR1 與禁止式 𘖑-",
        "agr": "1SG→3 𗠈𗧓、2SG→3 𗠈𘉞、3→3 𗡅",
        "tib": "za / zos (ཟ，自主「吃」)",
        "note": "典型及物自主動詞（Transitive Autonomous），亦構成藏式佛教詞「食香」𗡎𗡅（乾闥婆 dri za）。",
    },
    {
        "a": "𗿷", "b": "𗲉", "zh": "領有；具有；存在", "en": "possess, hold, exist",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗲉 (dźjo²)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "Possessor(ABS / LOC) + Possessee(ABS) + 𗿷/𗲉（狀態領有動詞，無須作格標記）",
        "agr": "兼跨 Class I / ej→o 詞幹交替類",
        "tib": "ldan / mnga' (ལྡན，非自主「具足」)",
    },
    {
        "a": "𘙣", "b": "𗠟", "zh": "殺；屠殺", "en": "kill, slaughter",
        "vol": "autonomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗠟 (śjo̱¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG(𘝦𘃡)/ABS + PAT(有生受事常標 AntiERG 𗗙) + 𘙣/𗠟；OSV 被動語序中施事常標 𘝦𘃡",
        "agr": "標準高及物性自主動詞，1SG/2SG→3 觸發 B 幹",
        "tib": "gsod / bsad (གསོད，自主「殺」)",
    },
    {
        "a": "𘘭", "b": "𗸌", "zh": "知道；知曉；認識", "en": "know, be aware of",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗸌 (wjọ²)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Content/Object(ABS 或從句) + 𘘭/𗸌（認知狀態動詞）",
        "agr": "1SG/2SG→3 觸發 B 幹 𗸌",
        "tib": "shes (ཤེས，非自主「知」)",
    },
    {
        "a": "𗠦", "b": "𗅼", "zh": "餵養；使飲；飼", "en": "feed, give to drink/eat (CAUS)",
        "vol": "autonomous", "tr": "vdt", "cls": "tense_vowel",
        "trigger": "1SG/2SG→3 取 B 幹 𗅼 (tjọ¹)；同時為 𗠰「飲」之緊元音增價使動配對",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Recipient(𗗙 DAT) + Food/Drink(ABS) + 𗠦/𗅼（次位格雙賓構式）",
        "agr": "兼具緊元音增價派生（§45）與 Class I 人稱詞幹交替",
        "tib": "ster / blud (自主使飲/餵)",
        "deriv": {"ch": "𗠰", "rel": "緊元音增價（基詞鬆元音 𗠰 thji¹「飲」→ 緊元音 𗠦 tjị¹「使飲/餵」）"},
    },
    {
        "a": "𘐏", "b": "𘎥", "zh": "放置；安放；設置", "en": "put, place, set down",
        "vol": "autonomous", "tr": "vdt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𘎥 (tjọ¹)",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Theme(ABS) + Goal(LOC 𘕿/𘋩/𗅁) + 𘐏/𘎥",
        "agr": "1SG/2SG→3 觸發 B 幹 𘎥",
        "tib": "'jog / bzhag (འཇོག，自主「置」)",
    },
    {
        "a": "𘜘", "b": "𗵲", "zh": "獲得；得到；獲致", "en": "obtain, get, receive",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗵲 (rjor¹)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP/Recipient(ABS) + Theme(ABS) (+ Source 𘋩/𘜘 ABL) + 𘜘/𗵲（亦虛化為從格助詞 ABL）",
        "agr": "佛典極高頻非自主獲得動詞（對應藏語 thob）；另有上聲詞幹對 𗟧/𗵗",
        "tib": "thob (ཐོབ，非自主「獲得」)",
        "note": "佛教文獻中標註「獲得果位／成就／功德」最常見之及物非自主動詞（常標 .NVOL），同時在語法上兼作從格後置詞 ABL。",
    },
    {
        "a": "𗟧", "b": "𗵗", "zh": "獲得；得（上聲變體對）", "en": "obtain, get (rising-tone doublet)",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗵗 (rjor²)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Theme(ABS) + 𗟧/𗵗",
        "agr": "與平聲對 𘜘/𗵲 構成聲調異體對（Class I）",
        "tib": "thob (ཐོབ，非自主「獲得」)",
    },
    {
        "a": "𘆨", "b": "𘊢", "zh": "停留；留存；居住", "en": "stay, remain, leave behind",
        "vol": "both", "tr": "vi/vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𘊢 (tjo²)",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "不及物「停留」：ABS + LOC(𘕿/𘋩)；及物「遺留」：ERG/ABS + ABS",
        "agr": "及物「留存」1SG/2SG→3 觸發 B 幹 𘊢",
        "tib": "sdod / 'jog",
    },
    {
        "a": "𗔢", "b": "𗑧", "zh": "釀造；釀（酒）", "en": "brew, ferment",
        "vol": "autonomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗑧 (tjọ¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG(可選)/ABS + Theme(ABS) + 𗔢/𗑧",
        "agr": "Class I 自主及物動詞",
    },
    {
        "a": "𘇒", "b": "𘇓", "zh": "珍視；愛惜；憐愛", "en": "cherish, value, love",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𘇓 (wjor¹)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Object(ABS / AntiERG 𗗙) + 𘇒/𘇓（心理情感動詞）",
        "agr": "Class I 心理經歷動詞",
        "tib": "gces / brtse",
    },
    {
        "a": "𗎍", "b": "𗇳", "zh": "憎恨；怨恨", "en": "hate, resent",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗇳 (khio¹)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Target(AntiERG 𗗙 / ABS) + 𗎍/𗇳",
        "agr": "另有不送氣上聲對 𗎃/𗇣",
        "tib": "sdang (སྡང，非自主「瞋恚」)",
    },
    {
        "a": "𗎃", "b": "𗇣", "zh": "憎恨；嫌惡（不送氣上聲對）", "en": "hate, loathe (unaspirated doublet)",
        "vol": "heteronomous", "tr": "vt", "cls": "class1",
        "trigger": "1SG/2SG→3 取 B 幹 𗇣 (kio²)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Target(AntiERG 𗗙 / ABS) + 𗎃/𗇣",
        "agr": "Class I (A-ie / B-io)",
        "tib": "sdang (སྡང)",
    },

    # ==================== CLASS II (A: -ju → B: -jo; Person 1SG/2SG→3) ====================
    {
        "a": "𗚜", "b": "𗟘", "zh": "燃燒；焚燒", "en": "burn, kindle",
        "vol": "both", "tr": "vi/vt", "cls": "class2",
        "trigger": "及物「焚燒」1SG/2SG→3 取 B 幹 𗟘",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "自動燃燒(非自主 vi)：ABS；他動焚燒(自主 vt)：ERG/ABS + ABS",
        "agr": "Class II (A-ju / B-jo)",
        "tib": "'bar (vi 非自主) / sreg (vt 自主)",
    },
    {
        "a": "𗔠", "b": "𗓬", "zh": "隱藏；藏匿", "en": "hide, conceal",
        "vol": "autonomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗓬 (sjo¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) (+ LOC 𘕿/𗅁) + 𗔠/𗓬",
        "agr": "Class II 自主及物動詞",
        "tib": "sbed / sbas (སྦེད，自主「藏」)",
    },
    {
        "a": "𗋐", "b": "𗧏", "zh": "有；擁有；具足", "en": "have, possess, exist in",
        "vol": "heteronomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗧏 (tśhjo¹)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "Possessor(ABS / LOC 𗅁) + Possessee(ABS) + 𗋐/𗧏（內存領有動詞）",
        "agr": "Class II 核心成員",
        "tib": "yod / ldan (非自主「有」)",
    },
    {
        "a": "𘕤", "b": "𗜜", "zh": "尋找；求取；發現", "en": "seek, search for, find",
        "vol": "autonomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗜜 (ˑjo²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Target(ABS / AntiERG 𗗙) + 𘕤/𗜜",
        "agr": "Class II 自主追尋動詞；「發現」義可呈非自主",
        "tib": "'tshol / btsal (འཚོལ，自主「尋求」)",
    },
    {
        "a": "𗕼", "b": "𗬘", "zh": "投擲；發動；攻擊", "en": "throw, cast, strike, enter",
        "vol": "autonomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗬘 (ljo²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / 𗗙) (+ LOC/ALL) + 𗕼/𗬘",
        "agr": "Class II 代表詞（-ju → -jo）",
        "tib": "'phen / 'phangs (自主「投」)",
    },
    {
        "a": "𗯹", "b": "𗯫", "zh": "捕捉；執持；奪取", "en": "catch, seize, capture",
        "vol": "autonomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗯫 (ljọ²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(有生常帶 AntiERG 𗗙) + 𗯹/𗯫",
        "agr": "Class II 自主及物動詞；亦構成藏式佛教詞「奪母」𗯹𗴺（'phrog ma）",
        "tib": "'dzin / 'phrog (自主「執/奪」)",
    },
    {
        "a": "𘏊", "b": "𗬜", "zh": "填滿；裝滿；充滿", "en": "fill, become full",
        "vol": "both", "tr": "vi/vt", "cls": "class2",
        "trigger": "及物「裝滿」1SG/2SG→3 取 B 幹 𗬜 (kjo¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "他動裝滿(自主)：ERG/ABS + Container(ABS/LOC) + Substance(INS 𗳒)；自動充滿(非自主)：ABS",
        "agr": "Class II 詞幹交替",
        "tib": "'gengs (vt 自主) / gang (vi 非自主)",
    },
    {
        "a": "𗐗", "b": "𘙑", "zh": "取得；獲得；納受", "en": "acquire, obtain, take",
        "vol": "both", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𘙑 (lhjọ²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A/EXP(ABS / ERG) + Theme(ABS) + 𗐗/𘙑（常與 𘜘 連用為 𗐗𘜘「獲得」）",
        "agr": "Class II 緊元音詞幹交替",
        "tib": "len (自主取) / thob (非自主得)",
    },
    {
        "a": "𗔰", "b": "𗵳", "zh": "哺乳；哺育（使動）", "en": "suckle, nurse (CAUS)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "trigger": "1SG/2SG→3 取 B 幹 𗵳 (njọ²)；同時為 𗡕「吸乳」之緊元音使動派生",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Infant(AntiERG 𗗙 / ABS) + 𗔰/𗵳",
        "agr": "兼具緊元音增價（§45）與 Class II 詞幹交替",
        "deriv": {"ch": "𗡕", "rel": "緊元音增價（鬆元音 𗡕 nju²「吸乳」→ 緊元音 𗔰 njụ²「哺乳」）"},
    },
    {
        "a": "𗘳", "b": "𘎰", "zh": "刺；刺傷", "en": "stab, pierce",
        "vol": "autonomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𘎰 (djo̱¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(AntiERG 𗗙 / ABS) (+ INS 𗳒) + 𗘳/𘎰",
        "agr": "Class II 自主及物動詞",
        "tib": "'bugs / phug (自主「刺」)",
    },
    {
        "a": "𗪀", "b": "𗶳", "zh": "監督；察看；守望", "en": "supervise, inspect, watch over",
        "vol": "autonomous", "tr": "vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗶳 (khjo̱²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / 𗗙) + 𗪀/𗶳",
        "agr": "Class II 自主及物動詞",
    },
    {
        "a": "𗜮", "b": "𗜬", "zh": "賭博；博弈", "en": "gamble, wager",
        "vol": "autonomous", "tr": "vi/vt", "cls": "class2",
        "trigger": "1SG/2SG→3 取 B 幹 𗜬 (ljo̱¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ABS (+ COM 𗑠 / ABS) + 𗜮/𗜬",
        "agr": "Class II 自主動作動詞",
    },

    # ==================== CLASS III (A: -ji [Σ₂ 過去] ↔ B: -jɨ/-a [Σ₁ 非過去]; TAM/Tense) ====================
    {
        "a": "𗢏", "b": "𗈶", "zh": "死亡；死", "en": "die",
        "vol": "heteronomous", "tr": "vi", "cls": "class3",
        "trigger": "二元時制對立（時制詞幹交替）：過去實然 Σ₂ 用 𗢏 (sji²，必帶 DIR1 或 𗷝)；非過去／將來／命令／一般否定 Σ₁ 用 𗈶 (sjɨ¹)",
        "frame": "ABS",
        "frameDetail": "純一價通格主語 ABS + 𗢏/𗈶；非自主事件，使動「使死/殺」須加 𗟻",
        "agr": "不及物單一論元一致（1SG -𗧓、2SG -𘉞、1/2PL -𗐱）",
        "tib": "'chi / shi (འཆི，非自主不及物「死」)",
        "note": "四大核心時制詞幹交替動詞之一：Σ₂ 𗢏（亦見異體 𗏋）絕不無前綴出現、絕不接一般否定 𗅋 或將來 𗗟；推論示證 𗭪 恆接 Σ₂。",
    },
    {
        "a": "𗶹", "b": "𗶷", "zh": "去；往；前往", "en": "go, proceed",
        "vol": "autonomous", "tr": "vi", "cls": "class3",
        "trigger": "二元時制對立：過去實然 Σ₂ 用 𗶹 (śji²，帶完整體趨向前綴)；非過去／命令／將來 𗗟 / 否定 𗅋 用 Σ₁ 𗶷 (śjɨ¹)",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS(移動施事) + Goal(LOC/ALL 𘕿/𘋩/𗏣/𗅁) + 𗶹/𗶷；可接受命令式與禁止式",
        "agr": "不及物與主語一致（如 𗶷𗧓𗗟「我將去」）；典型「不及物自主動詞」",
        "tib": "'gro / song (འགྲོ，自主不及物「去」)",
        "note": "西夏語「不及物自主動詞（Intransitive Autonomous）」的典範代表。",
    },
    {
        "a": "𗆐", "b": "𗄼", "zh": "來；到來（另有詞幹形 𗛃）", "en": "come, arrive",
        "vol": "autonomous", "tr": "vi", "cls": "class3",
        "trigger": "二元時制對立（時制詞幹交替）：過去 Σ₂ 用 𗆐 (ljịj²)；非過去 Σ₁ 用 𗄼 (lja¹，亦見 𗛃 ljị̵¹)",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS(移動施事) + Source(ABL 𘜘) / Goal(LOC 𘕿/𘋩) + 𗆐/𗄼",
        "agr": "不及物與主語一致；偶見 𗆐 無前綴出現",
        "tib": "'ong / yong (འོང，自主不及物「來」)",
    },
    {
        "a": "𘜉", "b": "𘐩", "zh": "拋棄；捨棄；失落", "en": "abandon, discard, lose",
        "vol": "both", "tr": "vt", "cls": "class3",
        "trigger": "二元時制對立（時制詞幹交替）：過去 Σ₂ 用 𘜉 (phji²)；非過去 Σ₁ 用 𘐩 (phjɨ¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "「主動捨棄」（自主）：ERG/ABS + ABS/𗗙；「無意遺失」（非自主）：EXP(ABS) + ABS",
        "agr": "四大核心時制交替動詞之一",
        "tib": "spong (自主捨) / stor (非自主失)",
    },
    {
        "a": "𘄴", "b": "𘋬", "zh": "喜愛；貪愛；樂欲", "en": "like, love, be fond of",
        "vol": "heteronomous", "tr": "vt", "cls": "class3",
        "trigger": "Class III (A-ji 𘄴 / B-jɨ 𘋬)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Target(AntiERG/DAT 𗗙 / ABS) + 𘄴/𘋬（情感經歷動詞）",
        "agr": "心理經歷動詞",
        "tib": "dga' (དགའ，非自主「喜樂」)",
    },
    {
        "a": "𗮉", "b": "𘄲", "zh": "停留；等待（另有 A 幹 𗭻）", "en": "wait, stay, remain",
        "vol": "autonomous", "tr": "vi/vt", "cls": "class3",
        "trigger": "人稱交替 𗭻 (lji̱j² [A]) / 𗮉 (lji̱² [B])；亦歸入 Class III 𗮉 / 𘄲",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "不及物「停留」：ABS + LOC；及物「等待」：ABS + Target(ABS / 𗗙)",
        "agr": "人稱詞幹交替（𗭻/𗮉）",
        "tib": "sgug / sdod (自主「待/住」)",
    },
    {
        "a": "𗳜", "b": "𗟣", "zh": "後悔；退悔；退轉", "en": "regret, repent, retreat",
        "vol": "heteronomous", "tr": "vi/vt", "cls": "class3",
        "trigger": "Class III (A-lhji̱¹ 𗳜 / B-lhji̵̱² 𗟣)",
        "frame": "ABS",
        "frameDetail": "ABS (+ Target/LOC) + 𗳜/𗟣；佛典常構複合詞「不退轉」𗅋𗳜𗆮",
        "agr": "不及物心理/狀態變化動詞",
        "tib": "'gyod (འགྱོད，非自主「後悔」)",
    },

    # ==================== CLASS IV (A: -jij → B: -ji; Person 1SG/2SG→3) ====================
    {
        "a": "𘟀", "b": "𗐵", "zh": "看見；見到（非意願視覺）", "en": "see, perceive (non-volitional)",
        "vol": "heteronomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗐵 (lji²)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS，藏譯偶標 𘝦𘃡) + Seen Object(ABS 或有生 𗗙) + 𘟀/𗐵",
        "agr": "Class IV 代表詞（-jij → -ji）；1SG→3 𗐵𗧓、2SG→3 𗐵𘉞",
        "tib": "mthong (མཐོང，非自主「看見」)",
        "deriv": {"ch": "𘝯", "rel": "意願性對立（自主「觀瞻/注視」𘝯 ↔ 藏 lta）"},
        "note": "精確對應藏語 མཐོང（mthong），為經典「及物非自主動詞（Transitive Heteronomous）」，與自主觀看的 𘝯（lta）對立。",
    },
    {
        "a": "𘕎", "b": "𗨉", "zh": "傾聽；諦聽（意願性聽取）", "en": "listen to, heed (volitional)",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗨉 (nji²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS / ERG 𘝦𘃡) + Speech/Speaker(ABS / 𗗙) + 𘕎/𗨉；可自由使用命令式（「諦聽！」）與禁止式",
        "agr": "Class IV (njij² → nji²)",
        "tib": "nyan (ཉན，自主「傾聽」)",
        "deriv": {"ch": "𗓁", "rel": "意願性對立（非自主「聽見/聞」𗓁/𗔘 ↔ 藏 thos）"},
        "note": "與 𗓁/𗔘（非意願「聽見」thos）構成嚴格意願性最小對立對：佛經中呼喚「諦聽！」用自主動詞 𘕎/𗨉，敘述「如是我聞」用非自主 𗓁/𗔘。",
    },
    {
        "a": "𘎪", "b": "𘀽", "zh": "說；宣說；演說（另有上聲 A 幹 𘝥）", "en": "speak, say, preach, expound",
        "vol": "autonomous", "tr": "vdt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𘀽 (tshji̱²)",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "Speaker(ERG 𘝦𘃡 / ABS) + Addressee(DAT 𗗙 / LOC 𘋩) + Speech/Dharma(ABS) + 𘎪/𘀽",
        "agr": "1SG→3 𘀽𗧓、2SG→3 𘀽𘉞、1/2PL→3 仍用 A 幹 𘎪𗐱",
        "tib": "smra / gsungs / bshad (自主「宣說」)",
        "note": "佛經最高頻宣說動詞（如「說法」𗹙𘎪、「宣說」𘀼𘎪），屬三價次位格自主動詞。",
    },
    {
        "a": "𗨙", "b": "𘎨", "zh": "領受；接受；受持", "en": "receive, accept, uphold",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𘎨 (lhjị²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ERG/ABS) + Gift/Teaching(ABS) (+ Source 𘋩/𘜘) + 𗨙/𘎨",
        "agr": "Class IV (lhjịj → lhjị)",
        "tib": "len / blangs (自主「領受」)",
    },
    {
        "a": "𗥤", "b": "𗧞", "zh": "了解；了知；覺悟", "en": "understand, realize, comprehend",
        "vol": "heteronomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗧞 (tsji²)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Dharma/Meaning(ABS / 𗗙) + 𗥤/𗧞",
        "agr": "Class IV (tsjij² → tsji²)；佛典「了知」「覺悟」高頻認知非自主動詞（常標 .NVOL）",
        "tib": "rtogs (རྟོགས，非自主「證悟/了知」)",
    },
    {
        "a": "𗋁", "b": "𗊅", "zh": "飲；喝", "en": "drink",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗊅 (dji²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Liquid(ABS) + 𗋁/𗊅",
        "agr": "Class IV (djij² → dji²)",
        "tib": "'thung / btungs (自主「飲」)",
    },
    {
        "a": "𗬬", "b": "𘓭", "zh": "曾經做過；嘗（經歷完成助動詞 PRF）", "en": "have experienced / done (PRF auxiliary)",
        "vol": "both", "tr": "aux", "cls": "class4",
        "trigger": "槽位 +1 經歷完成助動詞，1SG/2SG→3 傾向取 B 幹 𘓭 (dji²)，惟交替不盡嚴格",
        "frame": "CAUS/APPL",
        "frameDetail": "V + 𗬬/𘓭（承載主動詞之論元格框，標記經歷完成體 PRF，相當於漢語「曾/嘗」）",
        "agr": "槽位 +1 經歷完成助動詞（Class IV）",
        "tib": "myong (མྱོང，經歷體助動詞)",
    },
    {
        "a": "𘟟", "b": "𗘵", "zh": "切割；割斷", "en": "cut, sever, slice",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗘵 (khji²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) (+ INS 𗳒) + 𘟟/𗘵",
        "agr": "Class IV (khjij¹ → khji²)",
        "tib": "gcod / bcad (自主「截斷」)",
    },
    {
        "a": "𗥃", "b": "𘇚", "zh": "舉起；養育；扶養", "en": "raise, lift, nurture",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𘇚 (mji̱²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / AntiERG 𗗙) + 𗥃/𘇚",
        "agr": "Class IV (mji̱j¹ → mji̱²)",
        "tib": "gso / 'degs",
    },
    {
        "a": "𗳭", "b": "𗂦", "zh": "處決；殺戮；誅罰", "en": "execute, kill, slay",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗂦 (ˑjir²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG(𘝦𘃡)/ABS + PAT(AntiERG 𗗙) + 𗳭/𗂦",
        "agr": "Class IV (ˑjijr² → ˑjir²)",
        "tib": "gsod / bsad",
    },
    {
        "a": "𗝿", "b": "𗟯", "zh": "執持；握持；保持", "en": "hold, grasp, maintain",
        "vol": "autonomous", "tr": "vt", "cls": "class4",
        "trigger": "1SG/2SG→3 取 B 幹 𗟯 (tśhjo²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) + 𗝿/𗟯",
        "agr": "ej/ij → o 詞幹交替",
        "tib": "'dzin / bzung (自主「執持」)",
    },

    # ==================== CLASS V / IRREGULAR ====================
    {
        "a": "𘓯", "b": "𘎾", "zh": "給予；賜予；布施", "en": "give, bestow, grant",
        "vol": "autonomous", "tr": "vdt", "cls": "class5",
        "trigger": "不規則人稱交替（*-a 演變不規則交替）：1SG/2SG→3 取 B 幹 𘎾 (khjɨj¹)／𘓯 (khjow¹)（依文獻體系與人稱交替）",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "標準三價次位格對齊（Secondative）：A(ERG/ABS) + Recipient(DAT 𗗙) + Theme(ABS) + 𘓯/𘎾",
        "agr": "雙賓動詞典範：接受者 R 與單及物受事 P 同以 𗗙 標記，與無標客體 T 形成對立",
        "tib": "ster / sbyin (སྟེར，自主三價「給」)",
    },
    {
        "a": "𗴒", "b": "𗕐", "zh": "恐懼；畏懼；害怕", "en": "fear, be afraid of",
        "vol": "heteronomous", "tr": "vt", "cls": "class5",
        "trigger": "不規則人稱交替（a → ɨ 不規則交替）：1SG/2SG→3 取 B 幹 𗕐 (kjɨ¹)",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Stimulus(ABL/LOC 或 ABS/𗗙) + 𗴒/𗕐（非自主恐懼經歷）",
        "agr": "Class V 不規則交替代表詞",
        "tib": "'jigs / skrag (འཇིགས，非自主「畏懼」)",
    },
    {
        "a": "𘟠", "b": "𗒁", "zh": "愛；愛惜；貪著", "en": "love, be attached to",
        "vol": "heteronomous", "tr": "vt", "cls": "class5",
        "trigger": "不規則詞幹交替（dzu¹ / dzju¹）",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + Target(AntiERG 𗗙 / ABS) + 𘟠/𗒁",
        "agr": "心理情感動詞",
        "tib": "chags / byams",
    },

    # ==================== VOICING ALTERNATION PAIRS (§41: 全濁 vi ↔ 次清送氣 vt/caus) ====================
    {
        "a": "𗧐", "zh": "自動解開；解脫（不及物濁聲母）", "en": "become untied, be liberated (vi)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "frame": "ABS",
        "frameDetail": "ABS (+ ABL 𘜘) + 𗧐（全濁聲母 b- 表自發不及物解脫；佛典常見 𗧐𗇘「解脫」）",
        "agr": "不及物與主語一致",
        "tib": "grol (གྲོལ，非自主不及物「解脫」)",
        "deriv": {"ch": "𘏒", "rel": "清濁交替（濁 vi 𗧐 bie² ↔ 清 vt 𘏒 pie²「釋放/解開」）"},
        "note": "反使役鼻冠音清濁交替典範對：濁音 𗧐（不及物非自主）vs 清音 𘏒（及物自主）。",
    },
    {
        "a": "𘏒", "zh": "釋放；解開；鬆開（及物清聲母）", "en": "release, untie, liberate (vt)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / 𗗙) + 𘏒（清聲母 p- 表自主他動釋放）",
        "agr": "及物自主動詞",
        "tib": "sgrol / 'grol (སྒྲོལ，自主及物「度脫/解開」)",
        "deriv": {"ch": "𗧐", "rel": "清濁交替（清 vt 𘏒 pie² ↔ 濁 vi 𗧐 bie²「自動解開」）"},
    },
    {
        "a": "𗍣", "zh": "斷絕；終止；自然斷裂（不及物濁聲母）", "en": "break off, cease, end (vi)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "frame": "ABS",
        "frameDetail": "ABS + 𗍣（全濁聲母 b- 表不及物非自主終止／斷裂）",
        "agr": "不及物與主語一致",
        "tib": "chad (ཆད，非自主不及物「斷」)",
        "deriv": {"ch": "𗧤", "rel": "清濁交替（濁 vi 𗍣 bja² ↔ 送氣清 vt 𗧤 phja¹「截斷」）"},
    },
    {
        "a": "𗧤", "zh": "截斷；斷除；切斷（及物送氣清聲母）", "en": "cut off, sever, eradicate (vt)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS，佛典常接「煩惱／分別／疑惑」) + 𗧤",
        "agr": "及物自主動詞（次清送氣 ph- 對立於全濁 b- 𗍣）",
        "tib": "gcod / bcad (གཅོད，自主及物「斷除」)",
        "deriv": {"ch": "𗍣", "rel": "清濁交替（送氣清 vt 𗧤 phja¹ ↔ 濁 vi 𗍣 bja²「自動斷絕」）"},
    },
    {
        "a": "𘋁", "zh": "融化；消融（不及物濁聲母）", "en": "melt, dissolve (vi)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "frame": "ABS",
        "frameDetail": "ABS + 𘋁（全濁聲母 dź- 表自發不及物融化）",
        "agr": "不及物非自主變化動詞",
        "tib": "zhu (ཞུ，非自主「融化」)",
        "deriv": {"ch": "𘋃", "rel": "清濁交替（濁 vi 𘋁 dźjwi¹ ↔ 送氣清 caus 𘋃 tśhjwi¹「使融/煉淨」）"},
    },
    {
        "a": "𘋃", "zh": "使融化；冶煉；煉淨（使動送氣清聲母）", "en": "melt, smelt, refine (vt/caus)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) + 𘋃",
        "agr": "及物使動自主動詞",
        "tib": "bzhu (自主使融)",
        "deriv": {"ch": "𘋁", "rel": "清濁交替（送氣清 caus 𘋃 ↔ 濁 vi 𘋁「自融」）"},
    },

    # ==================== TENSE-VOWEL CAUSATIVE PAIRS (§45: 鬆元音 ↔ 緊元音增價) ====================
    {
        "a": "𗠰", "zh": "飲；喝（鬆元音基詞）", "en": "drink (lax-vowel base)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Drink(ABS) + 𗠰",
        "agr": "與緊元音使動詞 𗠦/𗅼 構成增價派生對（§45）",
        "tib": "'thung (自主「飲」)",
        "deriv": {"ch": "𗠦", "rel": "緊元音增價（鬆元音 𗠰 thji¹「飲」→ 緊元音 𗠦 tjị¹「使飲/餵」）"},
    },
    {
        "a": "𗡕", "zh": "吸乳；吃奶（鬆元音基詞）", "en": "suckle, nurse (at breast)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ABS + Milk(ABS) + 𗡕",
        "agr": "與緊元音使動詞 𗔰/𗵳 構成增價派生對（§45）",
        "deriv": {"ch": "𗔰", "rel": "緊元音增價（鬆元音 𗡕 nju²「吸乳」→ 緊元音 𗔰 njụ²「哺乳」）"},
    },
    {
        "a": "𗋅", "zh": "相混；混雜（不及物鬆元音）", "en": "mix together, be mingled (vi)",
        "vol": "heteronomous", "tr": "vi", "cls": "tense_vowel",
        "frame": "ABS-COM",
        "frameDetail": "ABS (+ COM 𗑠) + 𗋅",
        "agr": "不及物非自主動詞",
        "tib": "'dres (非自主「相混」)",
        "deriv": {"ch": "𗓎", "rel": "緊元音增價（鬆 vi 𗋅 lwu¹「相混」→ 緊 vt 𗓎 lwụ¹「混合」）"},
    },
    {
        "a": "𗓎", "zh": "混合；拌和（及物緊元音）", "en": "mix, blend (vt, tense vowel)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) (+ COM 𗑠) + 𗓎",
        "agr": "及物自主動詞（緊元音增價派生 §45）",
        "tib": "bsre / sre (自主「混合」)",
        "deriv": {"ch": "𗋅", "rel": "緊元音增價（緊 vt 𗓎 lwụ¹ ↔ 鬆 vi 𗋅 lwu¹「相混」）"},
    },
    {
        "a": "𗁦", "zh": "舉高；提拔；高舉（緊元音使動）", "en": "raise high, elevate, promote (caus)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / 𗗙) + 𗁦",
        "agr": "由形容詞/狀態動詞 𗹭 bjij²「高」經緊元音化增價派生（§45）",
        "deriv": {"ch": "𗹭", "rel": "緊元音增價（鬆形容詞 𗹭 bjij²「高」→ 緊使動 𗁦 bjịj¹「舉高」）"},
    },

    # ==================== CORE HIGH-FREQUENCY INVARIANT VERBS & AUXILIARIES ====================
    {
        "a": "𘝯", "zh": "看；觀瞻；注視；觀察（意願性視覺）", "en": "look at, behold, contemplate (volitional)",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ERG/ABS) + Target(ABS / 𗗙 / LOC) + 𘝯（亦見於「觀世音」𗯨𗙏𘝯）",
        "agr": "無詞幹交替；可自由接命令式與觀修指導語氣",
        "tib": "lta / bltas (ལྟ，自主「觀看」)",
        "deriv": {"ch": "𘟀", "rel": "意願性對立（非自主「看見」𘟀/𗐵 ↔ 藏 mthong）"},
        "note": "與 𘟀/𗐵（非意願看見 mthong）構成視覺意願性對立。",
    },
    {
        "a": "𗄻", "zh": "知道；了知；懂得", "en": "know, understand",
        "vol": "heteronomous", "tr": "vt", "cls": "invariant",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS，藏譯偶標 𘝦𘃡) + Content(ABS / 𗗙 / 補語小句) + 𗄻",
        "agr": "高頻無交替認知非自主動詞（與 𘘭/𗸌 同義而更高頻）",
        "tib": "shes (ཤེས，非自主「知」)",
    },
    {
        "a": "𗜍", "zh": "殺；殺害", "en": "kill, slay",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG(𘝦𘃡)/ABS + PAT(有生多帶 AntiERG 𗗙) + 𗜍；經典 OSV 被動語序常配作格 𘝦𘃡",
        "agr": "高頻自主及物動詞",
        "tib": "gsod / bsad (自主「殺」)",
    },
    {
        "a": "𗤄", "zh": "問；詢問；請教", "en": "ask, inquire",
        "vol": "autonomous", "tr": "vdt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Addressee(DAT 𗗙 / LOC 𘋩) + Question(ABS/引語) + 𗤄",
        "agr": "三價自主言語動詞",
        "tib": "'dri / dris (自主「問」)",
    },
    {
        "a": "𘒣", "zh": "言；說；陳述", "en": "say, speak, state",
        "vol": "autonomous", "tr": "vdt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "Speaker(ABS/ERG) (+ Addressee 𗗙) + Utterance(ABS/引語) + 𘒣",
        "agr": "高頻言語動詞",
        "tib": "smra / zer (自主「言說」)",
    },
    {
        "a": "𘘣", "zh": "謂；稱為；曰（兼引文標記 QUOT）", "en": "call, say, be called (also QUOT)",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "引語動詞及引文虛詞 QUOT；與 𗌭 構成藏式量論設問結句 𘘣𗌭（zhe na）",
        "agr": "西夏文獻最高頻動詞兼功能語素之一",
        "tib": "zhes / zer",
    },
    {
        "a": "𗫻", "zh": "住；居住；安住；在於", "en": "dwell, live, abide, stay",
        "vol": "both", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS + Location(LOC 𘕿/𘋩/𗅁/𘂤) + 𗫻；常配持續體前綴 𗭊（如 𗭊𗫻「居留多年」）",
        "agr": "不及物與主語一致；表「主動居住／安住禪定」為自主，表「存在於」偏非自主",
        "tib": "gnas / bzhugs / sdod (自主住 / 非自主在)",
    },
    {
        "a": "𗄈", "zh": "起；生起；發起；站起", "en": "arise, rise, generate, stand up",
        "vol": "both", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "不及物自發「生起」(非自主)：ABS (+ LOC)；自主「站起／發起(大願/菩提心)」：ABS (+ Theme ABS)",
        "agr": "不及物或輕動詞結構高頻動詞；亦構藏式詞「善起」𗩴𗄈（比丘 dge slong）",
        "tib": "skye (非自主生起) / lang / bskyed (自主起/發起)",
    },
    {
        "a": "𘟣", "zh": "有；存在；具足", "en": "exist, have, be present",
        "vol": "heteronomous", "tr": "vi/vt", "cls": "invariant",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "存在句：LOC + ABS + 𘟣；領有句：Possessor(ABS/GEN) + ABS + 𘟣",
        "agr": "基本存在／領有非自主動詞；亦構藏式詞「出有壞」𗯵𘟣𗰛（bcom ldan 'das）",
        "tib": "yod / ldan (非自主「有」)",
    },
    {
        "a": "𗤋", "zh": "無；不存在；沒有（否定存在動詞）", "en": "not exist, lack (NEG.EX)",
        "vol": "heteronomous", "tr": "vi/vt", "cls": "invariant",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "ABS / (Possessor + Theme ABS) + 𗤋（否定存在詞，兼作無主否定）",
        "agr": "存在動詞 𘟣 之否定配對詞",
        "tib": "med (མེད，非自主否定存在)",
    },
    {
        "a": "𘟂", "zh": "是；為（繫詞 COP）", "en": "be (copula COP)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "COP/EQU",
        "frameDetail": "Subject(ABS / TOP 𗫂) + Predicate Nominal(ABS) + 𘟂（判斷繫詞，雙無標通格）",
        "agr": "繫詞與主語人稱一致（如 1SG 𘟂𗧓、2SG 𘟂𘉞）",
        "tib": "yin (ཡིན，判斷繫詞)",
    },
    {
        "a": "𗨻", "zh": "成為；變成；作", "en": "become, turn into",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "COP/EQU",
        "frameDetail": "ABS + Result Nominal(ABS / ALL) + 𗨻（狀態轉變繫詞動詞）",
        "agr": "非自主變化動詞",
        "tib": "'gyur / gyur (འགྱུར，非自主「變成」)",
    },
    {
        "a": "𗵆", "zh": "成；成就；完成", "en": "accomplish, become perfected, succeed",
        "vol": "both", "tr": "vi/vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "自成(非自主 vi)：ABS + 𗵆；修成/成就(自主 vt)：ERG/ABS + ABS + 𗵆（常組複詞 𗵆𗨄「成就悉地」）",
        "agr": "佛典與密教儀軌高頻動詞",
        "tib": "'grub (vi 非自主) / sgrub (vt 自主)",
    },
    {
        "a": "𗍴", "zh": "入；進入；趣入", "en": "enter, go into",
        "vol": "autonomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS(行動者) + Goal(INE 𗅁 / LOC 𘕿/𘋩) + 𗍴",
        "agr": "不及物自主位移動詞",
        "tib": "'jug / zhugs (འཇུག，自主「進入」)",
    },
    {
        "a": "𗧊", "zh": "出；出現；生出；升起", "en": "emerge, come out, exit, arise",
        "vol": "both", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS + Source(ABL 𘜘 / LOC 𘕿) + 𗧊；「走出」為自主，「湧現/出生」為非自主",
        "agr": "不及物動詞，常作背景副動詞",
        "tib": "'byung (非自主生出) / 'thon (自主走出)",
    },
    {
        "a": "𗫡", "zh": "至；到達；遍至", "en": "arrive at, reach, pervade",
        "vol": "both", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS + Goal(LOC/ALL 𘕿/𘋩 或無標，如 𗳌𘋟𗫡「到彼岸」) + 𗫡",
        "agr": "高頻到達動詞",
        "tib": "phyin / slebs (到達)",
    },
    {
        "a": "𘕂", "zh": "行；行走；修行；巡遊", "en": "walk, travel, practice, move",
        "vol": "autonomous", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "不及物行走：ABS (+ LOC)；及物修行：ERG/ABS + Practice(ABS) + 𘕂；亦構藏式詞「空行」𗲠𘕂",
        "agr": "典型自主運動與修行動詞",
        "tib": "'gro / spyod (自主「行/修行」)",
    },
    {
        "a": "𘋮", "zh": "立；站立；安立", "en": "stand, establish",
        "vol": "autonomous", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "不及物站立：ABS + LOC；及物安立：ERG/ABS + ABS",
        "agr": "自主姿態動詞",
        "tib": "lang / 'greng (自主「立」)",
    },
    {
        "a": "𘈈", "zh": "施；布施；施予；賜給", "en": "give alms, bestow, donate",
        "vol": "autonomous", "tr": "vdt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Recipient(DAT 𗗙) + Gift(ABS) + 𘈈；亦構藏式詞「施礙」𗦁𘈈（gnod sbyin）",
        "agr": "三價自主布施動詞（次位格對齊）",
        "tib": "sbyin / byin (སྦྱིན，自主三價「布施」)",
    },
    {
        "a": "𗴛", "zh": "納；獻；交予；奉獻", "en": "offer, hand over, deliver",
        "vol": "autonomous", "tr": "vdt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Recipient(DAT 𗗙) + Theme(ABS) + 𗴛",
        "agr": "三價自主奉獻動詞",
        "tib": "'bul / phul (自主敬語「獻」)",
    },
    {
        "a": "𗄛", "zh": "遇；遇見；遭逢", "en": "meet, encounter",
        "vol": "heteronomous", "tr": "vt", "cls": "invariant",
        "frame": "ABS-COM",
        "frameDetail": "二價伴隨格構式：ABS + Target(COM 𗑠 =rjir²) + 𗄛（如「遇羅剎」𗓽𗽇……𗑠𗄛）",
        "agr": "非自主遭遇動詞，支配伴隨格 𗑠",
        "tib": "phrad / thug (非自主+共格 dang「遇見」)",
        "note": "典型伴隨格二價動詞：雖要求伴隨格 𗑠 引介對象，句法上仍屬二價及物結構，與藏語共格 dang + phrad 高度平行。",
    },
    {
        "a": "𗓑", "zh": "護；守護；衛護", "en": "protect, guard, defend",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / AntiERG 𗗙) + 𗓑；亦構藏式詞「護光」𘉍𗓑（'od srung 迦葉）",
        "agr": "自主守護動詞（常與 𗶅 連用為 𗶅𗓑「守護」）",
        "tib": "srung / bsrungs (སྲུང，自主「守護」)",
    },
    {
        "a": "𗶅", "zh": "守；護持；庇祐", "en": "guard, protect, watch",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / 𗗙) + 𗶅",
        "agr": "自主守護動詞",
        "tib": "srung / skyob",
    },
    {
        "a": "𗥞", "zh": "救；救護；濟度", "en": "save, rescue, deliver",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(AntiERG 𗗙 / ABS) (+ ABL 𘜘) + 𗥞",
        "agr": "自主救度動詞",
        "tib": "skyob / bskyabs (自主「救護」)",
    },
    {
        "a": "𗌗", "zh": "渡；度脫；濟渡", "en": "cross over, ferry across, save",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS / 𗗙) + 𗌗（佛典「度脫眾生」）",
        "agr": "自主及物動詞",
        "tib": "sgrol (自主「度脫」)",
    },
    {
        "a": "𗰛", "zh": "過；超越；度越", "en": "pass beyond, transcend, cross",
        "vol": "both", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS + (ABL / LOC / ABS) + 𗰛；亦構藏式詞「出有壞」𗯵𘟣𗰛（'das）",
        "agr": "超越義常呈自主，時間流逝義為非自主",
        "tib": "'das (འདས，超度/過去)",
    },
    {
        "a": "𗈞", "zh": "滅；寂滅；消滅", "en": "cease, extinguish, perish",
        "vol": "heteronomous", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS",
        "frameDetail": "不及物「寂滅/消滅」(非自主)：ABS + 𗈞；使滅常配使動 𗟻",
        "agr": "佛典核心非自主止息動詞（如 𗘺𗈞「寂滅」）",
        "tib": "'gag / zhi (非自主「滅/寂」)",
    },
    {
        "a": "𘎳", "zh": "生；產生；出生", "en": "be born, give birth, produce",
        "vol": "both", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS",
        "frameDetail": "不及物「出生/生起」(非自主)：ABS (+ ABL/LOC)；及物「生育/產生」：ERG/ABS + ABS",
        "agr": "高頻佛典緣起動詞",
        "tib": "skye (vi 非自主生) / skyed (vt 自主生)",
    },
    {
        "a": "𗉮", "zh": "生；誕生；生長", "en": "be born, arise, grow",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS",
        "frameDetail": "ABS (+ LOC 𘕿/𗅁) + 𗉮（自發出生）",
        "agr": "不及物非自主動詞",
        "tib": "skye / skyes (非自主「生」)",
    },
    {
        "a": "𗹢", "zh": "修；修習；造作；治理", "en": "cultivate, practice, repair, build",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Practice/Object(ABS) + 𗹢（佛典「修法／修習」）",
        "agr": "自主修行與營造動詞",
        "tib": "sgom / sgrub / bzo (自主「修習/營造」)",
    },
    {
        "a": "𗩱", "zh": "能；能夠；可以（情態助動詞 MOD）", "en": "be able to, can (MOD auxiliary)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V + 𗩱（能力情態助動詞，承繼主動詞之論元格框，標記客觀能力）",
        "agr": "高頻情態助動詞，直接承接主語人稱一致後綴",
        "tib": "nus / thub (能力情態助動詞)",
    },
    {
        "a": "𗧠", "zh": "欲；想要；希求（意願助動詞 DESID）", "en": "want, wish, desire (DESID auxiliary)",
        "vol": "autonomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V + 𗧠（或直接帶名詞賓語 ABS「欲求某物」；標記主語意圖/意願）",
        "agr": "高頻意願助動詞，反映主語意願性",
        "tib": "'dod (འདོད，欲求助動詞)",
    },
    {
        "a": "𗍺", "zh": "頂禮；禮拜；敬禮", "en": "bow down, prostrate, pay homage",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ABS/ERG) + Honored Target(DAT 𗗙) + 𗍺（常作 𗍺𘐔「頂禮」）",
        "agr": "佛典禮敬高頻自主動詞，對象常帶與格 𗗙",
        "tib": "phyag 'tshal (自主+與格 la「頂禮」)",
    },
    {
        "a": "𗴿", "zh": "供養；祈求", "en": "make offerings, worship, pray",
        "vol": "autonomous", "tr": "vdt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ABS/ERG) + Honored Target(DAT 𗗙) + Offering(INS 𗳒 / ABS) + 𗴿（常作 𗴿𗒀「供養」）",
        "agr": "三價自主供養動詞",
        "tib": "mchod (自主「供養」)",
    },
    {
        "a": "𘀼", "zh": "宣說；開演；講說", "en": "proclaim, expound, preach",
        "vol": "autonomous", "tr": "vdt", "cls": "invariant",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Audience(DAT 𗗙) + Teaching(ABS) + 𘀼（常作 𘀼𘎪「宣說」）",
        "agr": "三價自主言語動詞",
        "tib": "bshad / ston (自主「宣說」)",
    },
    {
        "a": "𗈙", "zh": "害；損害；惱害", "en": "harm, injure, afflict",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(AntiERG 𗗙) + 𗈙",
        "agr": "自主及物動詞",
        "tib": "gnod par byed (自主「損害」)",
    },
    {
        "a": "𗚛", "zh": "動；搖動；震動", "en": "move, shake, tremble",
        "vol": "both", "tr": "vi/vt", "cls": "invariant",
        "frame": "ABS",
        "frameDetail": "自發搖動(非自主 vi)：ABS；主動移動(自主 vt)：ERG/ABS + ABS",
        "agr": "不及物／及物雙用",
        "tib": "g.yo (vi 非自主) / sgul (vt 自主)",
    },
    {
        "a": "𗖍", "zh": "讚頌；稱讚；歌頌", "en": "praise, eulogize, chant verse",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ERG/ABS) + Honored Target(DAT/AntiERG 𗗙 / ABS) + 𗖍",
        "agr": "自主言語動詞",
        "tib": "bstod (自主「讚歎」)",
    },
    {
        "a": "𘆖", "zh": "念誦；稱念；背誦", "en": "recite, chant, invoke",
        "vol": "autonomous", "tr": "vt", "cls": "invariant",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ERG/ABS) + Name/Mantra/Sūtra(ABS) + 𘆖",
        "agr": "佛典稱名念誦高頻自主動詞",
        "tib": "'don / brjod (自主「念誦」)",
    },

    # ==================== ADDITIONAL MORPHOLOGICAL PAIRS & EXISTENTIAL/MODAL/AUXILIARY VERBS ====================
    {
        "a": "𗥯", "b": "𗃯", "zh": "使穿衣；給……穿戴（緊元音使動＋詞幹交替）", "en": "dress (someone), make wear (CAUS)",
        "vol": "autonomous", "tr": "vdt", "cls": "tense_vowel",
        "trigger": "1SG/2SG→3 取 B 幹 𗃯 (gjwọ¹)；同時為 𗔛 gjwi²「穿戴」之緊元音增價使動（< *S-ŋgwja）",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Recipient(DAT 𗗙) + Garment(ABS) + 𗥯/𗃯",
        "agr": "兼具緊元音使動派生與 Class I 人稱詞幹交替（𗥯 gjwị¹ / 𗃯 gjwọ¹）",
        "deriv": {"ch": "𗔛", "rel": "緊元音使動（基詞鬆元音 𗔛 gjwi²「穿戴」→ 緊元音使動 𗥯 gjwị¹「使穿」）"},
        "tib": "g.yog / bskon (自主使穿)",
    },
    {
        "a": "𗔛", "zh": "穿；穿戴（衣物）", "en": "wear, put on (clothing)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Garment(ABS) + 𗔛；對應緊元音使動動詞 𗥯/𗃯「使穿」",
        "agr": "鬆元音基詞，與名詞 𘙧 gjwi¹「裘衣」聲調相關",
        "deriv": {"ch": "𗥯", "rel": "緊元音增價對立（基詞 𗔛 gjwi²「穿」→ 緊元音使動 𗥯/𗃯「使穿」）"},
        "tib": "gyon (གྱོན，自主「穿」)",
    },
    {
        "a": "𗔺", "b": "𘋧", "zh": "穿褲（去名詞化聲調派生＋詞幹交替）", "en": "wear trousers (denominal + ablaut)",
        "vol": "autonomous", "tr": "vt", "cls": "class1",
        "trigger": "詞幹 A 𗔺 (ljij²) / 詞幹 B 𘋧 (ljo²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS/ERG) + 𗔺/𘋧（由平聲名詞聲調交替派生的去名詞動詞，兼具詞幹交替）",
        "agr": "Class I 元音交替",
    },
    {
        "a": "𘝥", "b": "𘀽", "zh": "說；言（上聲 A 幹異體）", "en": "say, speak (rising-tone Stem A variant)",
        "vol": "autonomous", "tr": "vdt", "cls": "class4",
        "trigger": "Class IV 詞幹交替：上聲 A 幹 𘝥 (tshji̱j²) 與 𘎪 平行，1SG/2SG→3 取 B 幹 𘀽 (tshji̱²)",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Addressee(DAT 𗗙) + Quote/Speech(ABS) + 𘝥/𘀽",
        "agr": "與 𘎪/𘀽 同源異調，佛典引用語極常見",
        "tib": "smra / gsungs (自主「說」)",
    },
    {
        "a": "𗛃", "zh": "來（非過去詞幹 Σ₁ 異體，與 𗆐/𗄼 構成三形交替）", "en": "come (non-past Stem B variant of 𗆐)",
        "vol": "autonomous", "tr": "vi", "cls": "class3",
        "trigger": "Class III 時制交替非過去幹 Σ₁ (ljị̵¹)，與 𗄼 (lja¹) 並用於將來／未然／否定語境，對立於過去幹 Σ₂ 𗆐 (ljịj²)",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "ABS + Goal/Source(LOC/ABL) + 𗛃",
        "agr": "不及物自主位移動詞",
        "deriv": {"ch": "𗆐", "rel": "時制詞幹對立（過去 Σ₂ 𗆐 ljịj² ↔ 非過去 Σ₁ 𗄼 lja¹ / 𗛃 ljị̵¹）"},
        "tib": "'ong / yong (自主「來」)",
    },
    {
        "a": "𗠇", "zh": "使飲；給……喝（緊元音使動）", "en": "give to drink, water (CAUS of 𗠰)",
        "vol": "autonomous", "tr": "vdt", "cls": "tense_vowel",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Recipient(DAT 𗗙) + Liquid(ABS) + 𗠇",
        "agr": "鬆元音 𗠰 thji¹「飲」之緊元音增價使動（< *S-thji）",
        "deriv": {"ch": "𗠰", "rel": "緊元音使動（基詞 𗠰 thji¹「飲」→ 使動 𗠇 tjị¹「使飲」）"},
        "tib": "blud (自主「使飲」)",
    },
    {
        "a": "𗔼", "zh": "戰鬥；相爭（亦作 𗑸）", "en": "fight, struggle, battle",
        "vol": "autonomous", "tr": "vi/vt", "cls": "tense_vowel",
        "frame": "ABS-COM",
        "frameDetail": "ABS + Opponent(COM 𗑠 / AntiERG 𗗙) + 𗔼；對應緊元音使動 𗪝「使戰鬥」",
        "agr": "鬆元音基詞 ɣwej¹",
        "deriv": {"ch": "𗪝", "rel": "緊元音使動（基詞 𗔼 ɣwej¹「戰鬥」→ 緊元音使動 𗪝 ɣwẹj¹「使戰鬥」）"},
        "tib": "'thab (自主「爭鬥」)",
    },
    {
        "a": "𗪝", "zh": "使戰鬥；挑起爭鬥（緊元音使動）", "en": "make fight, provoke battle (CAUS)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ERG/ABS) + Causee(AntiERG 𗗙 / ABS) + 𗪝",
        "agr": "緊元音增價使動動詞 ɣwẹj¹（< *S-）",
        "deriv": {"ch": "𗔼", "rel": "緊元音使動（基詞 𗔼/𗑸 ɣwej¹「戰鬥」→ 使動 𗪝 ɣwẹj¹）"},
    },
    {
        "a": "𘊺", "zh": "燃燒（自動不及物）", "en": "burn (intransitive)",
        "vol": "heteronomous", "tr": "vi", "cls": "tense_vowel",
        "frame": "ABS",
        "frameDetail": "ABS + 𘊺（自發燃燒）；對應緊元音使動他動詞 𘐂「焚燒」",
        "agr": "鬆元音非自主不及物 njwɨ²",
        "deriv": {"ch": "𘐂", "rel": "緊元音使動（不及物 𘊺 njwɨ²「自燃」→ 緊元音及物 𘐂 njwɨ̣²「點燃/焚燒」）"},
        "tib": "'bar (非自主不及物「燃燒」)",
    },
    {
        "a": "𘐂", "zh": "焚燒；使燃燒（緊元音使動他動）", "en": "burn, ignite (transitive CAUS)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) + 𘐂",
        "agr": "緊元音增價他動詞 njwɨ̣²（< *S-）",
        "deriv": {"ch": "𘊺", "rel": "緊元音使動（不及物 𘊺 njwɨ²「自燃」→ 使動 𘐂 njwɨ̣²「焚燒」）"},
        "tib": "sreg / bsregs (自主及物「焚燒」)",
    },
    {
        "a": "𗆂", "zh": "繫縛；綁紮（清聲母及物他動）", "en": "tie, bind, fasten (transitive)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS/𗗙) (+ INS 𗳒) + 𗆂；與濁聲母 𘌥「被縛」構成反使動對立",
        "agr": "清送氣他動詞 pʰej¹",
        "deriv": {"ch": "𘌥", "rel": "清濁反使動對立（清他動 𗆂 pʰej¹「繫縛」↔ 濁自動 𘌥 bej¹「被縛/結縛」）"},
        "tib": "'ching / bcings (自主「縛」)",
    },
    {
        "a": "𘌥", "b": "𘏛", "zh": "被縛；結縛（濁聲母不及物／兼聲調交替）", "en": "be tied, knotted (anticausative)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "trigger": "平聲 𘌥 (bej¹) ↔ 上聲 𘏛 (bej²) 聲調對立，同時與清聲母 𗆂 (pʰej¹) 構成清濁反使動對",
        "frame": "ABS",
        "frameDetail": "ABS + 𘌥/𘏛（濁聲母反使動不及物）",
        "deriv": {"ch": "𗆂", "rel": "清濁反使動對立（濁自動 𘌥 bej¹ ↔ 清他動 𗆂 pʰej¹「繫縛」）"},
    },
    {
        "a": "𗟙", "zh": "燒；灼燒（清聲母他動）", "en": "burn, scorch (transitive)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) + 𗟙；與濁聲母 𘔉 dwər² 構成清濁反使動對",
        "deriv": {"ch": "𘔉", "rel": "清濁反使動對立（清他動 𗟙 tʰwər¹「焚燒」↔ 濁自動 𘔉 dwər²「自燃」）"},
        "tib": "sreg (自主「燒」)",
    },
    {
        "a": "𘔉", "zh": "燃燒；著火（濁聲母反使動不及物）", "en": "burn, catch fire (intransitive)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "frame": "ABS",
        "frameDetail": "ABS + 𘔉（濁聲母不及物自動）",
        "deriv": {"ch": "𗟙", "rel": "清濁反使動對立（濁自動 𘔉 dwər²「自燃」↔ 清他動 𗟙 tʰwər¹「焚燒」）"},
        "tib": "'bar (非自主「燃燒」)",
    },
    {
        "a": "𗰸", "zh": "截斷；割斷（清聲母他動）", "en": "cut, sever, break off (transitive)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) + 𗰸（多配趨向前綴 𗞞 dja²-）",
        "deriv": {"ch": "𗯢", "rel": "清濁反使動對立（清他動 𗰸 kʰjwɨ¹「割斷」↔ 濁自動 𗯢 gjwɨ¹「斷裂」）"},
        "tib": "gcod / bcad (自主「斷」)",
    },
    {
        "a": "𗯢", "zh": "斷裂；自斷（濁聲母反使動不及物）", "en": "break, be severed (intransitive)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "frame": "ABS",
        "frameDetail": "ABS + 𗯢（濁聲母不及物自發斷裂）",
        "deriv": {"ch": "𗰸", "rel": "清濁反使動對立（濁自動 𗯢 gjwɨ¹「自斷」↔ 清他動 𗰸 kʰjwɨ¹「割斷」）"},
        "tib": "chad (非自主「斷」)",
    },
    {
        "a": "𗧑", "zh": "折斷；打破（清聲母他動）", "en": "break, snap, shatter (transitive)",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) + 𗧑；與濁聲母 𗞽 bia 構成反使動對立",
        "deriv": {"ch": "𗞽", "rel": "清濁反使動對立（清他動 𗧑 pʰia「打破」↔ 濁自動 𗞽 bia「破裂」）"},
        "tib": "gcog / bcag (自主「破」)",
    },
    {
        "a": "𗞽", "zh": "破裂；折斷（濁聲母反使動不及物）", "en": "break, shatter (intransitive)",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "frame": "ABS",
        "frameDetail": "ABS + 𗞽（濁聲母不及物自動破裂）",
        "deriv": {"ch": "𗧑", "rel": "清濁反使動對立（濁自動 𗞽 bia「破裂」↔ 清他動 𗧑 pʰia「打破」）"},
        "tib": "chag (非自主「破」)",
    },
    {
        "a": "𘐘", "b": "𘑉", "zh": "雕刻；挖掘（送氣交替對）", "en": "engrave, carve, dig",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "trigger": "聲母送氣交替：不送氣 𘐘 (ku̠¹) ↔ 送氣 𘑉 (kʰu̠²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) + 𘐘/𘑉",
        "note": "西夏語聲母送氣交替殘跡（不送氣 ku̠¹ ↔ 送氣 kʰu̠²）。",
    },
    {
        "a": "𗉅", "b": "𗈿", "zh": "熱；炎熱（送氣交替／兼介音使動 𗉀）", "en": "be hot, warm",
        "vol": "heteronomous", "tr": "vi", "cls": "voicing",
        "trigger": "不送氣 𗉅 (tsja¹) ↔ 送氣 𗈿 (tsʰja¹)；另經介音交替派生使動 𗉀 (tsʰjwa¹)「加熱」",
        "frame": "ABS",
        "frameDetail": "ABS + 𗉅/𗈿（狀態動詞）",
        "deriv": {"ch": "𗉀", "rel": "介音交替使動（𗈿 tsʰja¹「熱」→ 𗉀 tsʰjwa¹「加熱/使熱」）"},
        "tib": "tsha ba (非自主「熱」)",
    },
    {
        "a": "𗉀", "zh": "加熱；使熱（介音交替使動）", "en": "heat up, warm (transitive)",
        "vol": "autonomous", "tr": "vt", "cls": "tense_vowel",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) + 𗉀（由 𗈿 tsʰja¹ 透過介音 -w- 交替構成使動）",
        "deriv": {"ch": "𗈿", "rel": "介音交替（基詞 𗈿 tsʰja¹「熱」→ 介音派生 𗉀 tsʰjwa¹「加熱」）"},
    },
    {
        "a": "𗜙", "zh": "執持；握持（與 𗝿 送氣交替）", "en": "hold, grasp, seize",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS/𗗙) + 𗜙",
        "deriv": {"ch": "𗝿", "rel": "送氣交替（不送氣 𗜙 tśjij² ↔ 送氣 𗝿 tśʰjij¹「執持」）"},
        "tib": "'dzin / bzung (自主「執持」)",
    },
    {
        "a": "𘌭", "b": "𘏉", "zh": "穿透；貫通；通達（送氣交替對）", "en": "pierce, penetrate, pass through",
        "vol": "both", "tr": "vi/vt", "cls": "voicing",
        "trigger": "聲母送氣交替：不送氣 𘌭 (tśjwo¹) ↔ 送氣 𘏉 (tśʰjwo¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS/LOC) + 𘌭/𘏉",
        "tib": "'bugs / thal",
    },
    {
        "a": "𗨇", "b": "𘝛", "zh": "偷盜；竊取（送氣交替對）", "en": "steal, pilfer",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "trigger": "聲母送氣交替：不送氣 𗨇 (tśio̱w¹) ↔ 送氣 𘝛 (tśʰio̱w¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) (+ Source ABL) + 𗨇/𘝛",
        "tib": "rku / brkus (自主「盜」)",
    },
    {
        "a": "𗂡", "b": "𘏔", "zh": "清除；淨化；消除（送氣交替對）", "en": "eliminate, purify, cleanse",
        "vol": "autonomous", "tr": "vt", "cls": "voicing",
        "trigger": "聲母送氣交替：不送氣 𗂡 (pər¹) ↔ 送氣 𘏔 (pʰər¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) + 𗂡/𘏔（佛典「淨除業障」）",
        "tib": "sbyong / sel (自主「淨除」)",
    },
    {
        "a": "𗦂", "b": "𘓛", "zh": "寂靜；平靜；安止（介音交替對）", "en": "be calm, tranquil, pacified",
        "vol": "heteronomous", "tr": "vi", "cls": "tense_vowel",
        "trigger": "介音交替：𗦂 (dzji¹) ↔ 𘓛 (dzjwi¹)",
        "frame": "ABS",
        "frameDetail": "ABS + 𗦂/𘓛（狀態動詞；佛典「寂靜」核心語素）",
        "tib": "zhi ba (非自主「寂靜」)",
    },
    {
        "a": "𗀐", "b": "𗉊", "zh": "寒冷／冷卻（介音交替對）", "en": "be cold / cool down",
        "vol": "heteronomous", "tr": "vi/vt", "cls": "tense_vowel",
        "trigger": "介音交替：𗀐 (dźjij²)「寒」↔ 𗉊 (dźjwij¹)",
        "frame": "ABS",
        "frameDetail": "ABS + 𗀐/𗉊",
        "tib": "grang ba (非自主「寒」)",
    },
    {
        "a": "𗝖", "b": "𘘓", "zh": "豐盛；廣布；延展（介音交替對）", "en": "be abundant / spread, extend",
        "vol": "both", "tr": "vi/vt", "cls": "tense_vowel",
        "trigger": "介音交替：𗝖 (kʰej¹)「豐盛」↔ 𘘓 (kʰwej¹) / 𗒼 (kʰwẹj¹)「延展」",
        "frame": "ABS",
        "frameDetail": "ABS + 𗝖/𘘓",
    },
    {
        "a": "𗔌", "zh": "穿鞋（去名詞化聲調派生）", "en": "wear shoes (denominal from 𘅗)",
        "vol": "autonomous", "tr": "vt", "cls": "class5",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS/ERG) + 𗔌（由平聲名詞 𘅗 zjị¹「鞋」轉上聲派生為動詞 𗔌 zjị²「穿鞋」）",
    },
    {
        "a": "𘓤", "zh": "肩負；扛（去名詞化聲調派生）", "en": "carry on the shoulder (denominal from 𘏈)",
        "vol": "autonomous", "tr": "vt", "cls": "class5",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ERG/ABS) + Theme(ABS) + 𘓤（由平聲名詞 𘏈 ·wạ¹「肩」轉上聲派生為動詞 𘓤 ·wạ²「肩負」）",
    },
    {
        "a": "𗖳", "b": "𗨰", "zh": "編織；織布（聲調交替對）", "en": "weave (tonal pair)",
        "vol": "autonomous", "tr": "vt", "cls": "class5",
        "trigger": "平上聲調對立：平聲 𗖳 (la¹) ↔ 上聲 𗨰 (la²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Theme(ABS) + 𗖳/𗨰",
        "tib": "'thag / btags (自主「織」)",
    },
    {
        "a": "𘈟", "b": "𗽗", "zh": "覆蓋；遮蔽（聲調交替對）", "en": "cover, conceal from sight (tonal pair)",
        "vol": "autonomous", "tr": "vt", "cls": "class5",
        "trigger": "聲調對立：𘈟 (lə¹) ↔ 𗽗 (lə²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + PAT(ABS) (+ INS 𗳒) + 𘈟/𗽗",
        "tib": "'gebs / bkab (自主「覆蓋」)",
    },
    {
        "a": "𘘥", "zh": "說；稱述（平聲異調，與 𘘣 對立）", "en": "say, state (level-tone counterpart of 𘘣)",
        "vol": "autonomous", "tr": "vdt", "cls": "class5",
        "frame": "ERG/ABS-DAT-ABS",
        "frameDetail": "A(ERG/ABS) + Addressee(DAT 𗗙) + Quote + 𘘥（與上聲 𘘣 ·jɨ² 構成聲調對立）",
        "deriv": {"ch": "𘘣", "rel": "平上聲調對立（平聲 𘘥 ·jɨ¹ ↔ 上聲 𘘣 ·jɨ²「說」）"},
        "tib": "smra / zer (自主「說」)",
    },
    {
        "a": "𗷘", "b": "𗷛", "zh": "使離去／使前來（聲調交替對）", "en": "cause to leave / come (tonal pair)",
        "vol": "autonomous", "tr": "vt", "cls": "class5",
        "trigger": "平上聲調對立：𗷘 (kiej¹) ↔ 𗷛 (kiej²)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "ERG/ABS + Causee(AntiERG 𗗙 / ABS) + 𗷘/𗷛",
    },
    {
        "a": "𗁁", "zh": "存在（無生命・不可移動物專用存在動詞）", "en": "exist (inanimate immovable existential)",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "LOC(𘕿/𗅁/𘋩) + Theme[無生命不可移動](ABS) + 𗁁；否定式用獨立否定存在動詞 𗤋 mjij¹",
        "agr": "西夏語五大存在動詞分類系統核心成員（無生命／固定物專用，對立於有生命 𗿷 dźjij²）；另見同源形 𘞿 wjij¹",
        "tib": "yod / gnas (非自主「在」)",
        "note": "西夏語存在動詞依主語語義嚴格五分：𗿷（有生命）、𗁁（無生命不可移動）、𘟣（一般存在）、𗋐（內在／容器內）、𘂬（附著面上）；前二者之否定式由異根詞 𗤋 承擔。",
    },
    {
        "a": "𘞿", "zh": "在；存在；位於（與 𗁁 同源存在動詞）", "en": "exist, be situated",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "LOC + Theme(ABS) + 𘞿",
        "tib": "yod / bzhugs (非自主「存在」)",
    },
    {
        "a": "𗩚", "zh": "有；存在（平聲，與 𘟣 平行之存在領屬動詞）", "en": "exist, have (parallel to 𘟣)",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "Possessor/LOC + Theme(ABS) + 𗩚（du¹，與 𘟣 dju¹ 並行）",
        "tib": "yod / mchis (非自主「有」)",
    },
    {
        "a": "𘂬", "zh": "存在於表面／附著面上（附著面存在動詞）", "en": "exist on a surface / support (existential)",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "LOC(表面/上置格 𗀔/𘕿) + Theme(ABS) + 𘂬（否定為 NEG + 𘂬）",
        "agr": "西夏語五大存在動詞之一（專指附著於物體表面之存在）",
        "tib": "yod / chags (非自主「附著存在」)",
    },
    {
        "a": "𗥔", "zh": "內含；存於其中（容器內存在動詞）", "en": "be contained within, dwell inside",
        "vol": "heteronomous", "tr": "vi", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "LOC(內置格 𗅁/𘂤) + Theme(ABS) + 𗥔",
        "tib": "gnas / 'dus (非自主「安住/內含」)",
    },
    {
        "a": "𗩍", "zh": "擁有；具有（領屬存在動詞）", "en": "possess, have, belong",
        "vol": "heteronomous", "tr": "vt", "cls": "invariant",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "Possessor(ABS/LOC) + Possessee(ABS) + 𗩍",
        "tib": "ldan / yod (非自主「具有」)",
    },
    {
        "a": "𗅔", "zh": "不是；非（否定判斷繫詞 NEG.COP）", "en": "be not (negative equative copula)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "COP/EQU",
        "frameDetail": "ABS(主語) + ABS(表語) + 𗅔（否定繫詞 nja²，直接對應肯定繫詞 𘟂 ŋwu²，亦見於讓步構式 𘓁𗅔）",
        "agr": "繫詞無動態動作義，主語與表語皆取通格 ABS；對立於肯定繫詞 𘟂",
        "deriv": {"ch": "𘟂", "rel": "肯否繫詞對立（肯定繫詞 𘟂 ŋwu² ↔ 否定繫詞 𗅔 nja²）"},
        "tib": "min / ma yin (否定繫詞「非」)",
    },
    {
        "a": "𗟭", "zh": "應當；必須；宜（義務情態助動詞 DEONT）", "en": "ought to, must, should (deontic modal)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V(非限定幹 Σ₁) + 𗟭（義務情態助動詞，表「應當／須要」，常對譯藏文 dgos / rigs）",
        "agr": "後置於主動詞並承載句末人稱一致與語氣",
        "tib": "dgos / rigs (義務情態「須/應」)",
    },
    {
        "a": "𗦇", "zh": "應當；必須（必然／義務情態助動詞 NEC；兼名物化語素）", "en": "must, ought, necessary (NEC modal / NMLZ)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V + 𗦇（情態「應當/必須」；否定構式作 𗦇𗤋「不必/無須」；亦作名物化後綴 =NMLZ）",
        "tib": "dgos / bya ba (情態「當/須」)",
    },
    {
        "a": "𗑄", "zh": "能夠；得以（能願情態助動詞；尤見 𗅋-V 𗅋-𗑄 必然構式）", "en": "can, be able to (potential auxiliary)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V + (𗅋-)𗑄；高頻雙重否定「𗅋-V 𗅋-𗑄」表「不得不／必然」；否定能願鏈作 DIR-V 𗅋-𗑄",
        "tib": "nus / thub (能願「能」)",
    },
    {
        "a": "𗋸", "zh": "或許；可能（認識／或然情態助動詞 EPIST）", "en": "may, might, probably (epistemic modal)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V + 𗋸（認識情態 mja¹，表推測、或然與可能）",
        "tib": "srid (認識情態「容有/可能」)",
    },
    {
        "a": "𗫶", "zh": "住；停留；進行體助動詞（PROG）", "en": "stay, abide; progressive aspect auxiliary (PROG)",
        "vol": "both", "tr": "aux", "cls": "invariant",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "實義動詞：ABS + LOC + 𗫶「居住/停留」；虛化作進行體助動詞 V-𗫶（-PROG）及讓步句末 𘖑𗫶",
        "agr": "兼具不及物位置動詞與進行體助動詞雙重功能",
        "tib": "gnas / bzhugs / bzhin pa (安住 / 進行體)",
    },
    {
        "a": "𗣗", "b": "𘑹", "zh": "作；為；成為（輕動詞／迂說助動詞）", "en": "make, act as, become (periphrastic auxiliary)",
        "vol": "autonomous", "tr": "aux", "cls": "class4",
        "trigger": "Class IV 詞幹交替：A 幹 𗣗 (zjij²) ↔ B 幹 𘑹 (zji²)",
        "frame": "CAUS/APPL",
        "frameDetail": "N/V + 𗣗/𘑹（構成迂說動詞結構，功能近 𘃡/𗣬）",
        "tib": "byed / bgyid (自主「作/為」)",
    },
    {
        "a": "𗛈", "b": "𗄈", "zh": "生起；發起；令生（方向／始動助動詞）", "en": "arise, generate, produce (inchoative / causative)",
        "vol": "both", "tr": "vi/vt", "cls": "class1",
        "trigger": "Class I 詞幹交替：A 幹 𗛈 (śjwi¹) ↔ B 幹 𗄈 (śjwo¹)",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "佛典高頻核心詞（如「發菩提心」bskyed pa）：作及物自主「生起/發起」或迂說始動助動詞",
        "tib": "bskyed (自主「發起/生起」) / skye (非自主「生」)",
    },
    {
        "a": "𗗟", "zh": "將；將要（將來時助動詞 FUT）", "en": "will, shall (future auxiliary FUT)",
        "vol": "heteronomous", "tr": "aux", "cls": "invariant",
        "frame": "CAUS/APPL",
        "frameDetail": "V(非過去幹 Σ₁，如 𗶷𗧓𗗟「我將去」) + (AGR) + 𗗟（槽位 +2 將來時助動詞，絕不接 Class III 過去幹 Σ₂）",
        "agr": "極高頻將來時標記；與 Class III 時制交替動詞搭配時強制選擇非過去幹 Σ₁",
        "tib": "'gyur / par 'gyur (將來時助動詞)",
    },
]


# Heuristic linguistic classifier for corpus-attested non-curated verbs (using English + Chinese + empirical case frames)
HETERONOMOUS_HINTS = re.compile(
    r"(die|death|born|birth|grow|sleep|dream|forget|remember|know|understand|realize|hear|see|perceive|"
    r"fear|afraid|angry|sad|happy|joy|love|hate|regret|suffer|sick|ill|pain|hungry|thirsty|tired|cold|hot|"
    r"fall|drop|sink|melt|freeze|rot|decay|wither|cease|perish|disappear|vanish|exist|lack|have|possess|"
    r"obtain|get|gain|meet|encounter|resemble|seem|become|turn into|shine|bright|dark|heavy|light|full|"
    r"empty|high|low|long|short|wide|narrow|old|new|weak|strong|live|alive|bleed|sweat|burn|break|crack|"
    r"死|亡|生|長|夢|忘|記|知|懂|悟|聞|聽見|見|看|畏|懼|怕|怒|悲|喜|樂|愛|恨|悔|苦|病|痛|餓|渴|累|"
    r"墮|落|沉|融|凍|腐|枯|滅|消|亡|有|無|得|獲|遇|似|如|成|變|明|亮|暗|滿|空|老|病|痛|活|燃|裂|斷)",
    re.IGNORECASE,
)
AUTONOMOUS_HINTS = re.compile(
    r"(do|make|build|create|write|read|recite|speak|say|tell|ask|answer|call|shout|sing|praise|pray|bow|"
    r"offer|give|bestow|donate|send|bring|take|carry|hold|grasp|catch|seize|steal|rob|kill|slay|strike|"
    r"hit|beat|cut|sever|pierce|stab|shoot|throw|cast|push|pull|open|close|shut|bind|tie|untie|release|"
    r"eat|drink|feed|cook|brew|wash|clean|wear|put|place|set|hide|seek|search|look|watch|guard|protect|"
    r"defend|save|rescue|teach|learn|study|cultivate|practice|walk|run|go|come|enter|exit|climb|cross|"
    r"sit|stand|kneel|buy|sell|pay|divide|distribute|count|measure|judge|rule|govern|punish|forgive|"
    r"做|為|作|造|寫|讀|誦|說|言|告|問|答|呼|唱|讚|禮|拜|供|獻|給|賜|施|遣|送|取|執|持|捕|捉|奪|"
    r"殺|擊|打|割|斬|刺|射|投|推|拉|開|關|閉|縛|釋|放|吃|食|飲|喝|餵|煮|洗|穿|置|放|藏|尋|求|觀|"
    r"守|護|救|度|教|學|修|行|走|跑|去|往|來|入|出|登|渡|坐|立|跪|買|賣|分|計|量|判|治|罰|赦)",
    re.IGNORECASE,
)
DITRANSITIVE_HINTS = re.compile(
    r"(give|bestow|grant|donate|offer|hand over|present|tell|ask|teach|inform|show|feed|send|pay|lend|entrust|"
    r"給|予|賜|施|獻|告|問|教|示|餵|授|付|交|託|傳)",
    re.IGNORECASE,
)
MOTION_LOC_HINTS = re.compile(
    r"(go|come|walk|run|enter|exit|arrive|reach|return|flee|escape|dwell|live|stay|abide|sit|stand|lie|kneel|climb|descend|pass|cross|"
    r"去|往|來|行|走|跑|入|出|至|到|歸|回|逃|住|居|停|留|坐|立|臥|跪|登|降|過|越)",
    re.IGNORECASE,
)
INTRANSITIVE_HINTS = re.compile(
    r"(die|sleep|cry|weep|laugh|smile|sit|stand|lie|kneel|walk|run|go|come|arrive|return|flee|dwell|live|stay|"
    r"fall|sink|float|fly|bloom|grow|wither|rot|melt|freeze|shine|exist|cease|perish|become|remain|rest|wait|"
    r"死|睡|哭|泣|笑|坐|立|臥|跪|走|跑|去|來|至|歸|逃|住|居|停|墮|落|沉|浮|飛|長|枯|融|明|存|滅|變|休)",
    re.IGNORECASE,
)
TRANSITIVE_HINTS = re.compile(
    r"(make|do|build|create|kill|slay|hit|strike|beat|cut|sever|eat|drink|take|hold|grasp|catch|seize|steal|"
    r"see|hear|know|understand|love|hate|fear|seek|find|obtain|get|receive|protect|guard|save|rescue|read|write|"
    r"recite|praise|cultivate|practice|buy|sell|open|close|bind|untie|release|hide|place|put|burn|destroy|break|"
    r"做|作|造|殺|打|擊|割|斷|吃|食|飲|取|執|持|捕|奪|見|看|聞|聽|知|悟|愛|恨|懼|尋|得|獲|受|護|守|救|讀|寫|誦|讚|修|買|賣|開|閉|縛|釋|藏|置|焚|毀)",
    re.IGNORECASE,
)


# Classical Tibetan verbal volitionality indicators (Autonomous vs. Heteronomous)
TIB_AUTO_RE = re.compile(
    r"\b(?:byed|byas|bgyid|bgyis|bskyed|skyed|bsgom|sgom|sgrub|bsgrubs|spong|spangs|"
    r"ston|bstan|bshad|'chad|smra|smras|brjod|mchod|phyag\s*'tshal|sgrol|bsgral|"
    r"nyan|lta|blta|bltas|'dzin|bzung|gtong|btang|gsod|bsad|'gro|song|'ong|yong|"
    r"za|zos|'thung|btungs|ster|byin|sbyin|'jog|bzhag|len|blangs|sbed|sbas|'tshol|btsal|"
    r"'phen|'phangs|'phrog|phrogs|gcod|bcad|gcog|bcag|'ching|bcings|sreg|bsregs|"
    r"rku|brkus|sbyong|sbyangs|sel|bsal|'don|bton|srung|bsrungs|skyob|bskyabs|"
    r"slob|bslabs|'dri|dris|rgyag|brgyab|bzo|bzos|'bri|bris|klog|bklags|bsam|sems|"
    r"smon|'jug|bcug|bskor|skor|sdug|sdud|bsdus|dbye|phye|'gengs|bkang|bsten|rten)\b",
    re.IGNORECASE,
)
TIB_HET_RE = re.compile(
    r"\b(?:thos|mthong|thob|rtogs|shes|'chi|shi|'gyur|gyur|'byung|byung|skye|skyes|"
    r"grub|grol|bral|myong|snang|'dzad|zad|'gag|'gags|'bar|chad|chag|gang|stor|"
    r"yod|med|ldan|gnas|bzhugs|mchis|yin|min|dgos|nus|thub|srid|'dod|'jigs|skrag|"
    r"sdang|chags|dga'|skyo|brjed|dran|na|rgas|'khrul|'khor|ltung|lhung|lhuṅ|"
    r"nyams|rnyed|phrad|'phrad|mthun|'dra|zhi|grang|tsha|g\.yo)\b",
    re.IGNORECASE,
)


def parse_beaudoin_prefix_appendix(lib_dir: Path) -> dict[str, dict[str, Any]]:
    """
    Parse verified 13-directional-prefix collocations and semantic classes
    from the library's grammar monograph appendix (Tab. 28.1 - Tab. 28.28).
    """
    out: dict[str, dict[str, Any]] = collections.defaultdict(
        lambda: {"prefixes": collections.Counter(), "sem_classes": [], "gloss_fr": "", "gloss_zh": "", "leilin_freq": 0}
    )
    bm = lib_dir / "documents" / "pdf-beaudoin-tangoute" / "bilingual.md"
    if not bm.exists():
        return out
    lines = bm.read_text(encoding="utf-8", errors="ignore").splitlines()
    if len(lines) < 26750:
        return out

    cur_prefixes: list[str] = []
    cur_sem = ""
    is_freq_mode = False
    for ln in lines[26740:28900]:
        s = ln.strip()
        if s.startswith("Tab. 28.") or s.startswith("表 28."):
            found_p = [DIR_PREFIXES[ch] for ch in TANGUT_CH.findall(s) if ch in DIR_PREFIXES]
            cur_prefixes = list(dict.fromkeys(found_p))
            is_freq_mode = bool(re.search(r"28\.(?:1[7-9]|2[0-9])", s))
            cur_sem = ""
            continue
        if not cur_prefixes or "|" not in s:
            continue
        cols = [c.strip() for c in s.strip("|").split("|")]
        if len(cols) < 2 or set(cols[0]) <= {":", "-", " "} or re.match(r"^(?:classe|verbe|語義|動詞|sens)", cols[0], re.I):
            continue
        if not is_freq_mode and len(cols) >= 3:
            if cols[0]:
                cur_sem = cols[0]
            verb_col = cols[1]
            gloss_col = cols[2]
            vchars = TANGUT_CH.findall(verb_col)
            for vc in vchars:
                if vc in NON_VERB_PARTICLES or vc in DIR_PREFIXES:
                    continue
                rec = out[vc]
                for p_lbl in cur_prefixes:
                    rec["prefixes"][p_lbl] += 2
                if cur_sem and cur_sem not in rec["sem_classes"]:
                    rec["sem_classes"].append(cur_sem)
                if gloss_col:
                    if re.search(r"[\u4e00-\u9fff]", gloss_col) and not rec["gloss_zh"]:
                        rec["gloss_zh"] = gloss_col[:40]
                    elif not re.search(r"[\u4e00-\u9fff]", gloss_col) and not rec["gloss_fr"]:
                        rec["gloss_fr"] = gloss_col[:40]
        elif is_freq_mode:
            for idx_c, col in enumerate(cols):
                vchars = TANGUT_CH.findall(col)
                if len(vchars) == 1 and vchars[0] not in NON_VERB_PARTICLES and vchars[0] not in DIR_PREFIXES:
                    vc = vchars[0]
                    rec = out[vc]
                    freq_val = 1
                    for nc in cols[idx_c + 1 : idx_c + 3]:
                        m_num = re.search(r"\b(\d+)\b", nc)
                        if m_num:
                            freq_val = max(freq_val, int(m_num.group(1)))
                            break
                    for p_lbl in cur_prefixes[:1]:
                        rec["prefixes"][p_lbl] += min(freq_val, 20)
                    rec["leilin_freq"] += freq_val
    return out


def parse_xiazang_tibetan_verbs(lib_dir: Path) -> dict[str, dict[str, Any]]:
    """
    Extract verified Classical Tibetan Wylie verbal equivalents from the
    Tangut-Tibetan bilingual glossary (652 headwords).
    """
    out: dict[str, dict[str, Any]] = {}
    xz_path = lib_dir / "xiazang_buddhist_glossary_ocr.json"
    if not xz_path.exists():
        return out
    try:
        xz = json.loads(xz_path.read_text(encoding="utf-8"))
    except Exception:
        return out
    for h in xz.get("headwords", []):
        ch = (h.get("char") or "").strip()
        if not ch or len(ch) != 1 or not TANGUT_CH.match(ch):
            continue
        wylies: list[str] = []
        zhs: list[str] = []
        for s in h.get("senses", []):
            w = (s.get("wylie") or "").strip()
            z = (s.get("zh") or s.get("raw_zh") or "").strip()
            if w and w not in wylies and len(w) <= 36:
                wylies.append(w)
            if z and z not in zhs and len(z) <= 24:
                zhs.append(z)
        if not wylies:
            continue
        tib_joined = " / ".join(wylies[:3])
        is_auto = bool(TIB_AUTO_RE.search(tib_joined))
        is_het = bool(TIB_HET_RE.search(tib_joined))
        out[ch] = {
            "tib": tib_joined,
            "zh": "；".join(zhs[:3]),
            "tib_auto": is_auto,
            "tib_het": is_het,
        }
    return out


def infer_dimensions(
    ch: str,
    en: str,
    cn: str,
    cases: collections.Counter,
    negs: collections.Counter,
    caus_cnt: int,
    tib_info: dict[str, Any] | None = None,
    has_autob_prefix: bool = False,
) -> tuple[str, str, str, str]:
    """Return (volitionality, transitivity, case_frame, case_frame_detail)."""
    blob = f"{en} {cn}"
    is_auto = bool(AUTONOMOUS_HINTS.search(blob))
    is_het = bool(HETERONOMOUS_HINTS.search(blob))
    if "𘖑 PROH" in negs or has_autob_prefix:
        is_auto = True
    if tib_info:
        if tib_info.get("tib_auto") and not tib_info.get("tib_het"):
            is_auto, is_het = True, False
        elif tib_info.get("tib_het") and not tib_info.get("tib_auto"):
            is_auto, is_het = False, True
        elif tib_info.get("tib_auto") and tib_info.get("tib_het"):
            is_auto, is_het = True, True

    if is_auto and not is_het:
        vol = "autonomous"
    elif is_het and not is_auto:
        vol = "heteronomous"
    elif is_auto and is_het:
        vol = "both"
    else:
        vol = "autonomous" if cases.get("ERG", 0) > 0 else "both"

    is_dt = bool(DITRANSITIVE_HINTS.search(blob))
    is_tr = bool(TRANSITIVE_HINTS.search(blob)) or cases.get("ERG", 0) > 0
    is_intr = bool(INTRANSITIVE_HINTS.search(blob))
    is_mot = bool(MOTION_LOC_HINTS.search(blob))

    if is_dt:
        tr = "vdt"
        frame = "ERG/ABS-DAT-ABS"
        detail = "三價次位格（Secondative）：A(ERG 𘝦𘃡 / ABS) + 接受者/受話者(DAT 𗗙) + 客體(ABS)"
    elif is_tr and is_intr:
        tr = "vi/vt"
        if is_mot:
            frame = "ABS-LOC/ALL"
            detail = "不及物/及物雙用：ABS + LOC/ALL(𘕿/𘋩/𗅁/𗏣) 或 ERG/ABS + ABS"
        else:
            frame = "ERG-ABS/AntiERG"
            detail = "不及物/及物雙用：不及物取 ABS；及物取 ERG(𘝦𘃡)/ABS + ABS/AntiERG(𗗙)"
    elif is_tr:
        tr = "vt"
        if vol == "heteronomous":
            frame = "EXP-ABS/AntiERG"
            detail = "非自主及物經歷格框：EXP(ABS，藏譯偶作 𘝦𘃡) + 對象(ABS / AntiERG 𗗙)"
        else:
            frame = "ERG-ABS/AntiERG"
            detail = "分離作格及物格框：A(ABS 或 ERG 𘝦𘃡) + P(ABS 或有生/定指 AntiERG 𗗙)"
    elif is_mot:
        tr = "vi"
        frame = "ABS-LOC/ALL"
        detail = "位移／處所格框：ABS(主語) + LOC/ALL/ABL(𘕿/𘋩/𗅁/𘂤/𗏣/𘜘)"
    else:
        tr = "vi"
        frame = "ABS"
        detail = "一價不及物通格：ABS(主語)"

    if cases.get("COM", 0) >= 3 and cases.get("COM", 0) >= cases.get("AntiERG/DAT", 0) and tr != "vdt":
        frame = "ABS-COM"
        detail = "伴隨格構式：ABS + COM(𗑠) + V"

    return vol, tr, frame, detail


def quadrant_of(vol: str, tr: str) -> str:
    """Map (volitionality, transitivity) to the 4-way Volitionality x Transitivity matrix."""
    is_trans = tr in ("vt", "vdt", "vi/vt")
    if tr == "aux":
        return "aux"
    if is_trans:
        if vol == "heteronomous":
            return "tr_het"  # 及物非自主
        if vol == "autonomous":
            return "tr_auto"  # 及物自主
        return "tr_both"
    else:
        if vol == "heteronomous":
            return "intr_het"  # 不及物非自主
        if vol == "autonomous":
            return "intr_auto"  # 不及物自主
        return "intr_both"


def main() -> None:
    lib_dir = load_library_dir()

    # 1. Load tangut_chars.json & tangut_philology_ext.json.gz
    chars_raw = json.loads((REPO_ROOT / "docs" / "webdata" / "tangut_chars.json").read_text(encoding="utf-8"))
    char_info: dict[str, dict[str, str]] = {}
    for r in chars_raw:
        if len(r) >= 9:
            char_info[r[0]] = {
                "lfw": r[1],
                "four": r[2],
                "gx": r[3],
                "ghc": r[4],
                "rhyme": r[5],
                "en": r[7],
                "cn": r[8],
            }

    with gzip.open(REPO_ROOT / "docs" / "webdata" / "tangut_philology_ext.json.gz", "rt", encoding="utf-8") as f:
        ext = json.load(f)
    ext_verbs: dict[str, dict[str, str]] = {}
    for ch, arr in ext.get("c", {}).items():
        if len(arr) >= 7 and len(arr[6]) >= 3:
            pos = arr[6][2] or ""
            if (pos and "V" in pos.upper() and pos.upper() != "ADV") or pos == "AUX":
                ext_verbs[ch] = {
                    "pos": pos,
                    "en": arr[6][0] or "",
                    "kw": arr[6][1] or "",
                    "gx": arr[0][0] if len(arr[0]) > 0 else "",
                    "ghc": arr[0][1] if len(arr[0]) > 1 else "",
                    "lfw": arr[1][0] if len(arr[1]) > 0 else "",
                }

    # Load Han Xiaomang Chinese gloss summaries for richer Chinese verb definitions
    han_gloss: dict[str, str] = {}
    sqlite_candidates = [
        Path.home() / ".vyutpatti-dictionaries" / "tangut_dict_text.sqlite",
        lib_dir / "tangut_dict_text.sqlite",
    ]
    for sp in sqlite_candidates:
        if sp.exists():
            conn = sqlite3.connect(str(sp))
            for hw, gs in conn.execute("SELECT headword, gloss_summary FROM han_entries WHERE entry_type='head'").fetchall():
                if hw and gs:
                    han_gloss[hw] = gs
            conn.close()
            break

    # 2. Empirically profile all attested verbs in verified/imported gloss_cache.json
    verb_prof = collections.defaultdict(lambda: {
        "count": 0,
        "prefixes": collections.Counter(),
        "negs": collections.Counter(),
        "agrs": collections.Counter(),
        "cases": collections.Counter(),
        "sources": collections.Counter(),
        "caus": 0,
        "example": None,
    })

    curated_chars = set()
    for cv in CURATED_VERBS:
        curated_chars.add(cv["a"])
        if cv.get("b"):
            curated_chars.add(cv["b"])

    beaudoin_dirs = parse_beaudoin_prefix_appendix(lib_dir)
    xiazang_tibs = parse_xiazang_tibetan_verbs(lib_dir)
    print(f"Loaded {len(beaudoin_dirs)} directional-prefix verbs from grammar appendix & {len(xiazang_tibs)} Tibetan headword parallels.")

    all_candidate_verbs = (
        (set(ext_verbs.keys()) | set(beaudoin_dirs.keys())) - NON_VERB_PARTICLES
    ) | curated_chars

    for vch, binfo in beaudoin_dirs.items():
        if vch in NON_VERB_PARTICLES and vch not in curated_chars:
            continue
        p = verb_prof[vch]
        p["prefixes"].update(binfo["prefixes"])
        if binfo["leilin_freq"] > 0:
            p["count"] += min(binfo["leilin_freq"], 15)
        elif binfo["prefixes"]:
            p["count"] += 2

    ud_root = REPO_ROOT / "server" / "philology" / "ud_treebanks"
    if ud_root.exists():
        for conllu in ud_root.rglob("*.conllu"):
            if "Tangut" not in conllu.name and "tangut" not in str(conllu).lower():
                continue
            sent_lines: list[list[str]] = []
            for raw_ln in conllu.read_text(encoding="utf-8", errors="ignore").splitlines():
                if not raw_ln.strip():
                    if sent_lines:
                        sent_forms = "".join(r[1] for r in sent_lines if len(r) > 3)
                        has_erg = "𘝦𘃡" in sent_forms
                        has_obj = "𗗙" in sent_forms
                        has_ins = "𗳒" in sent_forms or "𗖵" in sent_forms
                        has_loc = any(c in sent_forms for c in ("𘕿", "𘋩", "𗅁", "𘂤", "𗀔", "𗯴", "𗏣"))
                        for r in sent_lines:
                            if len(r) > 3 and r[3] in ("VERB", "AUX"):
                                chars = TANGUT_CH.findall(r[1])
                                if len(chars) == 1 and chars[0] in all_candidate_verbs:
                                    p = verb_prof[chars[0]]
                                    p["count"] += 1
                                    if has_erg:
                                        p["cases"]["ERG"] += 1
                                    if has_obj:
                                        p["cases"]["AntiERG/DAT"] += 1
                                    if has_ins:
                                        p["cases"]["INS"] += 1
                                    if has_loc:
                                        p["cases"]["LOC"] += 1
                    sent_lines = []
                elif not raw_ln.startswith("#"):
                    parts = raw_ln.split("\t")
                    if len(parts) >= 4 and "-" not in parts[0]:
                        sent_lines.append(parts)

    gc_path = lib_dir / "gloss_cache.json"
    if gc_path.exists():
        gc = json.loads(gc_path.read_text(encoding="utf-8"))
        for _, v in gc.items():
            if v.get("status") == "draft":
                continue
            sd = v.get("sourceDoc", "")
            if "韓小忙" in sd or "李範文" in sd:
                continue
            md = v.get("markdown", "")
            gla = glc = ft = None
            for line in md.splitlines():
                s = line.strip()
                if s.startswith("\\gla "):
                    gla = s[5:].strip()
                elif s.startswith("\\glc "):
                    glc = s[5:].strip()
                elif s.startswith("\\ft "):
                    ft = s[4:].strip()
                elif s.startswith("```") and gla and glc:
                    has_erg = "𘝦𘃡" in gla or "=ERG" in glc or "=AGT" in glc or "ERG" in glc.split()
                    has_antierg = "𗗙" in gla or "AntiERG" in glc or "=PAT" in glc or "=DAT" in glc or "=OBJ" in glc
                    has_ins = "𗳒" in gla or "𗖵" in gla or "INS" in glc
                    has_loc = any(c in gla for c in ("𘕿", "𘋩", "𗅁", "𘂤", "𗀔", "𗯴", "𗏣"))
                    has_abl = "𘜘" in gla and "ABL" in glc
                    has_com = "𗑠" in gla

                    a_toks = gla.split()
                    c_toks = re.findall(r"\[[^\]]*\]|\S+", glc) if ("[" in glc and "]" in glc) else glc.split()
                    if len(a_toks) == len(c_toks):
                        for i, (at, ct) in enumerate(zip(a_toks, c_toks)):
                            chars = TANGUT_CH.findall(at)
                            if not chars:
                                continue
                            vch = pref = neg = agr_inline = None
                            has_caus_inline = False
                            idx_s = 0
                            idx_e = len(chars)
                            if idx_e - idx_s >= 2 and chars[idx_s] in DIR_PREFIXES:
                                pref = DIR_PREFIXES[chars[idx_s]]
                                idx_s += 1
                            if idx_e - idx_s >= 2 and chars[idx_s] in NEG_PREFIXES:
                                neg = NEG_PREFIXES[chars[idx_s]]
                                idx_s += 1
                            while idx_e - idx_s >= 2:
                                tail = chars[idx_e - 1]
                                if tail in AGR_SUFFIXES:
                                    agr_inline = AGR_SUFFIXES[tail]
                                    idx_e -= 1
                                elif tail in ("𗟻", "𗠔"):
                                    has_caus_inline = True
                                    idx_e -= 1
                                elif tail in ("𘂆", "𗫂", "𘃞", "𗗂", "𘄢", "𗌭", "𘅍", "𗇋", "𘏚", "𗦇", "𗗟", "𗭪", "𗫶"):
                                    idx_e -= 1
                                else:
                                    break
                            core = chars[idx_s:idx_e]
                            if len(core) == 2 and core[0] == core[1] and core[0] in all_candidate_verbs:
                                vch = core[0]
                            elif len(core) == 1 and core[0] in all_candidate_verbs:
                                vch = core[0]
                                if not pref and not neg and i > 0:
                                    prev = "".join(TANGUT_CH.findall(a_toks[i - 1]))
                                    if prev in DIR_PREFIXES:
                                        pref = DIR_PREFIXES[prev]
                                    elif prev in NEG_PREFIXES:
                                        neg = NEG_PREFIXES[prev]

                            if vch:
                                p = verb_prof[vch]
                                p["count"] += 1
                                if pref:
                                    p["prefixes"][pref] += 1
                                if neg:
                                    p["negs"][neg] += 1
                                if agr_inline:
                                    p["agrs"][agr_inline] += 1
                                if has_caus_inline:
                                    p["caus"] += 1
                                if i + 1 < len(a_toks):
                                    nxt = "".join(TANGUT_CH.findall(a_toks[i + 1]))
                                    if nxt in AGR_SUFFIXES:
                                        p["agrs"][AGR_SUFFIXES[nxt]] += 1
                                    if nxt in ("𗟻", "𗠔"):
                                        p["caus"] += 1
                                if has_erg:
                                    p["cases"]["ERG"] += 1
                                if has_antierg:
                                    p["cases"]["AntiERG/DAT"] += 1
                                if has_ins:
                                    p["cases"]["INS"] += 1
                                if has_loc:
                                    p["cases"]["LOC"] += 1
                                if has_abl:
                                    p["cases"]["ABL"] += 1
                                if has_com:
                                    p["cases"]["COM"] += 1
                                if p["example"] is None and ft and len(gla) <= 75 and "[?]" not in gla and "OCR 預標註草稿" not in ft:
                                    ft_clean = re.sub(r"[（(][^）)]*(?:引自|apud|Jacques|Beaudoin|Nie|Gong|Kepping|Zhang|Solonin|Ma|Ji|Wei Shu|Cxj)[^）)]*[）)][⁰¹²³⁴⁵⁶⁷⁸⁹]*", "", ft).strip()
                                    ft_clean = re.sub(r"\s*/\s*.*$", "", ft_clean).strip()
                                    if ft_clean and not re.search(r"Jacques|Beaudoin|Solonin|Ji Yue|Yue Ji|HANDOUT|apud", ft_clean, re.I):
                                        p["example"] = {
                                            "tangut": gla.replace(" ", "")[:55],
                                            "chinese": ft_clean[:100],
                                        }
                    gla = glc = ft = None

    print(f"Profiled {len(verb_prof)} attested Tangut verbs from verified/imported corpus.")

    # 3. Assemble final verb dictionary entries
    entries: list[dict[str, Any]] = []
    seen_stems: set[str] = set()

    def get_readings(ch: str) -> tuple[str, str, str]:
        ci = char_info.get(ch, {})
        ev = ext_verbs.get(ch, {})
        gx = ci.get("gx") or ev.get("gx") or ""
        ghc = ci.get("ghc") or ev.get("ghc") or ""
        rhyme = ci.get("rhyme") or ""
        return gx, ghc, rhyme

    def merge_prof(ch_a: str, ch_b: str | None = None) -> dict[str, Any]:
        p1 = verb_prof.get(ch_a)
        p2 = verb_prof.get(ch_b) if ch_b else None
        cnt = (p1["count"] if p1 else 0) + (p2["count"] if p2 else 0)
        prefs = collections.Counter()
        negs = collections.Counter()
        agrs = collections.Counter()
        cases = collections.Counter()
        srcs = collections.Counter()
        caus = 0
        ex = None
        for p in (p1, p2):
            if not p:
                continue
            prefs.update(p["prefixes"])
            negs.update(p["negs"])
            agrs.update(p["agrs"])
            cases.update(p["cases"])
            srcs.update(p["sources"])
            caus += p["caus"]
            if ex is None and p["example"]:
                ex = p["example"]
        return {
            "count": cnt,
            "prefixes": [k for k, _ in prefs.most_common(4)],
            "negs": [k for k, _ in negs.most_common(3)],
            "agrs": [k for k, _ in agrs.most_common(3)],
            "cases": {k: v for k, v in cases.most_common(5)},
            "sources": [k for k, _ in srcs.most_common(3)],
            "caus": caus,
            "example": ex,
        }

    # 3a. Curated Gold Core Verbs
    for cv in CURATED_VERBS:
        a = cv["a"]
        b = cv.get("b")
        seen_stems.add(a)
        if b:
            seen_stems.add(b)
        gx_a, ghc_a, rhyme_a = get_readings(a)
        prof = merge_prof(a, b)
        obj: dict[str, Any] = {
            "a": a,
            "gxA": gx_a,
            "ghcA": ghc_a,
            "rhymeA": rhyme_a,
            "zh": cv["zh"],
            "en": cv["en"],
            "vol": cv["vol"],
            "tr": cv["tr"],
            "quad": quadrant_of(cv["vol"], cv["tr"]),
            "cls": cv["cls"],
            "frame": cv["frame"],
            "frameDetail": cv["frameDetail"],
            "curated": True,
            "freq": prof["count"],
        }
        if b:
            gx_b, ghc_b, rhyme_b = get_readings(b)
            obj["b"] = b
            obj["gxB"] = gx_b
            obj["ghcB"] = ghc_b
            obj["rhymeB"] = rhyme_b
        if cv.get("trigger"):
            obj["trigger"] = cv["trigger"]
        if cv.get("agr"):
            obj["agr"] = cv["agr"]
        if cv.get("tib"):
            obj["tib"] = cv["tib"]
        elif a in xiazang_tibs:
            obj["tib"] = xiazang_tibs[a]["tib"]
        if cv.get("deriv"):
            obj["deriv"] = cv["deriv"]
        if cv.get("note"):
            obj["note"] = cv["note"]
        if prof["prefixes"]:
            obj["dirs"] = prof["prefixes"]
        if prof["negs"]:
            obj["negs"] = prof["negs"]
        if prof["agrs"]:
            obj["agrAtt"] = prof["agrs"]
        if prof["cases"]:
            obj["caseStats"] = prof["cases"]
        if prof["caus"] > 0:
            obj["causAtt"] = prof["caus"]
        if prof["example"]:
            obj["ex"] = prof["example"]
        entries.append(obj)

    # 3b. Corpus- & Grammar-Appendix-Attested Invariant / Weak Verbs
    for ch, p in sorted(verb_prof.items(), key=lambda x: -x[1]["count"]):
        if ch in seen_stems or ch in NON_VERB_PARTICLES:
            continue
        in_beaudoin = ch in beaudoin_dirs and bool(beaudoin_dirs[ch]["prefixes"])
        if ch not in ext_verbs and not in_beaudoin:
            continue
        if p["count"] < 2 and not in_beaudoin:
            continue
        ev = ext_verbs.get(ch, {})
        ci = char_info.get(ch, {})
        binfo = beaudoin_dirs.get(ch, {})
        tinfo = xiazang_tibs.get(ch)
        en = ev.get("en") or ci.get("en") or binfo.get("gloss_fr") or ""
        hg = han_gloss.get(ch, "")
        PROPER_NOISE_RE = re.compile(r"(?:城|山|水|州|县|縣|河|国|國|人名|地名|姓|讹|訛|声|聲|氏|公|侯|王|帝|子|尼正|则成|柿子|师旷|师涓|寺|宫|宮|寨|关|關)$")
        cn_parts = [
            x.strip()
            for x in re.split(r"[；;]", hg)
            if x.strip()
            and 1 <= len(x.strip()) <= 4
            and not re.search(r"[》〉「」0-9（）()\[\]]", x)
            and not PROPER_NOISE_RE.search(x.strip())
            and not (len(x.strip()) >= 3 and x.strip()[0] in "真永年来源六名柿师赵钱孙李周吴郑王陈张刘黄杨")
        ]
        cn_parts.sort(key=lambda z: (0 if len(z) <= 2 else 1))
        cn = "；".join(cn_parts[:4]) if cn_parts else (binfo.get("gloss_zh") or (tinfo["zh"] if tinfo else "") or ci.get("cn") or "")
        if not cn and not en:
            continue
        has_autob = "𗌽 AUTOB(DIR1)" in p["prefixes"]
        vol, tr, frame, frame_detail = infer_dimensions(
            ch, en, cn, p["cases"], p["negs"], p["caus"], tib_info=tinfo, has_autob_prefix=has_autob
        )
        gx_a, ghc_a, rhyme_a = get_readings(ch)
        seen_stems.add(ch)

        obj = {
            "a": ch,
            "gxA": gx_a,
            "ghcA": ghc_a,
            "rhymeA": rhyme_a,
            "zh": cn or en,
            "en": en,
            "vol": vol,
            "tr": tr,
            "quad": quadrant_of(vol, tr),
            "cls": "invariant",
            "frame": frame,
            "frameDetail": frame_detail,
            "curated": False,
            "freq": p["count"],
        }
        if tinfo and tinfo.get("tib"):
            obj["tib"] = tinfo["tib"]
        if binfo.get("sem_classes"):
            sem_txt = " / ".join(binfo["sem_classes"][:2])
            if has_autob:
                obj["note"] = f"趨向語義類：{sem_txt}；搭配自利及物前綴 𗌽 djɨ²-。"
            else:
                obj["note"] = f"趨向語義類：{sem_txt}。"
        if p["prefixes"]:
            obj["dirs"] = [k for k, _ in p["prefixes"].most_common(4)]
        if p["negs"]:
            obj["negs"] = [k for k, _ in p["negs"].most_common(3)]
        if p["agrs"]:
            obj["agrAtt"] = [k for k, _ in p["agrs"].most_common(3)]
        if p["cases"]:
            obj["caseStats"] = {k: v for k, v in p["cases"].most_common(5)}
        if p["caus"] > 0:
            obj["causAtt"] = p["caus"]
        if p["example"]:
            obj["ex"] = p["example"]
        entries.append(obj)

    # Sort: curated first (ordered by stem class importance + freq), then corpus-attested by freq
    cls_rank = {"class1": 0, "class2": 1, "class3": 2, "class4": 3, "class5": 4, "voicing": 5, "tense_vowel": 6, "invariant": 7}
    entries.sort(key=lambda e: (0 if e["curated"] else 1, cls_rank.get(e["cls"], 9) if e["curated"] else 0, -e["freq"], e["a"]))

    vol_counts = collections.Counter(e["vol"] for e in entries)
    tr_counts = collections.Counter(e["tr"] for e in entries)
    quad_counts = collections.Counter(e["quad"] for e in entries)
    cls_counts = collections.Counter(e["cls"] for e in entries)
    frame_counts = collections.Counter(e["frame"] for e in entries)

    payload = {
        "version": "1.0.0",
        "title": "西夏語動詞檢索 Verbinator",
        "titleEn": "Tangut Verbinator",
        "totalEntries": len(entries),
        "curatedCount": sum(1 for e in entries if e["curated"]),
        "alternatingCount": sum(1 for e in entries if e.get("b")),
        "withDirPrefix": sum(1 for e in entries if e.get("dirs")),
        "withTibetan": sum(1 for e in entries if e.get("tib")),
        "volitionality": dict(vol_counts),
        "transitivity": dict(tr_counts),
        "quadrants": dict(quad_counts),
        "classes": dict(cls_counts),
        "frames": dict(frame_counts),
        "entries": entries,
    }

    for p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_verb_dictionary.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_verb_dictionary.json",
    ):
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"Wrote {p} ({p.stat().st_size / 1024:.1f} KB)")

    print("\n=== 《西夏語動詞詞典》 Summary ===")
    print(f"Total verbs        : {len(entries)}")
    print(f"Curated core       : {payload['curatedCount']}")
    print(f"Stem A/B pairs     : {payload['alternatingCount']}")
    print(f"With DIR prefixes  : {payload['withDirPrefix']}")
    print(f"With Tibetan equiv : {payload['withTibetan']}")
    print(f"Volitionality      : {dict(vol_counts)}")
    print(f"Transitivity       : {dict(tr_counts)}")
    print(f"4-Way Matrix       : {dict(quad_counts)}")
    print(f"Morph Classes      : {dict(cls_counts)}")
    print(f"Case Frames        : {dict(frame_counts)}")


if __name__ == "__main__":
    main()

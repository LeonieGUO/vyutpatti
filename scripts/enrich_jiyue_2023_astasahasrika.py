#!/usr/bin/env python3
"""
Enrich Vyutpatti's Tangut Buddhist Lexicon (`tangut_buddhist_lexicon.json`) and
Tangut Verbinator (`tangut_verb_dictionary.json`) with systematically verified
four-language (Tangut–Tibetan–Sanskrit–Chinese) attestations from the Tangut
*Aṣṭasāhasrikā Prajñāpāramitā* (*Adhimānaparivarta*, §§1–112; Ji Yue 2023).

- Preserves 100% of existing curated entries and Verbinator `v3-14slot` fields
  (`dirFlex`, `dirNote`, `tplSlot`, `withDirFlex`, `dirFlexCounts`, `tplSlotCounts`).
- Recomputes aggregate statistics cleanly and writes both `docs/webdata/` and
  `client/public/webdata/`.
- Idempotent: safe to re-run without duplicating entries or source tags.
"""

from __future__ import annotations

import collections
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
SOURCE_LABEL = "《八千頌般若經》"


def load_char_table() -> dict[str, tuple[str, str, str]]:
    """Return char -> (gx, ghc, rhyme) from docs/webdata/tangut_chars.json."""
    path = REPO_ROOT / "docs" / "webdata" / "tangut_chars.json"
    rows = json.loads(path.read_text(encoding="utf-8"))
    out: dict[str, tuple[str, str, str]] = {}
    for row in rows:
        if isinstance(row, list) and len(row) >= 6:
            out[row[0]] = (row[3] or "", row[4] or "", row[5] or "")
    return out


def compute_readings(word: str, cmap: dict[str, tuple[str, str, str]]) -> tuple[str, str]:
    gx_parts: list[str] = []
    ghc_parts: list[str] = []
    for ch in word:
        gx, ghc, _ = cmap.get(ch, ("", "", ""))
        if gx:
            gx_parts.append(gx)
        if ghc:
            ghc_parts.append(ghc)
    return " ".join(gx_parts), " ".join(ghc_parts)


# ---------------------------------------------------------------------------
# 1. Curated 80 Four-Language Buddhist Terms from §§1–112 (Ji Yue 2023)
# ---------------------------------------------------------------------------
JIYUE_BUDDHIST_TERMS: list[dict[str, Any]] = [
    {
        "t": "𗗽𘓳",
        "zh": "具壽；尊者（藏式意譯「壽全」）",
        "lit": "壽全",
        "tib": "tshe dang ldan pa",
        "skt": "āyuṣmat",
        "en": "venerable; long-lived one (Tibetan-style calque)",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "意譯藏語 tshe dang ldan pa（具壽，梵 āyuṣmat），用於尊稱阿難等長老比丘（《八千頌般若經・增上慢品》§1）。",
        "ex": {
            "tangut": "𗅉𘐡𗯵𘟣𗰛𘗽𘓳𗩾𘚻𗗙𘌽𗍊𘒣𘘣",
            "chinese": "再者，世尊對尊者阿難這樣說道：",
            "source": "《八千頌般若經》§1",
        },
    },
    {
        "t": "𗩾𘚻",
        "zh": "阿難；普喜（藏式意譯）",
        "lit": "普喜",
        "tib": "kun dga' bo",
        "skt": "Ānanda",
        "en": "Ānanda (Tibetan-style calque: universal joy)",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "直譯藏語 kun dga' bo（普喜），為判斷藏傳底本西夏佛經的標誌性藏式詞彙（《八千頌般若經・增上慢品》§§1–111）。",
        "ex": {
            "tangut": "𗩾𘚻𘒣𗯵𘟣𗰛𘕣𗍊𘏞𘛛𗹡𗹬𘜶𗹡𗹬𘋩𗢞𘊄𘄭𗫳𗄼",
            "chinese": "阿難問：世尊，惡魔會對怎樣的菩薩摩訶薩懷傷害之心而來？",
            "source": "《八千頌般若經》§15",
        },
    },
    {
        "t": "𗠁𘟛𗳌𗋟𗫡",
        "zh": "般若波羅蜜多（藏式意譯「勝慧彼岸至」）",
        "lit": "勝慧彼岸至",
        "tib": "shes rab kyi pha rol tu phyin pa",
        "skt": "Prajñāpāramitā",
        "en": "Perfection of Wisdom (Tibetan-style calque)",
        "cat": "madhyamaka",
        "st": "bilingual-pair",
        "pair": ["𘄒𘎑𘏞𗓽𗕥𗸰"],
        "note": "直譯藏語 shes rab kyi pha rol tu phyin pa（勝慧到彼岸），《八千頌般若經・增上慢品》核心術語（§§2, 6, 8, 18, 19, 22, 23, 32, 34, 48）。",
        "ex": {
            "tangut": "𗩾𘚻𗓱𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗠁𘟛𗳌𗋟𗫡𗫦𗠁𘟛𗳌𗋟𗫡𗆫𗠁𘟛𗳌𗋟𗫡𘞂𘅍",
            "chinese": "阿難，當菩薩摩訶薩學習般若波羅蜜多、思惟般若波羅蜜多、修習般若波羅蜜多的時候，",
            "source": "《八千頌般若經》§2",
        },
    },
    {
        "t": "𘕕𗡞𘜶𗡞𗯨𗐯",
        "zh": "三千大千世界",
        "lit": "三千大千世界",
        "tib": "stong gsum gyi stong chen po'i 'jig rten gyi khams",
        "skt": "trisāhasramahāsāhasra-lokadhātu",
        "en": "trichiliocosm; three-thousand-fold great chiliocosm",
        "cat": "terms",
        "st": "general",
        "note": "佛教宇宙觀三千大千世界，見《八千頌般若經・增上慢品》§3。",
        "ex": {
            "tangut": "𗩾𘚻𘕕𗡞𘜶𗡞𗯨𗐯𗅁𗱕𗢞𘊄𗄊𘌽𗍊𗆼𗄈",
            "chinese": "阿難，三千大千世界內的諸惡魔，都產生了這樣的疑惑：",
            "source": "《八千頌般若經》§3",
        },
    },
    {
        "t": "𗢞𘊄",
        "zh": "惡魔；魔波旬",
        "lit": "魔惡",
        "tib": "bdud sdig can",
        "skt": "māraḥ pāpīyān",
        "en": "Māra the Evil One",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "對譯藏語 bdud sdig can（梵 māraḥ pāpīyān），《八千頌般若經・增上慢品》貫穿全品之主要干擾者（§§3, 7, 9, 13, 15, 17, 44, 55, 69 等）。",
        "ex": {
            "tangut": "𗱕𗢞𘊄𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗗙𘄭𗫳",
            "chinese": "諸惡魔惱害菩薩摩訶薩，",
            "source": "《八千頌般若經》§9",
        },
    },
    {
        "t": "𗙏𗓁𗼻",
        "zh": "聲聞地",
        "lit": "聲聞地",
        "tib": "nyan thos kyi sa",
        "skt": "śrāvakabhūmi",
        "en": "stage/level of the Śrāvaka",
        "cat": "terms",
        "st": "general",
        "note": "對譯藏語 nyan thos kyi sa、梵語 śrāvakabhūmi，見《八千頌般若經・增上慢品》§4。",
    },
    {
        "t": "𘞪𗫨𗼻",
        "zh": "獨覺地；辟支佛地",
        "lit": "獨覺地",
        "tib": "rang sangs rgyas kyi sa",
        "skt": "pratyekabuddhabhūmi",
        "en": "stage/level of the Pratyekabuddha",
        "cat": "terms",
        "st": "general",
        "note": "對譯藏語 rang sangs rgyas kyi sa、梵語 pratyekabuddhabhūmi，見《八千頌般若經・增上慢品》§4。",
    },
    {
        "t": "𘞌𗎘",
        "zh": "實際；真實邊際",
        "lit": "實際",
        "tib": "yang dag pa'i mtha'",
        "skt": "bhūtakoṭi",
        "en": "limit of reality; true reality-limit",
        "cat": "madhyamaka",
        "st": "tibetan-calque",
        "note": "般若學核心名相「實際」，對應藏語 yang dag pa'i mtha'、梵語 bhūtakoṭi（《八千頌般若經・增上慢品》§4）。",
    },
    {
        "t": "𗩾𗨁𘞌𗒘𗩾𘃪𘏞𘛛",
        "zh": "無上正等菩提；阿耨多羅三藐三菩提",
        "lit": "最上實真究竟菩提",
        "tib": "bla na med pa yang dag par rdzogs pa'i byang chub",
        "skt": "anuttarā samyaksaṃbodhi",
        "en": "unsurpassed complete and perfect awakening",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "《八千頌般若經・增上慢品》固定標準譯語（§§5, 11, 45, 93, 111, 112），以「最上實真究竟菩提」對應藏文 bla na med pa yang dag par rdzogs pa'i byang chub。",
        "ex": {
            "tangut": "𘌽𗫂𗩾𗨁𘞌𗒘𗩾𘃪𘏞𘛛𗏣𗈲𗈜𘃞𘘣",
            "chinese": "這個菩薩就遠離了無上正等菩提。",
            "source": "《八千頌般若經》§45",
        },
    },
    {
        "t": "𗌮𗙼𗩾𘃪𗭼𘏋",
        "zh": "現等覺；正等覺成佛",
        "lit": "實前究竟明滿",
        "tib": "mngon par rdzogs par sangs rgyas",
        "skt": "abhisaṃbuddha",
        "en": "fully and completely awakened",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "逐素對譯藏語 mngon par rdzogs par sangs rgyas（梵 abhisaṃ-√budh），見《八千頌般若經・增上慢品》§§5, 93, 112。",
        "ex": {
            "tangut": "𗉮𘃛𗩾𗨁𘞌𗒘𗩾𘃪𘏞𘛛𗌮𗙼𗩾𘃪𗭼𘏋𘕥𘃞",
            "chinese": "立刻就能證得無上正等菩提。",
            "source": "《八千頌般若經》§112",
        },
    },
    {
        "t": "𘓠𗪆𗂐𗉛",
        "zh": "悲慮刺惱；憂箭刺心之苦",
        "lit": "悲慮刺惱",
        "tib": "mya ngan gyi zug rngu",
        "skt": "śoka-śalya-viddha",
        "en": "pierced by the dart of sorrow",
        "cat": "common",
        "st": "tibetan-calque",
        "note": "對譯梵語複合詞 śoka-śalya-viddha-「被憂傷之箭刺入」、藏語 mya ngan gyi zug rngus zug pa（《八千頌般若經・增上慢品》§7）。",
        "ex": {
            "tangut": "𗩾𘚻𗋕𗱕𗢞𘊄𘓠𗪆𗂐𗉛𗄈",
            "chinese": "阿難，那些惡魔生起了彷彿被悲傷憂慮刺入般的煩惱。",
            "source": "《八千頌般若經》§7",
        },
    },
    {
        "t": "𗂐𗉛",
        "zh": "刺惱；毒箭刺痛",
        "lit": "刺＋惱",
        "tib": "zug rngu",
        "skt": "śalya",
        "en": "piercing pain; dart of affliction",
        "cat": "common",
        "st": "tibetan-calque",
        "note": "由「刺」與「惱」構成的並列佛典詞，對譯藏語 zug rngu、梵語 śalya（《八千頌般若經・增上慢品》§7 及 §4.4.1 考釋）。",
    },
    {
        "t": "𗘈𗆮",
        "zh": "退懈；退失精進",
        "lit": "懈退",
        "tib": "zad par 'gyur",
        "skt": "avalīyeta",
        "en": "fall back; lose resolve",
        "cat": "common",
        "st": "general",
        "note": "指菩薩退失菩提心與精進力（《八千頌般若經・增上慢品》§11）。",
    },
    {
        "t": "𗵫𗈀",
        "zh": "流星隕落；星墜",
        "lit": "星墜",
        "tib": "skar mda' ltung ba",
        "skt": "ulkāpāta",
        "en": "falling meteors",
        "cat": "common",
        "st": "general",
        "note": "對應藏譯 B 系統 skar mda' ltung ba、梵語 ulkā-pāta-，魔軍製造之怖畏幻象（《八千頌般若經・增上慢品》§12）。",
        "ex": {
            "tangut": "𗴒𗃬𗟻𗰭𗏣𗵫𗈀𗜐𘔅𗲓𗍊𘟀𗟻",
            "chinese": "使他畏懼，讓他看到十方的流星墜落，如同火炬迸發一樣。",
            "source": "《八千頌般若經》§12",
        },
    },
    {
        "t": "𗜐𘔅",
        "zh": "火炬；天火熾燃",
        "lit": "火炬",
        "tib": "me thar ba",
        "skt": "digdāha",
        "en": "blazing torch; fiery glow on the horizon",
        "cat": "common",
        "st": "general",
        "note": "對應藏語 me thar ba / 'thor ba、梵語 digdāha（《八千頌般若經・增上慢品》§12）。",
    },
    {
        "t": "𘟠𗤶",
        "zh": "信解心；信愛之心",
        "lit": "愛心",
        "tib": "mos pa'i sems",
        "skt": "adhimukti-citta",
        "en": "mind of resolute faith / conviction",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 mos pa'i sems、梵語 adhimukti-citta（《八千頌般若經・增上慢品》§16）。",
        "ex": {
            "tangut": "𗯵𘟣𗰛𘒣𗩾𘚻𗔉𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗠁𘟛𗳌𗫡𘎪𗓁𘅍𘟠𗤶𗅋𗄈𗌭",
            "chinese": "世尊說：阿難，如果有些菩薩摩訶薩在聽到般若波羅蜜多的論說時，沒有生起信愛之心，",
            "source": "《八千頌般若經》§16",
        },
    },
    {
        "t": "𗍫𗀄",
        "zh": "二端；猶豫疑惑（首鼠兩端）",
        "lit": "二端",
        "tib": "yid gnyis",
        "skt": "vimati",
        "en": "doubt; hesitation; two-mindedness",
        "cat": "common",
        "st": "general",
        "note": "《八千頌般若經・增上慢品》§19 作 𗍫𗀄𗦾「首鼠兩端」，對應藏語 yid gnyis（二意）、梵語 vimati，反映「二」與「懷疑」之共詞現象（§4.4.2 考釋）。",
        "ex": {
            "tangut": "𘌽𗠁𘟛𗳌𗋟𗫡𗗙𘟂𗅔𘘣𗆼𗄈𗍫𗀄𗦾",
            "chinese": "產生了「這般若波羅蜜多究竟是不是這樣」的疑惑，猶豫不定。",
            "source": "《八千頌般若經》§19",
        },
    },
    {
        "t": "𗩴𗄻𗹬",
        "zh": "善知識",
        "lit": "善知識",
        "tib": "dge ba'i bshes gnyen",
        "skt": "kalyāṇamitra",
        "en": "spiritual friend; virtuous mentor",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 dge ba'i bshes gnyen、梵語 kalyāṇamitra（《八千頌般若經・增上慢品》§21）。",
        "ex": {
            "tangut": "𗅉𗩾𘚻𗋕𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗩴𗄻𗹬𗑠𗈲𗈜𘊄𗑟𗑠𗦍𗹝",
            "chinese": "再者阿難，菩薩摩訶薩遠離善知識，而親近惡友；",
            "source": "《八千頌般若經》§21",
        },
    },
    {
        "t": "𘊄𗑟",
        "zh": "惡友；惡知識",
        "lit": "惡朋黨",
        "tib": "sdig pa'i grogs po",
        "skt": "pāpamitra",
        "en": "evil friend; unwholesome companion",
        "cat": "terms",
        "st": "general",
        "note": "與善知識 𗩴𗄻𗹬 相對，對應藏語 sdig pa'i grogs po、梵語 pāpamitra（《八千頌般若經・增上慢品》§21）。",
    },
    {
        "t": "𗓰𗩾𗓰𗎫",
        "zh": "甚深處；甚深法性",
        "lit": "深最深性",
        "tib": "zab mo zab mo'i gnas",
        "skt": "gambhīrāṇi gambhīrāṇi sthānāni",
        "en": "profoundest places / profound nature of Dharma",
        "cat": "madhyamaka",
        "st": "tibetan-calque",
        "note": "直譯藏語 zab mo zab mo'i gnas、梵語 gambhīrāṇi gambhīrāṇi sthānāni（《八千頌般若經・增上慢品》§22）。",
        "ex": {
            "tangut": "𗠁𘟛𗳌𗋟𗫡𘎪𘂤𗓰𗩾𗓰𗎫𗅋𗨉𗖵𗅋𗥤𗌭",
            "chinese": "因為不聽般若波羅蜜多論說中的甚深處，所以就不知道；如果這樣，",
            "source": "《八千頌般若經》§22",
        },
    },
    {
        "t": "𗣼𗹙",
        "zh": "正法",
        "lit": "正法",
        "tib": "dam pa'i chos",
        "skt": "saddharma",
        "en": "true Dharma",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 dam pa'i chos、梵語 saddharma；《八千頌般若經・增上慢品》§25 作 𗣼𗹙𗅔（非正法 / asaddharma）。",
    },
    {
        "t": "𗖰𗚩",
        "zh": "經藏；契經",
        "lit": "經典",
        "tib": "mdo sde",
        "skt": "sūtrānta",
        "en": "sūtra basket; scriptures",
        "cat": "texts",
        "st": "general",
        "note": "對應藏語 mdo sde、梵語 sūtrānta（《八千頌般若經・增上慢品》§36）。",
        "ex": {
            "tangut": "𗱕𗖰𗚩𘂤𗌮𗆐𘝶𗦜𘙇𘎪𗍊𗧓𗫈𗾫𗤶𗅋𗄈",
            "chinese": "按照諸經藏中如來所說的那樣，我現在也沒有產生（對般若波羅蜜多的）想法。",
            "source": "《八千頌般若經》§36",
        },
    },
    {
        "t": "𗌮𗆐",
        "zh": "如來",
        "lit": "如來",
        "tib": "de bzhin gshegs pa",
        "skt": "Tathāgata",
        "en": "Tathāgata; Thus-Come One",
        "cat": "terms",
        "st": "general",
        "note": "佛陀十號之一，對應藏語 de bzhin gshegs pa、梵語 Tathāgata（《八千頌般若經・增上慢品》§36）。",
    },
    {
        "t": "𗧘𘕉",
        "zh": "義味；法味",
        "lit": "義味",
        "tib": "ro",
        "skt": "āsvāda",
        "en": "savor of meaning; taste of the Dharma",
        "cat": "common",
        "st": "general",
        "note": "對應藏語 ro、梵語 āsvāda（《八千頌般若經・增上慢品》§37）。",
        "ex": {
            "tangut": "𗧓𘌽𗗙𗼗𗓰𗅋𗥤𗧘𘕉𗅋𘑬𘙐",
            "chinese": "我尚且還沒領悟它的深淺，也不知道它的義味；",
            "source": "《八千頌般若經》§37",
        },
    },
    {
        "t": "𗘺𗑗𘝦",
        "zh": "寂靜行；遠離住",
        "lit": "寂靜行",
        "tib": "dben par gnas pa",
        "skt": "viveka-vihāra",
        "en": "dwelling in solitude / secluded conduct",
        "cat": "meditation",
        "st": "tibetan-calque",
        "note": "與「混雜行」𘉅𗋅𘝦 相對，對應藏語 dben par gnas pa、梵語 viveka-vihāra（《八千頌般若經・增上慢品》§42）。",
        "ex": {
            "tangut": "𗧓𗘺𗑗𘝦𗖵𗫻𘈒𘆄𗘺𗑗𘝦𗖵𗅋𗫻",
            "chinese": "我安住在寂靜行中，其他菩薩沒有安住在寂靜行中。",
            "source": "《八千頌般若經》§42",
        },
    },
    {
        "t": "𗘺𗑗",
        "zh": "寂靜；遠離",
        "lit": "寂靜",
        "tib": "dben pa",
        "skt": "viveka",
        "en": "solitude; quiescence; seclusion",
        "cat": "meditation",
        "st": "general",
        "note": "對應藏語 dben pa、梵語 viveka（《八千頌般若經・增上慢品》§§42–43）。",
    },
    {
        "t": "𗦻𗏇",
        "zh": "名字；名號",
        "lit": "名字",
        "tib": "ming",
        "skt": "nāma",
        "en": "name",
        "cat": "common",
        "st": "general",
        "note": "與「族姓」𘓈𘞗、「修習功德」𘞂𘉐 並列（《八千頌般若經・增上慢品》§46）。",
    },
    {
        "t": "𘓈𘞗",
        "zh": "族姓；種姓",
        "lit": "根種",
        "tib": "rus",
        "skt": "gotra",
        "en": "lineage; clan; spiritual family",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 rus、梵語 gotra（《八千頌般若經・增上慢品》§46）。",
    },
    {
        "t": "𘞂𘉐",
        "zh": "頭陀功德；修習功德",
        "lit": "習功",
        "tib": "sbyangs pa'i yon tan",
        "skt": "dhutaguṇa",
        "en": "ascetic qualities; dhuta virtues",
        "cat": "vinaya",
        "st": "tibetan-calque",
        "note": "直譯藏語 sbyangs pa'i yon tan（梵 dhutaguṇa「頭陀功德」），見《八千頌般若經・增上慢品》§46。",
        "ex": {
            "tangut": "𗅉𗩾𘚻𘏞𘛛𗹡𗹬𗦻𗏇𘓈𘞗𘞂𘉐𘆄𘎪𗓁𘅍",
            "chinese": "再者阿難，菩薩聽到稱讚其名字、族姓和頭陀功德的話時，",
            "source": "《八千頌般若經》§46",
        },
    },
    {
        "t": "𗡡𗕎𗹙",
        "zh": "柔軟善法",
        "lit": "軟柔法",
        "tib": "des pa dge ba'i chos",
        "skt": "peśala kalyāṇadharma",
        "en": "gentle and wholesome qualities",
        "cat": "common",
        "st": "general",
        "note": "對應藏語 des pa dge ba'i chos、梵語 peśala kalyāṇadharma（《八千頌般若經・增上慢品》§47）。",
    },
    {
        "t": "𗅋𗳜𗆮",
        "zh": "不退轉；阿鞞跋致",
        "lit": "不退還",
        "tib": "phyir mi ldog pa",
        "skt": "avinivartanīya",
        "en": "irreversible (on the Bodhisattva path)",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "對應藏語 phyir mi ldog pa、梵語 avinivartanīya（《八千頌般若經・增上慢品》§48）。",
        "ex": {
            "tangut": "𗳱𗗙𗅋𗳜𗆮𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗠁𘟛𗳌𗋟𗫡𗹢𗭍𘕣𘜘",
            "chinese": "他沒有什麼不退轉菩薩摩訶薩修行般若波羅蜜多的功德，",
            "source": "《八千頌般若經》§48",
        },
    },
    {
        "t": "𗣼𘉐",
        "zh": "功德",
        "lit": "德功",
        "tib": "yon tan",
        "skt": "guṇa",
        "en": "virtue; merit; good quality",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 yon tan、梵語 guṇa（《八千頌般若經・增上慢品》§§49–50）。",
    },
    {
        "t": "𗉛𗔊",
        "zh": "煩惱瞋怒",
        "lit": "煩惱＋憤怒",
        "tib": "nyon mongs pa",
        "skt": "kleśa",
        "en": "affliction; defilement and anger",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 nyon mongs pa、梵語 kleśa（《八千頌般若經・增上慢品》§50）。",
    },
    {
        "t": "𘝵𗡙𘉑𘊋",
        "zh": "自讚毀他",
        "lit": "己讚頌他詆毀",
        "tib": "bdag la stod cing gzhan la smod",
        "skt": "ātmānam utkrośayati parān paṃsayati",
        "en": "praising oneself and disparaging others",
        "cat": "vinaya",
        "st": "general",
        "note": "菩薩戒重要戒相之一，見《八千頌般若經・增上慢品》§51。",
        "ex": {
            "tangut": "𗧓𘕣𗿷𗹙𗫂𗍳𘆄𗅋𗿷𘘣𘝵𗡙𘉑𘊋",
            "chinese": "「我所有的這些法，你們都沒有。」——這就是自讚毀他。",
            "source": "《八千頌般若經》§51",
        },
    },
    {
        "t": "𗢞𗎭",
        "zh": "魔宮",
        "lit": "魔宮",
        "tib": "bdud kyi gnas",
        "skt": "māra-bhavana",
        "en": "abode/palace of Māra",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 bdud kyi gnas、梵語 māra-bhavana（《八千頌般若經・增上慢品》§§53, 62）。",
        "ex": {
            "tangut": "𗢞𗎭𗅋𗲠𘜶𘘍𗷩𗅋𗹪",
            "chinese": "魔宮不會空了，大地獄也不會毀壞了；",
            "source": "《八千頌般若經》§53",
        },
    },
    {
        "t": "𘜶𘘍𗷩",
        "zh": "大地獄",
        "lit": "大地獄",
        "tib": "sems can dmyal ba chen po",
        "skt": "mahāniraya",
        "en": "great hell",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 sems can dmyal ba chen po、梵語 mahāniraya（《八千頌般若經・增上慢品》§§53, 62）。",
    },
    {
        "t": "𘆶𘁜",
        "zh": "傍生；畜生",
        "lit": "牲畜",
        "tib": "byol song",
        "skt": "tiryagyoni",
        "en": "animal realm; animals",
        "cat": "terms",
        "st": "general",
        "note": "三惡趣之一，對應藏語 byol song、梵語 tiryañc / tiryagyoni（《八千頌般若經・增上慢品》§§54, 62）。",
    },
    {
        "t": "𘘍𘋨",
        "zh": "閻魔王；獄帝",
        "lit": "獄帝",
        "tib": "gshin rje",
        "skt": "Yama",
        "en": "Yama, Lord of Hell",
        "cat": "terms",
        "st": "general",
        "note": "通常對應藏語 gshin rje、梵語 Yama（《八千頌般若經・增上慢品》§54 對勘）。",
    },
    {
        "t": "𗐯𘘌𗢛",
        "zh": "餓鬼界",
        "lit": "界骷髏鬼",
        "tib": "yi dags kyi yul",
        "skt": "pretaviṣaya",
        "en": "realm of hungry ghosts",
        "cat": "terms",
        "st": "general",
        "note": "三惡趣之一，對應藏語 yi dags kyi yul、梵語 pretaviṣaya（《八千頌般若經・增上慢品》§54）。",
    },
    {
        "t": "𘘌𗢛",
        "zh": "餓鬼",
        "lit": "骷髏鬼",
        "tib": "yi dags",
        "skt": "preta",
        "en": "hungry ghost; preta",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 yi dags、梵語 preta（《八千頌般若經・增上慢品》§62）。",
    },
    {
        "t": "𘓱𗅔",
        "zh": "非天；阿修羅",
        "lit": "天非",
        "tib": "lha ma yin",
        "skt": "asura",
        "en": "demigod; asura (calque: non-god)",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "直譯藏語 lha ma yin（梵 asura），見《八千頌般若經・增上慢品》§§54, 62。",
    },
    {
        "t": "𗪲𗒐",
        "zh": "加持；招受",
        "lit": "招受",
        "tib": "byin gyis rlob",
        "skt": "adhiṣṭhāna",
        "en": "blessing; empowerment; supernormal influence",
        "cat": "terms",
        "st": "general",
        "note": "《八千頌般若經・增上慢品》§55 對應藏譯 A 系統 byin gyis rlob、梵語 adhiṣṭhāsyati（魔力加持／攝持）。",
    },
    {
        "t": "𘔮𘟠",
        "zh": "利養；貪愛財物",
        "lit": "財愛",
        "tib": "rnyed pa",
        "skt": "lābha",
        "en": "material gain; attachment to wealth",
        "cat": "vinaya",
        "st": "general",
        "note": "與「恭敬侍奉」𘒇𗷾 並稱「利養恭敬」（lābha-satkāra），見《八千頌般若經・增上慢品》§55。",
    },
    {
        "t": "𘒇𗷾",
        "zh": "恭敬；侍奉",
        "lit": "侍奉",
        "tib": "bkur sti",
        "skt": "satkāra",
        "en": "honor; veneration; service",
        "cat": "vinaya",
        "st": "general",
        "note": "對應藏語 bkur sti、梵語 satkāra（《八千頌般若經・增上慢品》§55）。",
    },
    {
        "t": "𗑗𘓟",
        "zh": "淨信",
        "lit": "淨信",
        "tib": "dad pa",
        "skt": "śraddhā",
        "en": "pure faith; lucid confidence",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 dad pa、梵語 śraddhā（《八千頌般若經・增上慢品》§57）。",
        "ex": {
            "tangut": "𗳱𗗙𗮅𘓐𗨉𗨙𗑗𘓟𗤶𗄈",
            "chinese": "眾人聽聞領受之後，生起淨信之心。",
            "source": "《八千頌般若經》§57",
        },
    },
    {
        "t": "𗋕𗖵",
        "zh": "真如（《八千頌般若經》特譯〈其依〉）",
        "lit": "其依",
        "tib": "de bzhin nyid",
        "skt": "tathatva",
        "en": "suchness; thusness (unusual literal calque in Astasahasrika)",
        "cat": "madhyamaka",
        "st": "tibetan-calque",
        "note": "佛典中「真如」常譯為 𗌮𗒘，但《八千頌般若經・增上慢品》§59 以 𗋕𗖵〈其依〉特譯藏語 de bzhin nyid、梵語 tathatva-。",
        "ex": {
            "tangut": "𗋕𗖵𗅋𗫦𗋕𗖵𗅋𗸐𗋕𗖵𗅋𗹢𘞂𘃞",
            "chinese": "不學真如，不精勤於真如，也不修習真如。",
            "source": "《八千頌般若經》§59",
        },
    },
    {
        "t": "𗋕𗡶",
        "zh": "真如（《八千頌般若經》特譯〈其順〉）",
        "lit": "其順",
        "tib": "de bzhin nyid",
        "skt": "tathatā",
        "en": "suchness; thusness (unusual literal calque in Astasahasrika)",
        "cat": "madhyamaka",
        "st": "tibetan-calque",
        "note": "《八千頌般若經・增上慢品》§60 以 𗋕𗡶〈其順〉特譯藏語 de bzhin nyid、梵語 tathatā（同 §59 之 𗋕𗖵）。",
    },
    {
        "t": "𗉛𗷫",
        "zh": "煩惱",
        "lit": "煩惱",
        "tib": "nyon mongs pa",
        "skt": "kleśa",
        "en": "affliction; mental defilement",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 nyon mongs pa、梵語 kleśa（《八千頌般若經・增上慢品》§60）。",
    },
    {
        "t": "𗤶𗰜",
        "zh": "心相續；本心",
        "lit": "心本",
        "tib": "sems kyi rgyud",
        "skt": "citta-saṃtāna",
        "en": "mind-stream; mental continuum",
        "cat": "yogacara",
        "st": "tibetan-calque",
        "note": "對應藏語 sems kyi rgyud、梵語 citta-saṃtāna（《八千頌般若經・增上慢品》§61）。",
    },
    {
        "t": "𘝅𗉷",
        "zh": "顛倒",
        "lit": "顛倒",
        "tib": "phyin ci log",
        "skt": "viparyasta",
        "en": "inverted; perverted (view/mind)",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 phyin ci log、梵語 viparyasta（《八千頌般若經・增上慢品》§61）。",
    },
    {
        "t": "𘛽𗟲𗉣𘈽",
        "zh": "身語意業",
        "lit": "身語意業",
        "tib": "lus dang ngag dang yid kyi las",
        "skt": "kāya-vāg-manas-karma",
        "en": "actions of body, speech, and mind",
        "cat": "terms",
        "st": "general",
        "note": "三業合稱，對應藏語 lus dang ngag dang yid kyi las（《八千頌般若經・增上慢品》§61）。",
        "ex": {
            "tangut": "𗋕𘆄𘌽𗍊𗤶𗰜𘝅𗉷𘛽𗟲𗉣𘈽𘃡𘃡𗄑𗄑𗅋𘟠",
            "chinese": "他們像這樣心相續顛倒，對一切身語意所造之業都不喜歡，",
            "source": "《八千頌般若經》§61",
        },
    },
    {
        "t": "𗶻𘚻",
        "zh": "隨喜",
        "lit": "隨喜",
        "tib": "rab tu dga' ba",
        "skt": "pramudita",
        "en": "rejoicing; great joy",
        "cat": "common",
        "st": "general",
        "note": "對應藏語 rab tu dga' ba、梵語 pramudita（《八千頌般若經・增上慢品》§§44, 63）。",
    },
    {
        "t": "𗙏𗓁𗒛",
        "zh": "聲聞乘",
        "lit": "聲聞乘",
        "tib": "nyan thos kyi theg pa",
        "skt": "śrāvakayāna",
        "en": "Śrāvaka vehicle",
        "cat": "terms",
        "st": "general",
        "note": "三乘之一，對應藏語 nyan thos kyi theg pa、梵語 śrāvakayāna（《八千頌般若經・增上慢品》§§64, 77, 98）。",
    },
    {
        "t": "𘞪𗫨𗒛",
        "zh": "獨覺乘；緣覺乘",
        "lit": "獨覺乘",
        "tib": "rang sangs rgyas kyi theg pa",
        "skt": "pratyekabuddhayāna",
        "en": "Pratyekabuddha vehicle",
        "cat": "terms",
        "st": "general",
        "note": "三乘之一，對應藏語 rang sangs rgyas kyi theg pa、梵語 pratyekabuddhayāna（《八千頌般若經・增上慢品》§77）。",
    },
    {
        "t": "𘏞𘛛𗹡𗹬𗒛",
        "zh": "菩薩乘",
        "lit": "菩提勇識乘",
        "tib": "byang chub sems dpa'i theg pa",
        "skt": "bodhisattvayāna",
        "en": "Bodhisattva vehicle",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "對應藏語 byang chub sems dpa'i theg pa、梵語 bodhisattvayāna（《八千頌般若經・增上慢品》§§68, 77, 78, 82, 100）。",
    },
    {
        "t": "𘈘𘈘𗷖",
        "zh": "數取趣；補特伽羅（直譯「時時趣」）",
        "lit": "時時趣",
        "tib": "gang zag",
        "skt": "pudgala",
        "en": "person; individual; pudgala",
        "cat": "terms",
        "st": "general",
        "note": "以「時時趣」（屢屢趣入諸趣）意譯梵語 pudgala（漢譯「數取趣」、藏譯 gang zag），高頻見於《八千頌般若經・增上慢品》§§64, 68, 77, 78, 80–82, 98, 100。",
        "ex": {
            "tangut": "𗩾𘚻𗙏𗓁𗒛𗫻𘞪𗫨𗒛𗫻𘏞𘛛𗹡𗹬𗒛𗫻𘈘𘈘𗷖𘆄𗗙𗧓𗣈𗈜𘟣𗹙𘙇𘀽𗧓",
            "chinese": "阿難，對於安住聲聞乘、獨覺乘與菩薩乘的諸位補特伽羅，我都宣說了有出離之法。",
            "source": "《八千頌般若經》§77",
        },
    },
    {
        "t": "𗩴𗾖𘈷",
        "zh": "善男子",
        "lit": "善男子",
        "tib": "rigs kyi bu",
        "skt": "kulaputra",
        "en": "son of a good family; noble son",
        "cat": "terms",
        "st": "general",
        "note": "佛典常見稱謂，對應藏語 rigs kyi bu、梵語 kulaputra（《八千頌般若經・增上慢品》§67）。",
        "ex": {
            "tangut": "𘌽𗩴𗾖𘈷𗫂𗄑𗄑𘄡𗑠𗈲𗄑𗄑𘄡𗏣𗦍𗹝𗅋𗫻𘃞",
            "chinese": "這個善男子遠離一切智，不住在親近一切智的地方。",
            "source": "《八千頌般若經》§67",
        },
    },
    {
        "t": "𗄑𗄑𘄡",
        "zh": "一切智",
        "lit": "一切智",
        "tib": "thams cad mkhyen pa nyid",
        "skt": "sarvajñatā",
        "en": "omniscience; all-knowledge",
        "cat": "madhyamaka",
        "st": "general",
        "note": "般若經核心佛果德目，對應藏語 thams cad mkhyen pa nyid、梵語 sarvajñatā（《八千頌般若經・增上慢品》§§67, 70, 72, 110）。",
    },
    {
        "t": "𘐆𗒐",
        "zh": "授記",
        "lit": "傳受",
        "tib": "lung bstan pa",
        "skt": "vyākaraṇa",
        "en": "prophecy (of future Buddhahood)",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 lung bstan pa、梵語 vyākaraṇa；《八千頌般若經・增上慢品》§71 對舉 𘐆𗒐𗷝𘜘（未得授記）與 𘐆𗒐𘜘（已得授記）。",
        "ex": {
            "tangut": "𗅉𗩾𘚻𘐆𗒐𗷝𘜘𘏞𘛛𗹡𗹬𘜶𗹡𗹬𘐆𗒐𘜘𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗑠𗑸𗉜",
            "chinese": "再者阿難，未得授記的菩薩摩訶薩與已得授記的菩薩摩訶薩互相爭鬥，",
            "source": "《八千頌般若經》§71",
        },
    },
    {
        "t": "𗬢𘗌",
        "zh": "堅固甲冑；大誓鎧甲",
        "lit": "堅甲",
        "tib": "go cha",
        "skt": "saṃnāha",
        "en": "armor (of great Bodhisattva resolve)",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 go cha、梵語 saṃnāha，喻菩薩披精進大誓鎧甲（《八千頌般若經・增上慢品》§§72, 75, 81）。",
        "ex": {
            "tangut": "𗩾𘚻𗋕𘈘𘈘𗷖𗫂𗫸𗋕𘜔𗑱𗀅𘞌𗬢𘗌𗔛𗳒𗫻𘃞",
            "chinese": "阿難，這樣的人歷經那麼多劫，仍須一直披著堅固的鎧甲安住。",
            "source": "《八千頌般若經》§81",
        },
    },
    {
        "t": "𗣈𗈜",
        "zh": "出離",
        "lit": "出離",
        "tib": "nges par 'byung ba",
        "skt": "niḥsaraṇa",
        "en": "emancipation; going forth / escape from fault",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 nges par 'byung ba、梵語 niḥsaraṇa（《八千頌般若經・增上慢品》§§74, 77, 80, 97）。",
        "ex": {
            "tangut": "𗩾𘚻𘌽𗫂𗧓𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗣈𗈜𘟂𘘣",
            "chinese": "阿難，我說這樣的菩薩摩訶薩是有出離之法的。",
            "source": "《八千頌般若經》§97",
        },
    },
    {
        "t": "𘎼𘎪",
        "zh": "懺悔；發露懺悔",
        "lit": "棄言",
        "tib": "so sor bshags pa / mthol tshangs",
        "skt": "pratideśanā",
        "en": "confession (of offenses)",
        "cat": "vinaya",
        "st": "general",
        "note": "對應藏譯 A 系統 mthol tshangs、B 系統 so sor bshags pa、梵語 pratideśayati（《八千頌般若經・增上慢品》§§79, 83）。",
        "ex": {
            "tangut": "𘎼𘎪𘎼𘎪𗅉𘕋𗍓𗏡𗧗𗧯𘌽𗍊𗤶𗄈",
            "chinese": "如果一再發露懺悔，又懺悔罪過，之後重新受持戒律，並這樣思惟：",
            "source": "《八千頌般若經》§83",
        },
    },
    {
        "t": "𗧗𗧯",
        "zh": "受戒；持戒律儀",
        "lit": "禁執",
        "tib": "sdom pa 'dzin",
        "skt": "saṃvara",
        "en": "undertaking vows / moral restraint",
        "cat": "vinaya",
        "st": "general",
        "note": "對應藏語 sdom pa 'dzin、梵語 saṃvarāya pratipadyate（《八千頌般若經・增上慢品》§83）。",
    },
    {
        "t": "𗧟𗲄",
        "zh": "結恨；隨眠怨結",
        "lit": "恨結",
        "tib": "khon du 'dzin",
        "skt": "anuśaya-baddha",
        "en": "harboring resentment; bound by latent tendencies",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 khon du 'dzin、梵語 anuśaya-baddha（《八千頌般若經・增上慢品》§79）。",
        "ex": {
            "tangut": "𘔼𗅋𘎼𘎪𗫸𗅋𗧗𗧟𗲄𗌭",
            "chinese": "如果不發露懺悔，之後也不受持律儀，仍然心懷怨結，",
            "source": "《八千頌般若經》§79",
        },
    },
    {
        "t": "𗹬𘟣",
        "zh": "有情；眾生",
        "lit": "情有",
        "tib": "sems can",
        "skt": "sattva",
        "en": "sentient being",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "直譯藏語 sems can（梵 sattva），見《八千頌般若經・增上慢品》§§84, 86, 93, 99。",
    },
    {
        "t": "𗌗𗋻",
        "zh": "橋梁；渡橋",
        "lit": "度橋",
        "tib": "zam pa",
        "skt": "saṃkrama",
        "en": "bridge (for crossing over sentient beings)",
        "cat": "common",
        "st": "general",
        "note": "菩薩發願成為度化一切眾生之橋梁（《八千頌般若經・增上慢品》§86）。",
        "ex": {
            "tangut": "𗧓𗹬𘟣𗄑𗄑𗗙𗌗𗋻𗍊𘗐𗨻",
            "chinese": "願我成為度化一切眾生的橋梁，",
            "source": "《八千頌般若經》§86",
        },
    },
    {
        "t": "𗠁𗤶",
        "zh": "勝意；殊勝意樂",
        "lit": "勝心",
        "tib": "lhag pa'i bsam pa",
        "skt": "adhyāśaya",
        "en": "superior intention; lofty resolve",
        "cat": "terms",
        "st": "tibetan-calque",
        "note": "《八千頌般若經・增上慢品》§92 寫本塗改處原被誤錄為 𗠁𘟛（勝慧），據藏文 lhag pa'i bsam pa、梵文 adhyāśaya 校定為 𗠁𗤶「勝意」。",
    },
    {
        "t": "𗴴𘛇",
        "zh": "安樂資具",
        "lit": "樂具",
        "tib": "bde ba'i yo byad",
        "skt": "sukhopadhāna",
        "en": "requisites of happiness",
        "cat": "common",
        "st": "tibetan-calque",
        "note": "對應藏語 bde ba'i yo byad、梵語 sukhopadhāna（《八千頌般若經・增上慢品》§93）。",
    },
    {
        "t": "𘍞𗘺",
        "zh": "般涅槃；圓寂",
        "lit": "圓寂",
        "tib": "yongs su mya ngan las 'das pa",
        "skt": "parinirvāṇa",
        "en": "complete nirvāṇa; parinirvāṇa",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 yongs su mya ngan las 'das pa、梵語 parinirvāṇa（《八千頌般若經・增上慢品》§93）。",
        "ex": {
            "tangut": "𗴴𘛇𗄑𗄑𗳒𗱕𗹬𘟣𗗙𗴴𗨙𘍞𗘺𘜘𗟻𗦇𘟂",
            "chinese": "應當以一切安樂資具令諸眾生快樂，並使他們證得般涅槃。",
            "source": "《八千頌般若經》§93",
        },
    },
    {
        "t": "𗤷𗀔𘙌𗧊",
        "zh": "命難；生命障礙",
        "lit": "命上登（起障礙）",
        "tib": "srog gi bar chad byed",
        "skt": "jīvitāntarāya",
        "en": "danger to life; life-threatening obstacle",
        "cat": "vinaya",
        "st": "general",
        "note": "固定表達，對應藏語 srog gi bar chad byed、梵語 jīvitāntarāya（《八千頌般若經・增上慢品》§96）。",
        "ex": {
            "tangut": "𗓱𗤷𗀔𘙌𗧊𘂆𘛒𗀍𗤶𗅋𗛈𗧓𗕣𘍦𗅋𗜓",
            "chinese": "即便面臨生命危險，我也不應生起雜亂之心，也不會顯現慍怒之色。",
            "source": "《八千頌般若經》§96",
        },
    },
    {
        "t": "𘛒𗀍𗤶",
        "zh": "雜亂心；瞋擾之心",
        "lit": "雜亂心",
        "tib": "'khrugs pa'i sems",
        "skt": "kṣobha",
        "en": "agitated or disturbed mind",
        "cat": "meditation",
        "st": "general",
        "note": "對應藏語 'khrugs par bya / 'gyur、梵語 kṣobha（《八千頌般若經・增上慢品》§§95, 96, 99）。",
    },
    {
        "t": "𗀚𘘚",
        "zh": "導師",
        "lit": "導師",
        "tib": "ston pa",
        "skt": "śāstṛ",
        "en": "Teacher; spiritual guide (epithet of the Buddha)",
        "cat": "terms",
        "st": "general",
        "note": "佛陀尊號之一，對應藏語 ston pa、梵語 śāstṛ（《八千頌般若經・增上慢品》§§101–102）。",
        "ex": {
            "tangut": "𗱕𘏞𘛛𗹡𗹬𘜶𗹡𗹬𘆄𗗙𘂆𗀚𘘚𗑠𗈪𗅲𗆫𗦇",
            "chinese": "對於諸位菩薩摩訶薩，也應當將他們想成和導師一樣。",
            "source": "《八千頌般若經》§102",
        },
    },
    {
        "t": "𘈩𗒛",
        "zh": "一乘",
        "lit": "一乘",
        "tib": "theg pa gcig",
        "skt": "ekayāna",
        "en": "One Vehicle",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 theg pa gcig、梵語 ekayāna（《八千頌般若經・增上慢品》§103）。",
        "ex": {
            "tangut": "𘌽𗱕𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗫂𗧓𗑠𗅋𘁟𘈩𗒛𘕿𘃽",
            "chinese": "這些菩薩摩訶薩和我一起趣入同一不異之乘。",
            "source": "《八千頌般若經》§103",
        },
    },
    {
        "t": "𗈪𗵘",
        "zh": "一道",
        "lit": "一道",
        "tib": "lam gcig",
        "skt": "ekamārga",
        "en": "One Path",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 lam gcig、梵語 ekamārga（《八千頌般若經・增上慢品》§104）。",
    },
    {
        "t": "𗯮𗒛",
        "zh": "同乘；相應之乘",
        "lit": "同乘",
        "tib": "theg pa mthun pa",
        "skt": "samayāna",
        "en": "same/shared vehicle",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 theg pa mthun pa、梵語 samayāna（《八千頌般若經・增上慢品》§106）。",
    },
    {
        "t": "𗫦𘏚",
        "zh": "學處；所應學之法",
        "lit": "學處",
        "tib": "bslab par bya ba",
        "skt": "śikṣitavya",
        "en": "training precepts; what is to be learned",
        "cat": "vinaya",
        "st": "general",
        "note": "《八千頌般若經・增上慢品》§107 以 𗫦𘏚 對應藏語將來時名物化 bslab pa、梵語必要分詞 śikṣitavyam。",
        "ex": {
            "tangut": "𗋕𘆄𗫦𘏚𘕿𗧓𘂆𗋕𗖵𗫦𗧓",
            "chinese": "對於他們所應學習的學處，我也同樣照著學習。",
            "source": "《八千頌般若經》§107",
        },
    },
    {
        "t": "𘉅𗋅𘝦",
        "zh": "混雜行；間雜住",
        "lit": "雜混行",
        "tib": "'dres par gnas pa",
        "skt": "vyavakīrṇa-vihāra",
        "en": "mixed/crowded dwelling (opposite of secluded dwelling)",
        "cat": "meditation",
        "st": "tibetan-calque",
        "note": "與「寂靜行」𗘺𗑗𘝦 相對，對應藏語 'dres par gnas pa、梵語 vyavakīrṇa-vihāra（《八千頌般若經・增上慢品》§§109–110）。",
        "ex": {
            "tangut": "𗓱𗋕𘆄𘉅𗋅𘝦𗖵𗫻𗌭𗧓𘉅𗋅𘝦𗖵𗅋𗫻𗦇",
            "chinese": "如果他們安住在混雜行中，我不應當安住在混雜行中。",
            "source": "《八千頌般若經》§109",
        },
    },
    {
        "t": "𗦁𗄿",
        "zh": "障礙；障難",
        "lit": "損害障礙",
        "tib": "bar chad",
        "skt": "antarāya",
        "en": "obstacle; impediment",
        "cat": "terms",
        "st": "general",
        "note": "對應藏語 bar chad、梵語 antarāya（《八千頌般若經・增上慢品》§111）。",
        "ex": {
            "tangut": "𗩾𘚻𗋕𗫦𗇋𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗗙𗩾𗨁𘞌𗒘𗩾𘃪𘏞𘛛𘕿𗦁𗄿𗤋",
            "chinese": "阿難，這樣修學的菩薩摩訶薩，對於無上正等菩提就沒有任何障礙了。",
            "source": "《八千頌般若經》§111",
        },
    },
    {
        "t": "𗣃𘝇",
        "zh": "善妙；合適",
        "lit": "句順",
        "tib": "legs pa / mdzes pa",
        "skt": "sādhu",
        "en": "good; proper; fitting",
        "cat": "common",
        "st": "general",
        "note": "佛典常用詞，對應藏語 legs（好）／mdzes（美）、梵語 sādhu（《八千頌般若經・增上慢品》§90 對勘）。",
    },
    {
        "t": "𗈪𗡶",
        "zh": "俱；一起",
        "lit": "一順",
        "tib": "lhan cig",
        "skt": "sārdham",
        "en": "together with",
        "cat": "common",
        "st": "tibetan-calque",
        "note": "佛典中通常對應藏語 lhan cig、梵語 sārdham（《八千頌般若經・增上慢品》§64 對勘）。",
    },
]

# ---------------------------------------------------------------------------
# 2. Curated 50 Tangut Verb Enrichments & New Entries from §§1–112 (Ji Yue 2023)
# ---------------------------------------------------------------------------
JIYUE_VERBS: list[dict[str, Any]] = [
    # --- 8 NEW Verbs ---
    {
        "a": "𘄭",
        "zh": "傷；惱害（常組 𘄭𗫳 對譯 ḥtshe bar byed / viheṭhā）",
        "en": "harm, injure, harass",
        "vol": "autonomous",
        "tr": "vt",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS/ERG) + PAT(𗗙) + 𘄭𗫳；《八千頌般若經》多見 𗢞𘊄……𗗙𘄭𗫳「惡魔惱害（菩薩）」。",
        "tib": "'tshe bar byed (自主「惱害」)",
        "note": "《八千頌般若經・增上慢品》§§9, 13, 15, 17, 20, 24, 31, 40 高頻作複合動詞 𘄭𗫳，對應藏語 'tshe bar byed、梵語 viheṭhām upasaṃharati。",
        "ex": {
            "tangut": "𗱕𗢞𘊄𘏞𘛛𗹡𗹬𘜶𗹡𗹬𗗙𘄭𗫳",
            "chinese": "諸惡魔惱害菩薩摩訶薩，",
            "source": "《八千頌般若經》§9",
        },
    },
    {
        "a": "𗘈",
        "zh": "懈；退懈（𗘈𗆮𗟻 = 使退失精進）",
        "en": "slacken, lose resolve, fall back",
        "vol": "heteronomous",
        "tr": "vi",
        "frame": "ABS",
        "frameDetail": "S(ABS) + 𗘈𗆮（接使動後綴 𗟻 增價為他動使役）。",
        "tib": "zad par 'gyur (非自主「耗盡退失」)",
        "note": "《八千頌般若經・增上慢品》§11 作 𗘈𗆮𗟻「使其退懈」，對應藏語 zad par 'gyur、梵語 avalīyeta。",
    },
    {
        "a": "𘁞",
        "zh": "圓滿；完成（𘁞𘃪𗟻 = 使願望圓滿）",
        "en": "fulfill, complete, perfect",
        "vol": "autonomous",
        "tr": "vt",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A + Theme(ABS) + 𘁞𘃪𗟻（常配使動後綴 𗟻）。",
        "tib": "rdzogs par byed (自主「使圓滿」)",
        "note": "《八千頌般若經・增上慢品》§§28, 30 作 𘁞𘃪𗟻，對應藏語 rdzogs par byed、梵語 paripūrayati。",
        "ex": {
            "tangut": "𗋕𘆄𗫂𗧓𗗙𘓞𘅣𘁞𘃪𗟻𘖑𗩱",
            "chinese": "但他們都不能使我的願望圓滿實現。",
            "source": "《八千頌般若經》§28",
        },
    },
    {
        "a": "𘑬",
        "zh": "知；品味；領會（𗧘𘕉𗅋𘑬 = 不知義味）",
        "en": "taste, savor, apprehend",
        "vol": "heteronomous",
        "tr": "vt",
        "frame": "EXP-ABS/AntiERG",
        "frameDetail": "EXP(ABS) + STIMULUS(ABS) + 𘑬（非意願認知／品味感知）。",
        "tib": "myong (非自主「感受／品味」)",
        "note": "《八千頌般若經・增上慢品》§37 作 𗧘𘕉𗅋𘑬，對應藏語 ro mi myong、梵語 āsvādaṃ na labhe。",
        "ex": {
            "tangut": "𗧓𘌽𗗙𗼗𗓰𗅋𗥤𗧘𘕉𗅋𘑬𘙐",
            "chinese": "我尚且還沒領悟它的深淺，也不知道它的義味；",
            "source": "《八千頌般若經》§37",
        },
    },
    {
        "a": "𘊋",
        "zh": "詆毀；毀謗（𘝵𗡙𘉑𘊋 = 自讚毀他）",
        "en": "disparage, slander, criticize",
        "vol": "autonomous",
        "tr": "vt",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS) + PAT(𘉑「他」/𗗙) + 𘊋。",
        "tib": "smod (自主「譏毀」)",
        "note": "《八千頌般若經・增上慢品》§51 𘝵𗡙𘉑𘊋「自讚毀他」，對應藏語 gzhan la smod、梵語 parān paṃsayati。",
        "ex": {
            "tangut": "𗧓𘕣𗿷𗹙𗫂𗍳𘆄𗅋𗿷𘘣𘝵𗡙𘉑𘊋",
            "chinese": "「我所有的這些法，你們都沒有。」——這就是自讚毀他。",
            "source": "《八千頌般若經》§51",
        },
    },
    {
        "a": "𗸐",
        "zh": "勤；精勤；精修（𗸐𘃡 = 精勤修持）",
        "en": "strive diligently, exert effort",
        "vol": "autonomous",
        "tr": "vi/vt",
        "frame": "ABS-LOC/ALL",
        "frameDetail": "A(ABS) + (目標 𘕿/𗖵) + 𗸐(𘃡)，可帶工具格修飾心態。",
        "tib": "nan tan / brtul ba (自主「勤勉精進」)",
        "note": "《八千頌般若經・增上慢品》§§59, 60 對應藏譯 A 系統 nan tan，§95 𗸐𘃡𗦇 對應梵語 parākrāntavyam。",
        "ex": {
            "tangut": "𗧓𗬢𗸁𗤶𗳒𗸐𘃡𗦇",
            "chinese": "我應當以堅固的內心精勤修持。",
            "source": "《八千頌般若經》§95",
        },
    },
    {
        "a": "𗍓",
        "zh": "懺；懺悔（𘕋𗍓 = 懺悔罪過）",
        "en": "confess, repent (a transgression)",
        "vol": "autonomous",
        "tr": "vt",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS) + Theme(𘕋「罪」) + 𗍓。",
        "tib": "bshags pa (自主「懺悔」)",
        "note": "《八千頌般若經・增上慢品》§83 與 𘎼𘎪 並用：𘎼𘎪𘎼𘎪𗅉𘕋𗍓「一再懺悔又懺悔罪過」，對應藏語 bshags pa、梵語 pratideśya。",
        "ex": {
            "tangut": "𘎼𘎪𘎼𘎪𗅉𘕋𗍓𗏡𗧗𗧯𘌽𗍊𗤶𗄈",
            "chinese": "如果一再發露懺悔，又懺悔罪過，之後重新受持戒律，並這樣思惟：",
            "source": "《八千頌般若經》§83",
        },
    },
    {
        "a": "𗜓",
        "zh": "顯；顯現；表露（𗕣𘍦𗅋𗜓 = 不現慍怒之色）",
        "en": "manifest, show, display",
        "vol": "autonomous",
        "tr": "vt",
        "frame": "ERG-ABS/AntiERG",
        "frameDetail": "A(ABS) + Theme(ABS) + 𗜓。",
        "tib": "'byung bar byed (使顯現)",
        "note": "《八千頌般若經・增上慢品》§96 𗧓𗕣𘍦𗅋𗜓「不顯現慍怒之色」，對應藏語 khro gnyer 'byung bar mi bya、梵語 na bhrukuṭir mukhe utpādayitavyā。",
        "ex": {
            "tangut": "𗓱𗤷𗀔𘙌𗧊𘂆𘛒𗀍𗤶𗅋𗛈𗧓𗕣𘍦𗅋𗜓",
            "chinese": "即便面臨生命危險，我也不應生起雜亂之心，也不會顯現慍怒之色。",
            "source": "《八千頌般若經》§96",
        },
    },
    # --- Existing Verbs Enriched with Ji Yue 2023 Tibetan/Sanskrit/Modal Notes ---
    {
        "a": "𗛈",
        "tib": "bya / 'gyur（非現實：祈願／道義／禁止式）",
        "note_append": "【《八千頌般若經》§§96, 99 考辨】與無情態限制之 𗄈 śjwo¹ 形成對立：𗛈 śjwi¹ 僅見於祈願（OPT）、道義／必要（藏將來時 bya、梵 FPP）及禁止式 𘅇𗛈 等非現實情態，且不加 𗦇。",
        "ex": {
            "tangut": "𗱕𗹬𘟣𗗙𘛒𗀍𗤶𗅋𗛈𗹬𘟣𗄑𗄑𗗙𗋕𗖵𗭍𗦇",
            "chinese": "對諸眾生不應生起雜亂之心，對一切眾生都應當那樣行持。",
            "source": "《八千頌般若經》§99",
        },
    },
    {
        "a": "𗄈",
        "tib": "skyed / skye bar 'gyur / bskyed / byed (梵 utpādayati / bhavati)",
        "note_append": "【《八千頌般若經》表 4.1】涵蓋 19 類藏梵對譯（現在／將來／過去與輕動詞結構），無非現實情態限制且可接 𗦇（§89），對比限用於非現實情態之 𗛈。",
        "ex": {
            "tangut": "𘉑𘊄𘀼𘊄𘎪𘊄𘘣𗓁𘅍𗳱𗗙𘊄𗾫𗅋𗄈𗦇",
            "chinese": "聽到他人的惡言惡語時，我不應當對他們產生惡念。",
            "source": "《八千頌般若經》§89",
        },
    },
    {
        "a": "𘕥",
        "tib": "'tshang rgya bar 'gyur (非自主成佛) / mngon du byed (自主現證)",
        "note_append": "【《八千頌般若經》§§4–5, 112】藏語嚴分非自主 'tshang rgya bar 'gyur 與自主 mngon (sum) du byed，西夏譯本皆統譯為 𘕥 ljạ¹「證」。",
        "ex": {
            "tangut": "𗉮𘃛𗩾𗨁𘞌𗒘𗩾𘃪𘏞𘛛𗌮𗙼𗩾𘃪𗭼𘏋𘕥𘃞",
            "chinese": "立刻就能證得無上正等菩提。",
            "source": "《八千頌般若經》§112",
        },
    },
    {
        "a": "𗆫",
        "tib": "rnal 'byor du byed pa / sems (梵 yogam āpadyate / bhāvayati)",
        "note_append": "【《八千頌般若經》§§2, 8, 23, 52, 66, 102】既單用譯「思惟／作意／瑜伽」，亦組輕動詞 𗆫𘃡 譯藏語 sems。",
    },
    {
        "a": "𗫳",
        "tib": "'tshe bar byed (自主「惱害」)",
        "note_append": "【《八千頌般若經》§§9, 13–20】常與 𘄭 組成 𘄭𗫳，對譯藏語 'tshe bar byed、梵語 viheṭhā。",
    },
    {
        "a": "𗅫",
        "tib": "brnyas par byed（否定 𘖑𗅫「不敬／輕毀」，梵 avamanyate）",
        "note_append": "【《八千頌般若經》§§41, 47】否定式 𘖑𗅫𗤶𗄈「生起不敬之心」，對譯藏語 brnyas par byed、梵語 avamanyate。",
    },
    {
        "a": "𘇤",
        "tib": "yi rangs par 'gyur (歡喜踊躍，梵 udagra)",
        "dirs_add": ["𘙇"],
        "note_append": "【《八千頌般若經》§§44, 63, 69】帶趨向前綴 𘙇- 作 𗤶𘅎𘙇𘇤「內心歡喜雀躍」，對譯藏語 dga' mgu yi rangs par 'gyur。",
    },
    {
        "a": "𗪲",
        "tib": "byin gyis rlob (加持／攝受，梵 adhiṣṭhāsyati)",
        "note_append": "【《八千頌般若經》§55】𗪲𗒐 對應藏譯 A 系統 byin gyis rlob、梵語 adhiṣṭhāsyati。",
    },
    {
        "a": "𗉜",
        "tib": "rtsod par byed (自主「爭辯」，梵 vivadati)",
        "note_append": "【《八千頌般若經》§§64, 68, 71, 78, 82, 84–85, 88】與 𗑸/𗔼 組成 𗑸𗉜／𗔼𗉜，對譯藏語 'thab / rtsod、梵語 kalahāyati / vivadati。",
    },
    {
        "a": "𘎼",
        "tib": "so sor bshags pa / mthol tshangs (自主「發露懺悔」，梵 pratideśayati)",
        "note_append": "【《八千頌般若經》§§79, 83】𘎼𘎪 對譯藏譯 A 系統 mthol tshangs、B 系統 so sor bshags pa。",
    },
    {
        "a": "𗱱",
        "tib": "lan ldon / slar smra (自主「回答／報復」，梵 pratijalpati)",
        "note_append": "【《八千頌般若經》§§85, 87】𗱱𘆏「回罵／報復」，對應藏語 lan ldon、梵語 pratijalpāmi。",
    },
    {
        "a": "𗦇",
        "note_append": "【《八千頌般若經》§24 對勘】絕大多數用例（§§23, 35, 38, 72, 75, 81, 89, 95, 99–102, 109）表道義／必要情態，精確對應藏語將來時 bya/dgos/'tshal 與梵語必要分詞（FPP）；少數作名物化（§§25–26, 85）。",
    },
    {
        "a": "𘟂",
        "note_append": "【《八千頌般若經》§§93, 106】置於動詞短語之後（𘜘𗟻𗦇𘟂、𘕿𘞌𘃽𘟂），主語皆為第一人稱，類比藏語句末 yin 表未來承諾之示證義。",
    },
    {
        "a": "𗟻",
        "note_append": "【《八千頌般若經》§§10–12】使動後綴 𗟻 可於連續並列小句中逐句複現。",
    },
    {
        "a": "𗫦",
        "tib": "slob pa / bslab par bya (自主「學習」，梵 śikṣate / śikṣitavyam)",
        "note_append": "【《八千頌般若經》§§2, 59–60, 107–111】1SG→3 作 𗫦𗧓；學處名化作 𗫦𘏚（對應梵 śikṣitavyam）。",
    },
    {
        "a": "𗨉",
        "tib": "nyan / mnyan pa (自主「傾聽」，梵 śṛṇoti / aśṛṇvan)",
        "note_append": "【《八千頌般若經》§§22, 35, 38, 57, 91】2SG→3 作 𗨉𘉞；§22 𗅋𗨉𗖵 以 𗖵 構成副動詞對譯梵分詞 aśṛṇvan。",
    },
    {
        "a": "𘀽",
        "tib": "bstan / ston (自主「宣說」，梵 deśayati)",
        "dirs_add": ["𘙇"],
        "note_append": "【《八千頌般若經》§77】帶趨向前綴 𘙇- 與 1SG 一致作 𘙇𘀽𗧓「我已宣說」，對應藏語 bstan to、梵語 deśitaḥ。",
    },
    {
        "a": "𗨻",
        "tib": "'gyur bar bya (祈願「願成為」，梵 bhavitavyam)",
        "dirs_add": ["𘗐"],
        "note_append": "【《八千頌般若經》§86】帶祈願前綴 𘗐- 作 𘗐𗨻「願成為」，對應藏語 'gyur bar bya、梵語 bhavitavyam。",
    },
    {
        "a": "𗋃",
        "tib": "zad pa (非自主「耗盡」，對比 𗹪 = zhig pa)",
        "note_append": "【《八千頌般若經》§§54, 62】精確對應藏譯 A 系統 zad pa「耗盡」，與 §53/62 𗹪 = zhig pa「毀壞」形成對勘判準。",
    },
    {
        "a": "𗹪",
        "tib": "zhig pa (非自主「毀壞」)",
        "note_append": "【《八千頌般若經》§§53, 62】對應藏語 zhig pa「毀壞」，對比 §54 𗋃 = zad pa「耗盡」。",
    },
    {
        "a": "𗔛",
        "tib": "bgo / bgos (自主「披著鎧甲」，梵 saṃnahyati)",
        "note_append": "【《八千頌般若經》§§72, 75, 81】𗬢𘗌𗔛𗦇「應披堅固甲冑」，對應藏語 go cha bgo dgos、梵語 saṃnāhaḥ saṃnāhyaḥ。",
    },
    {
        "a": "𗫩",
        "tib": "'dor / gtong / btang (自主「捨棄」，梵 parityajati)",
        "note_append": "【《八千頌般若經》§§26, 72】對應藏語 'dor / ma btang、梵語 parityajati。",
    },
    {
        "a": "𗵗",
        "tib": "rnyed pa (非自主「獲得」，1SG→3 𗵗𗧓)",
        "note_append": "【《八千頌般若經》§85】為 𘜘「得」之 B 幹，於 1SG→3 處規律作 𗵗𗧓（對譯藏 rnyed pa、梵 labhate）。",
    },
    {
        "a": "𗄼",
        "tib": "'ong / mchi (自主「來／前往」，梵 upasaṃkrāmati)",
        "note_append": "【《八千頌般若經》§§13–15, 17, 20, 24, 31, 40】高頻用於 𗢞𘊄𘄭𗫳𗄼「惡魔懷惱害之心而來」。",
    },
]


def enrich_buddhist_lexicon(cmap: dict[str, tuple[str, str, str]]) -> dict[str, Any]:
    path = REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = data["entries"]

    # Remove legacy Unicode typo duplicate 𗠁𗟛𗳌𗋟𗫡 (U+177DB) in favor of canonical 𗠁𘟛𗳌𗋟𗫡 (U+187DB)
    entries = [e for e in entries if e.get("t") != "𗠁𗟛𗳌𗋟𗫡"]
    by_t = {e["t"]: e for e in entries}

    added = 0
    enriched = 0
    for item in JIYUE_BUDDHIST_TERMS:
        t = item["t"]
        if t in by_t:
            e = by_t[t]
            changed = False
            if item.get("tib") and not e.get("tib"):
                e["tib"] = item["tib"]
                changed = True
            if item.get("skt") and not e.get("skt"):
                e["skt"] = item["skt"]
                changed = True
            if item.get("lit") and not e.get("lit"):
                e["lit"] = item["lit"]
                changed = True
            if item.get("en") and not e.get("en"):
                e["en"] = item["en"]
                changed = True
            if item.get("ex") and not e.get("ex"):
                e["ex"] = item["ex"]
                changed = True
            if item.get("note") and not e.get("note"):
                e["note"] = item["note"]
                changed = True
            srcs = e.setdefault("src", [])
            if SOURCE_LABEL not in srcs:
                srcs.append(SOURCE_LABEL)
                changed = True
            if changed:
                enriched += 1
        else:
            gx, ghc = compute_readings(t, cmap)
            new_entry: dict[str, Any] = {
                "t": t,
                "gx": gx,
                "ghc": ghc,
                "zh": item["zh"],
                "cat": item["cat"],
                "st": item["st"],
                "src": [SOURCE_LABEL],
                "freq": 5,
            }
            for opt in ("lit", "tib", "skt", "en", "pair", "note", "ex"):
                if item.get(opt):
                    new_entry[opt] = item[opt]
            entries.append(new_entry)
            by_t[t] = new_entry
            added += 1

    # Re-sort consistently
    entries.sort(
        key=lambda e: (
            0 if e["st"] == "bilingual-pair" else (1 if e.get("freq", 0) >= 10 else 2),
            -e.get("freq", 0),
            len(e["t"]),
            e["t"],
        )
    )

    cat_counts = collections.Counter(e["cat"] for e in entries)
    style_counts = collections.Counter(e["st"] for e in entries)
    data["version"] = "2.1.0"
    data["totalEntries"] = len(entries)
    data["withTibetan"] = sum(1 for e in entries if e.get("tib"))
    data["withSanskrit"] = sum(1 for e in entries if e.get("skt"))
    data["categories"] = dict(cat_counts)
    data["styles"] = dict(style_counts)
    data["entries"] = entries

    for out_p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_buddhist_lexicon.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_buddhist_lexicon.json",
    ):
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    return {
        "added": added,
        "enriched": enriched,
        "total": data["totalEntries"],
        "withTibetan": data["withTibetan"],
        "withSanskrit": data["withSanskrit"],
        "jiyueSrcCount": sum(1 for e in entries if SOURCE_LABEL in e.get("src", [])),
    }


def quadrant_of(vol: str, tr: str) -> str:
    if tr == "aux":
        return "aux"
    is_tr = tr in ("vt", "vdt", "vi/vt")
    if is_tr and vol == "autonomous":
        return "tr_auto"
    if is_tr and vol == "heteronomous":
        return "tr_het"
    if is_tr:
        return "tr_both"
    if vol == "autonomous":
        return "intr_auto"
    if vol == "heteronomous":
        return "intr_het"
    return "intr_both"


def enrich_verb_dictionary(cmap: dict[str, tuple[str, str, str]]) -> dict[str, Any]:
    path = REPO_ROOT / "docs" / "webdata" / "tangut_verb_dictionary.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = data["entries"]

    by_a = {e["a"]: e for e in entries}
    by_b = {e["b"]: e for e in entries if e.get("b")}

    added = 0
    enriched = 0
    for item in JIYUE_VERBS:
        a = item["a"]
        target = by_a.get(a) or by_b.get(a)
        if target is not None:
            changed = False
            if item.get("tib") and not target.get("tib"):
                target["tib"] = item["tib"]
                changed = True
            if item.get("dirs_add"):
                dirs = target.setdefault("dirs", [])
                for d in item["dirs_add"]:
                    if d not in dirs:
                        dirs.append(d)
                        changed = True
            if item.get("note_append"):
                cur_note = target.get("note", "")
                if "《八千頌般若經》" not in cur_note:
                    target["note"] = (cur_note + " " + item["note_append"]).strip()
                    changed = True
            if item.get("ex") and not target.get("ex"):
                target["ex"] = item["ex"]
                changed = True
            if changed:
                enriched += 1
        else:
            gx_a, ghc_a, rhyme_a = cmap.get(a, ("", "", ""))
            vol = item["vol"]
            tr = item["tr"]
            new_v: dict[str, Any] = {
                "a": a,
                "gxA": gx_a,
                "ghcA": ghc_a,
                "rhymeA": rhyme_a,
                "zh": item["zh"],
                "en": item["en"],
                "vol": vol,
                "tr": tr,
                "quad": quadrant_of(vol, tr),
                "cls": item.get("cls", "invariant"),
                "frame": item["frame"],
                "frameDetail": item["frameDetail"],
                "curated": True,
                "freq": 6,
            }
            if item.get("tib"):
                new_v["tib"] = item["tib"]
            if item.get("note"):
                new_v["note"] = item["note"]
            if item.get("ex"):
                new_v["ex"] = item["ex"]
            entries.append(new_v)
            by_a[a] = new_v
            added += 1

    # Recompute all top-level statistics while preserving v3-14slot fields!
    data["version"] = "2026-12-26.v3.1-14slot-jiyue2023"
    data["totalEntries"] = len(entries)
    data["curatedCount"] = sum(1 for e in entries if e.get("curated"))
    data["alternatingCount"] = sum(1 for e in entries if e.get("b"))
    data["withDirPrefix"] = sum(1 for e in entries if e.get("dirs"))
    data["withTibetan"] = sum(1 for e in entries if e.get("tib"))
    data["volitionality"] = dict(collections.Counter(e["vol"] for e in entries))
    data["transitivity"] = dict(collections.Counter(e["tr"] for e in entries))
    data["quadrants"] = dict(collections.Counter(e["quad"] for e in entries))
    data["classes"] = dict(collections.Counter(e["cls"] for e in entries))
    data["frames"] = dict(collections.Counter(e["frame"] for e in entries))
    data["withDirFlex"] = sum(1 for e in entries if e.get("dirFlex"))
    data["dirFlexCounts"] = dict(collections.Counter(e["dirFlex"] for e in entries if e.get("dirFlex")))
    data["tplSlotCounts"] = dict(collections.Counter(e["tplSlot"] for e in entries if e.get("tplSlot")))
    data["entries"] = entries

    for out_p in (
        REPO_ROOT / "docs" / "webdata" / "tangut_verb_dictionary.json",
        REPO_ROOT / "client" / "public" / "webdata" / "tangut_verb_dictionary.json",
    ):
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    return {
        "added": added,
        "enriched": enriched,
        "total": data["totalEntries"],
        "curatedCount": data["curatedCount"],
        "withTibetan": data["withTibetan"],
        "withDirFlex": data["withDirFlex"],
        "jiyueRefCount": sum(
            1 for e in entries if "八千頌般若經" in json.dumps(e, ensure_ascii=False)
        ),
    }


def main() -> None:
    cmap = load_char_table()
    b_stats = enrich_buddhist_lexicon(cmap)
    v_stats = enrich_verb_dictionary(cmap)
    print("Buddhist Lexicon:", json.dumps(b_stats, ensure_ascii=False))
    print("Verb Dictionary :", json.dumps(v_stats, ensure_ascii=False))


if __name__ == "__main__":
    main()

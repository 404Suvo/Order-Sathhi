from __future__ import annotations

import re
from dataclasses import dataclass

BENGALI_UNICODE_RE = re.compile(r"[\u0980-\u09FF]")
DEVANAGARI_UNICODE_RE = re.compile(r"[\u0900-\u097F]")

# Native digit translation tables -> ASCII digits
_DIGIT_MAP = str.maketrans("০১২৩৪৫৬৭৮৯०१२३४५६७८९", "01234567890123456789")

# Strong Romanized Banglish lexical markers
BENGALI_ROMAN_MARKERS = {
    "dada",
    "didi",
    "ar",
    "aar",
    "pathaben",
    "pathao",
    "pathiye",
    "lagbe",
    "chay",
    "chai",
    "koto",
    "nun",
    "sorisher",
    "sada",
    "tel",
    "ata",
    "biskut",
    "ta",
    "taka",
    "din",
    "kal",
    "ajke",
    "ekta",
    "duto",
    "tinte",
    "panch",
    "dosh",
}

# Strong Romanized Hinglish lexical markers
HINDI_ROMAN_MARKERS = {
    "bhai",
    "bhaiya",
    "aur",
    "bhejna",
    "bhej",
    "dena",
    "chahiye",
    "wala",
    "wali",
    "wale",
    "woh",
    "wo",
    "ye",
    "ke",
    "ka",
    "ki",
    "namak",
    "sarson",
    "chota",
    "bada",
    "bora",
    "kal",
    "aaj",
    "karo",
    "dijiye",
    "bhejo",
    "ek",
    "do",
    "teen",
    "paanch",
    "das",
}

# Preserve product names, only normalize number words / unit variations / punctuation
_COLLOQUIAL_UNIT_NORMALIZATIONS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(pkts?|pckts?|pack|packs|packets?)\b", re.IGNORECASE), "packet"),
    (re.compile(r"\b(ltrs?|litres?|liters?|ltr)\b", re.IGNORECASE), "litre"),
    (re.compile(r"\b(ctns?|cartons?|karton)\b", re.IGNORECASE), "carton"),
    (re.compile(r"\b(bxs?|boxes)\b", re.IGNORECASE), "box"),
    (re.compile(r"\b(kgs?|kilos?)\b", re.IGNORECASE), "kg"),
    (re.compile(r"\b(sacks?|boras?)\b", re.IGNORECASE), "sack"),
    (re.compile(r"\b(bags?)\b", re.IGNORECASE), "bag"),
    (re.compile(r"\b(jars?)\b", re.IGNORECASE), "jar"),
    (re.compile(r"প্যাকেট", re.UNICODE), "packet"),
    (re.compile(r"লিটার", re.UNICODE), "litre"),
    (re.compile(r"বক্স", re.UNICODE), "box"),
    (re.compile(r"কার্টন", re.UNICODE), "carton"),
    (re.compile(r"पैकेट", re.UNICODE), "packet"),
    (re.compile(r"लीटर", re.UNICODE), "litre"),
    (re.compile(r"बॉक्स|डिब्बा", re.UNICODE), "box"),
    (re.compile(r"कार्टन", re.UNICODE), "carton"),
]

# Connector words replaced with commas/clauses only in normalized representation, preserving product names
_BENGALI_NUMBER_WORDS = {
    "ek": "1",
    "dui": "2",
    "tin": "3",
    "char": "4",
    "panch": "5",
    "choy": "6",
    "sat": "7",
    "aat": "8",
    "noy": "9",
    "dosh": "10",
}

_HINDI_NUMBER_WORDS = {
    "ek": "1",
    "do": "2",
    "teen": "3",
    "chaar": "4",
    "paanch": "5",
    "chhe": "6",
    "saat": "7",
    "aath": "8",
    "nau": "9",
    "das": "10",
}


@dataclass(slots=True)
class NormalizationResult:
    original_text: str
    detected_language: str
    language_confidence: float
    normalized_text: str
    detected_script: str


def detect_language(text: str, language_hint: str | None = None) -> tuple[str, float, str]:
    """Detect bn, hi, or en from Unicode script and Romanized Hinglish/Banglish markers."""
    cleaned = text.strip()
    if not cleaned:
        hint = language_hint if language_hint in {"bn", "hi", "en"} else "en"
        return hint, 0.5, "latin"

    if BENGALI_UNICODE_RE.search(cleaned):
        return "bn", 0.99, "bengali"
    if DEVANAGARI_UNICODE_RE.search(cleaned):
        return "hi", 0.99, "devanagari"

    tokens = re.findall(r"[a-zA-Z]+", cleaned.lower())
    token_set = set(tokens)

    # Strong disambiguating phrases
    bn_score = len(token_set & BENGALI_ROMAN_MARKERS)
    hi_score = len(token_set & HINDI_ROMAN_MARKERS)

    # Weighted signals for shared words like "tel" or "kal"
    if any(w in token_set for w in {"dada", "didi", "pathaben", "pathao", "ar", "lagbe", "nun", "sorisher"}):
        bn_score += 3
    if any(w in token_set for w in {"bhai", "bhaiya", "bhejna", "bhej", "dena", "wala", "woh", "aur", "ke", "chahiye"}):
        hi_score += 3

    if bn_score > hi_score and bn_score >= 2:
        return "bn", min(0.95, 0.65 + 0.08 * bn_score), "romanized_bn"
    if hi_score > bn_score and hi_score >= 2:
        return "hi", min(0.95, 0.65 + 0.08 * hi_score), "romanized_hi"

    if language_hint in {"bn", "hi", "en"}:
        # Respect retailer/user hint when lexical markers tie or are weak
        if bn_score > 0 and language_hint == "bn":
            return "bn", 0.78, "romanized_bn"
        if hi_score > 0 and language_hint == "hi":
            return "hi", 0.78, "romanized_hi"
        if bn_score == 0 and hi_score == 0:
            # Pure English text still detects as English unless empty
            pass

    return "en", 0.85, "latin"


def normalize_message_text(text: str, language_hint: str | None = None) -> NormalizationResult:
    """Normalize digits, whitespace, and unit spellings while preserving original product names."""
    lang, conf, script = detect_language(text, language_hint=language_hint)

    normalized = text.translate(_DIGIT_MAP)
    lines = [re.sub(r"[^\S\r\n]+", " ", ln).strip() for ln in normalized.splitlines()]
    normalized = "\n".join(ln for ln in lines if ln).strip()

    for pattern, replacement in _COLLOQUIAL_UNIT_NORMALIZATIONS:
        normalized = pattern.sub(replacement, normalized)

    # Normalize number words only when followed by unit/product tokens
    if lang == "bn":
        for word, digit in _BENGALI_NUMBER_WORDS.items():
            normalized = re.sub(rf"\b{word}\b(?=\s+(?:packet|box|carton|litre|kg|bag|sack|jar|maggi|tel|ata|nun))", digit, normalized, flags=re.IGNORECASE)
    elif lang == "hi":
        for word, digit in _HINDI_NUMBER_WORDS.items():
            normalized = re.sub(rf"\b{word}\b(?=\s+(?:packet|box|carton|litre|kg|bag|sack|jar|maggi|tel|atta|namak))", digit, normalized, flags=re.IGNORECASE)

    return NormalizationResult(
        original_text=text,
        detected_language=lang,
        language_confidence=conf,
        normalized_text=normalized,
        detected_script=script,
    )

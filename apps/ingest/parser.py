"""Receipt line parser + category guesser (mirrors apps/api/src/import/receipt-parser.ts)."""
from __future__ import annotations

import re

SKIP = re.compile(r"^(total|sub ?total|grand total|tax|gst|cgst|sgst|cash|change|card|upi|thank|invoice|bill|date|time|qty|item)", re.I)
LINE = re.compile(
    r"^(?P<name>.+?)\s+(?:x\s*)?(?P<qty>\d+(?:\.\d+)?)\s*"
    r"(?P<unit>kgs?|kilo|gms?|g|grams?|ltrs?|litres?|liters?|l|mls?|pcs?|pieces?|nos|packs?|pkts?|pkg)?\s+"
    r"(?:rs\.?|inr|₹)?\s*(?P<price>\d+(?:[.,]\d{1,2})?)\s*$",
    re.I,
)

UNIT_MAP = {
    "kg": "KG", "kgs": "KG", "kilo": "KG", "g": "G", "gm": "G", "gms": "G", "gram": "G", "grams": "G",
    "l": "L", "ltr": "L", "ltrs": "L", "litre": "L", "litres": "L", "liter": "L", "liters": "L",
    "ml": "ML", "mls": "ML", "pc": "PIECE", "pcs": "PIECE", "piece": "PIECE", "pieces": "PIECE", "nos": "PIECE",
    "pack": "PACK", "packs": "PACK", "pkt": "PACK", "pkts": "PACK", "pkg": "PACK",
}

CATEGORIES = [
    (r"milk|curd|dahi|paneer|cheese|butter|ghee|yogurt|cream|egg", "Dairy"),
    (r"tomato|onion|potato|spinach|palak|carrot|capsicum|cucumber|coriander|ginger|garlic|chilli|veg", "Vegetables"),
    (r"apple|banana|mango|orange|grape|papaya|lemon|fruit", "Fruits"),
    (r"bread|bun|pav|cake|rusk", "Bakery"),
    (r"rice|atta|flour|maida|sooji|rava|poha|oats|sugar|salt", "Staples"),
    (r"dal|toor|moong|chana|rajma|urad|masoor|lentil", "Pulses"),
    (r"turmeric|haldi|masala|jeera|cumin|pepper", "Spices"),
    (r"oil|sunflower|mustard", "Oils"),
    (r"biscuit|parle|chips|namkeen|maggi|noodle|chocolate|cookie", "Snacks"),
    (r"tea|coffee|juice|cola|water", "Beverages"),
    (r"soap|detergent|surf|vim|shampoo|toothpaste|dishwash", "Household"),
]


def guess_category(name: str) -> str:
    for pattern, cat in CATEGORIES:
        if re.search(pattern, name, re.I):
            return cat
    return "Other"


def parse_lines(text: str) -> list[dict]:
    items: list[dict] = []
    for raw in text.splitlines():
        line = re.sub(r"\s+", " ", raw).strip()
        if not line or SKIP.match(line):
            continue
        m = LINE.match(line)
        if not m:
            continue
        name = m.group("name").rstrip("-–: ").strip()
        if not re.search(r"[a-z]", name, re.I):
            continue
        unit = UNIT_MAP.get((m.group("unit") or "").lower(), "PIECE")
        items.append({
            "name": name,
            "qty": float(m.group("qty")),
            "unit": unit,
            "price": float(m.group("price").replace(",", ".")),
            "category": guess_category(name),
        })
    return items

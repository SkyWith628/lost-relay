"""Generate the demo desks' found-item data.

Every desk built with the Desk Kit reads one ``desks/<id>/desk.json``. The demo desks are
fictional operators placed on real Seoul place names. Items are generated from a fixed
seed around an anchor date, so the demo stays reproducible and can be refreshed before
judging with ``--anchor``.

Hidden owner details are stored only as salted SHA-256 hashes of single words.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import unicodedata
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

KST = timezone(timedelta(hours=9))
ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Place:
    """A place a desk serves, with the names people use for it."""

    id: str
    names: list[str]
    route: str | None = None
    neighbors: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ItemKind:
    """A kind of item that people lose, with words for its label and hidden contents."""

    category: str
    label: str
    colors: list[str]
    brands: list[str]
    hidden_pool: list[str]


@dataclass(frozen=True)
class DeskSpec:
    """What makes one demo desk different from the others."""

    id: str
    name: str
    kind: str
    office: str
    address: str
    hours: str
    open_days: list[int]
    hold_days: int
    accent: str
    places: list[Place]
    item_count: int


ITEM_KINDS = [
    ItemKind("bag", "backpack", ["black", "navy", "gray", "beige"], ["Eastpak", "Samsonite", "", "Nike"],
             ["laptop", "charger", "notebook", "textbook", "pencilcase", "tumbler", "headphones"]),
    ItemKind("bag", "tote bag", ["ivory", "black", "green"], ["", "Ecoalf"], ["book", "pouch", "umbrella", "scarf"]),
    ItemKind("wallet", "wallet", ["brown", "black", "red"], ["", "Hazzys", "MCM"],
             ["studentcard", "photo", "receipt", "giftcard", "membership"]),
    ItemKind("phone", "smartphone", ["black", "white", "blue"], ["Samsung", "Apple"],
             ["clearcase", "sticker", "ringholder", "cardslot"]),
    ItemKind("electronics", "wireless earbuds case", ["white", "black"], ["Apple", "Samsung"],
             ["engraving", "sticker", "scratch"]),
    ItemKind("umbrella", "folding umbrella", ["black", "navy", "yellow", "clear"], ["", "Totes"],
             ["woodenhandle", "keyring", "nametag"]),
    ItemKind("clothing", "padded jacket", ["black", "khaki", "white"], ["", "Uniqlo", "TheNorthFace"],
             ["gloves", "earphones", "transitcard", "lipbalm"]),
    ItemKind("keys", "key ring", ["silver"], [""], ["carkey", "keycard", "charm", "bottleopener"]),
    ItemKind("id_card", "transit card", ["blue", "white"], [""], ["sticker", "holder", "name"]),
]

LINE2 = ["sindorim", "mullae", "yeongdeungpo-gu-office", "dangsan", "hapjeong", "hongik-univ",
         "sinchon", "ewha", "ahyeon", "chungjeongno", "city-hall", "euljiro-1", "gangnam",
         "yeoksam", "seolleung", "samseong", "gyodae", "seocho", "bangbae", "sadang"]
LINE2_NAMES = {
    "sindorim": ["Sindorim", "신도림"], "mullae": ["Mullae", "문래"],
    "yeongdeungpo-gu-office": ["Yeongdeungpo-gu Office", "영등포구청"], "dangsan": ["Dangsan", "당산"],
    "hapjeong": ["Hapjeong", "합정"], "hongik-univ": ["Hongik Univ.", "Hongdae", "홍대입구", "홍대"],
    "sinchon": ["Sinchon", "신촌"], "ewha": ["Ewha Womans Univ.", "이대"], "ahyeon": ["Ahyeon", "아현"],
    "chungjeongno": ["Chungjeongno", "충정로"], "city-hall": ["City Hall", "시청"],
    "euljiro-1": ["Euljiro 1-ga", "을지로입구"], "gangnam": ["Gangnam", "강남"], "yeoksam": ["Yeoksam", "역삼"],
    "seolleung": ["Seolleung", "선릉"], "samseong": ["Samseong", "삼성"], "gyodae": ["Seoul Nat'l Univ. of Education", "Gyodae", "교대"],
    "seocho": ["Seocho", "서초"], "bangbae": ["Bangbae", "방배"], "sadang": ["Sadang", "사당"],
}


def line_places(ids: list[str], names: dict[str, list[str]], route: str) -> list[Place]:
    """Make places along one route, each a neighbor of the next."""
    places = []
    for index, place_id in enumerate(ids):
        neighbors = [ids[i] for i in (index - 1, index + 1) if 0 <= i < len(ids)]
        places.append(Place(place_id, names[place_id], route, neighbors))
    return places


BUS_STOPS = {
    "gangnam-stn-bus": ["Gangnam Station bus stop", "강남역 버스정류장", "Gangnam"],
    "nonhyeon": ["Nonhyeon", "논현"], "sinsa": ["Sinsa", "신사"], "apgujeong": ["Apgujeong", "압구정"],
    "hannam": ["Hannam", "한남"], "itaewon": ["Itaewon", "이태원"], "seoul-stn-bus": ["Seoul Station", "서울역"],
}
CAFE_BRANCHES = {
    "cafe-gangnam": ["Gangnam branch", "강남점", "Gangnam"],
    "cafe-hongdae": ["Hongdae branch", "홍대점", "Hongdae", "홍대"],
    "cafe-sinchon": ["Sinchon branch", "신촌점", "Sinchon"],
    "cafe-yeoksam": ["Yeoksam branch", "역삼점", "Yeoksam"],
}
POLICE_AREAS = {
    "gangnam-police": ["Gangnam-gu", "강남구", "Gangnam", "Yeoksam", "Samseong", "Seolleung"],
    "seocho-police": ["Seocho-gu", "서초구", "Seocho", "Gyodae", "Bangbae"],
    "mapo-police": ["Mapo-gu", "마포구", "Hongdae", "Hapjeong", "Mangwon"],
}

DESKS = [
    DeskSpec("hanbit-metro", "Hanbit Metro Lost & Found", "subway",
             "Hanbit Metro Lost & Found Center, City Hall concourse",
             "City Hall Station, Line 2 concourse (fictional operator)", "Mon-Fri 07:00-21:00",
             [1, 2, 3, 4, 5], 7, "#0f766e", line_places(LINE2, LINE2_NAMES, "line-2"), 48),
    DeskSpec("bluebus", "Bluebus Lost & Found", "bus",
             "Bluebus garage office, Sinsa", "Bluebus Route 140/740 garage (fictional operator)",
             "Mon-Sat 09:00-18:00", [1, 2, 3, 4, 5, 6], 7, "#1d4ed8",
             line_places(list(BUS_STOPS), BUS_STOPS, "route-140"), 30),
    DeskSpec("daybreak-cafe", "Daybreak Coffee Lost & Found", "cafe",
             "Counter of the branch where it was found", "Four Daybreak Coffee branches (fictional chain)",
             "Every day 08:00-22:00", [0, 1, 2, 3, 4, 5, 6], 14, "#b45309",
             [Place(pid, names) for pid, names in CAFE_BRANCHES.items()], 24),
    DeskSpec("civic-police", "Civic Police Lost Property", "police",
             "Lost property counter of the station that holds it", "Three district police stations (demo data)",
             "Mon-Fri 09:00-18:00", [1, 2, 3, 4, 5], 180, "#334155",
             [Place(pid, names) for pid, names in POLICE_AREAS.items()], 60),
]


def normalize(word: str) -> str:
    """Lower-case and strip punctuation and spaces, as the browser's DeskCore.normalize does."""
    text = unicodedata.normalize("NFKC", word).lower()
    return "".join(ch for ch in text if not (ch.isspace() or unicodedata.category(ch)[0] in "PS"))


def hash_word(salt: str, word: str) -> str:
    """Hash one hidden word with the desk's salt, as DeskCore.hashWord does."""
    return hashlib.sha256(f"{salt}:{normalize(word)}".encode()).hexdigest()


def demo_item(rng: random.Random, spec: DeskSpec, salt: str, index: int, anchor: date) -> dict:
    """Make one found item, without the demo's scripted backpack."""
    kind = rng.choice(ITEM_KINDS)
    color = rng.choice(kind.colors)
    if kind.category == "bag" and color == "black" and spec.id != "hanbit-metro":
        # Keep the demo story clear: only the metro desk holds a black bag from that evening.
        color = "gray"
    brand = rng.choice(kind.brands)
    days_back = rng.randint(0, min(spec.hold_days - 1, 20))
    found = datetime.combine(anchor - timedelta(days=days_back), datetime.min.time(), KST) + timedelta(
        hours=rng.randint(7, 22), minutes=rng.choice([0, 10, 20, 30, 40, 50]))
    hidden = rng.sample(kind.hidden_pool, k=min(2, len(kind.hidden_pool)))
    label = " ".join(part for part in (color, brand, kind.label) if part)
    return {
        "id": f"{spec.id[0]}{index:03d}",
        "category": kind.category,
        "label": label,
        "color": color,
        "brand": brand,
        "foundAt": found.isoformat(),
        "place": rng.choice(spec.places).id,
        "hidden": [hash_word(salt, word) for word in hidden],
    }


def scripted_items(spec: DeskSpec, salt: str, anchor: date) -> list[dict]:
    """The demo's story: a black backpack left on Line 2 near Gangnam the evening before the anchor."""
    if spec.id != "hanbit-metro":
        return []
    found = datetime.combine(anchor - timedelta(days=1), datetime.min.time(), KST) + timedelta(hours=19, minutes=40)
    return [{
        "id": "m900",
        "category": "bag",
        "label": "black Eastpak backpack",
        "color": "black",
        "brand": "Eastpak",
        "foundAt": found.isoformat(),
        "place": "yeoksam",
        "hidden": [hash_word(salt, word) for word in ("laptop", "tumbler", "노트북")],
    }]


def build_desk(spec: DeskSpec, anchor: date) -> dict:
    """Make one desk's full data file."""
    rng = random.Random(f"{spec.id}:{anchor.isoformat()}")
    salt = hashlib.sha256(f"lost-relay-demo:{spec.id}".encode()).hexdigest()[:16]
    items = [demo_item(rng, spec, salt, index, anchor) for index in range(1, spec.item_count + 1)]
    items += scripted_items(spec, salt, anchor)
    items.sort(key=lambda item: item["foundAt"])
    return {
        "schema": "lost-relay-desk/v1",
        "generatedFor": anchor.isoformat(),
        "desk": {
            "id": spec.id,
            "name": spec.name,
            "kind": spec.kind,
            "office": spec.office,
            "address": spec.address,
            "hours": spec.hours,
            "openDays": spec.open_days,
            "holdDays": spec.hold_days,
            "timezone": "Asia/Seoul",
            "accent": spec.accent,
            "salt": salt,
            "demo": True,
        },
        "places": [
            {"id": p.id, "names": p.names, **({"route": p.route} if p.route else {}),
             **({"neighbors": p.neighbors} if p.neighbors else {})}
            for p in spec.places
        ],
        "items": items,
    }


def main() -> None:
    """Write desks/<id>/desk.json for every demo desk."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anchor", type=date.fromisoformat, default=datetime.now(KST).date(),
                        help="Demo day, YYYY-MM-DD (KST). The scripted backpack is found the evening before.")
    args = parser.parse_args()
    for spec in DESKS:
        out = ROOT / "desks" / spec.id / "desk.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(build_desk(spec, args.anchor), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

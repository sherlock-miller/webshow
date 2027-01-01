"""Build the public static dataset from the selected records. No network."""

import hashlib
import json
import re
import sys
from collections import Counter, defaultdict, deque
from datetime import date
from pathlib import Path

from check import clean, key
from select_sites import blocked, guides, languages, themes

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "showcase" / "library"
PREFIX = "const webshowSites = "


def load_public(path=OUT / "sites.js"):
    text = path.read_text(encoding="utf8")
    if not text.startswith(PREFIX):
        raise ValueError("Unrecognized sites file")
    return json.loads(text[len(PREFIX) :])


def require(condition):
    if not condition:
        raise ValueError("Invalid, duplicate or unsupported directory record")


def order(sites):
    # Keep topic coverage on the first pages. Mix reading, tools and experiments within topics.
    guide_order = {name: i for i, name in enumerate(guides)}
    pools = defaultdict(list)
    titles = set()
    keys = set()
    for item in sites:
        url, title, cat, lang, src, ref, checked, tags, note = item
        require(isinstance(url, str) and clean(url) == url)
        d = key(url)
        if blocked(d):
            continue
        require(d not in keys and title.casefold() not in titles)
        require(isinstance(lang, str))
        labels = lang.split("、")
        require(
            cat in themes.values()
            and (lang in ("其他", "未标注") or (
                len(labels) == len(set(labels)) and all(x in languages.values() for x in labels)
            ))
            and src in ["W", "R", "K", "H", "C", "L", "A", "T", "D"]
        )
        require(
            date.fromisoformat(checked)
            and len(tags) <= 3
            and all(t in themes for t in tags)
        )
        require(not note or note == guides[d][1])
        if src == "R":
            require(clean(ref))
            item[5] = clean(ref)
        elif src == "D":
            require(
                ref
                in (
                    "README.md",
                    "README-Game.md",
                    "README-Programmer-Edition.md",
                    "README-Earlier-Projects.md",
                )
            )
        elif src in "HT":
            require(re.fullmatch("[0-9]{1,12}", ref))
        elif src == "A":
            require(re.fullmatch(r"[\w-]+/[\w-]+", ref))
        elif src == "W":
            require(re.fullmatch("[a-z-]+", ref))
        else:
            require(ref == "")
        keys.add(d)
        titles.add(title.casefold())
        # Every guided site precedes plain sites in its topic, even past 999 guides.
        feature = guide_order[d] if note else len(guide_order)
        # Stable order for rebuilds; never rank by third-party popularity.
        value = hashlib.sha256(d.encode()).digest()
        relevance = (
            (len(tags) >= 2)
            + (16 <= len(title) <= 65)
            + (labels[0] == "中文")
            + (src in "RHAW")
        )
        if src == "R" and "joshing.you" in ref:
            relevance -= 1
        pools[cat].append((feature, -relevance, value, item))
    topics = list(dict.fromkeys(themes.values()))
    groups = [deque(sorted(pools[cat])) for cat in topics]
    # The browser starts with 600 rows. Reserve six balanced rounds up front,
    # then fill proportionally, keeping guide priority within every topic.
    for _ in range(6):
        for group in groups:
            if group:
                yield group.popleft()[-1]
    # Distribute the rest across the whole directory without a long single-topic tail.
    remainder = []
    for group in groups:
        batch = sorted(group, key=lambda entry: (entry[0], entry[2]))
        for n, entry in enumerate(batch):
            remainder.append(((n + 0.5) / len(batch), entry[2], entry[-1]))
    for _, _, item in sorted(remainder):
        yield item


def write(sites, path=OUT / "sites.js"):
    data = list(order(sites))
    rows = [
        json.dumps(r, ensure_ascii=False, separators=(",", ":"))
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
        for r in data
    ]
    path.write_text(
        PREFIX + "[\n" + ",\n".join(rows) + "\n]\n", encoding="utf8", newline="\n"
    )
    print("Exported", len(data), Counter(r[4] for r in data))


if __name__ == "__main__":
    data = (
        json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
        if len(sys.argv) > 1
        else load_public()
    )
    write(data)

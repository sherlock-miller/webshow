"""Discover new personal-site candidates from curated campus friend links.

Only HTTPS pages on public IP addresses are fetched, subject to robots.txt.
Candidate JSONL contains hints, never complete source HTML. Run from anywhere:
python scripts/library/discover_campuses.py .verification/campuses.jsonl --limit 50
"""

import argparse
import asyncio
import json
import re
import socket
import ssl
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import aiohttp
from lxml import etree, html as lxml_html

from check import PublicDNS, Skip, clean, denied, fetch, headers, key, tidy
from export_sites import OUT, load_public

ROOT = Path(__file__).resolve().parents[2]
PAGE_TIMEOUT = 10
MAX_FRIEND_PAGES = 2
FRIEND_RE = re.compile(
    r"(?<![a-z])(?:links?|friends?)(?![a-z])|友链|邻居|伙伴", re.IGNORECASE
)
ABOUT_RE = re.compile(r"/about/?$", re.IGNORECASE)
SCHOOL_RE = re.compile(
    r"大学|学院|\b(?:university|college)\b|(?<![a-z])(?:THU|PKU|ZJU|SJTU|USTC)(?![a-z])",
    re.IGNORECASE,
)
STATIC_HOMES = {
    "github.io",
    "gitlab.io",
    "netlify.app",
    "vercel.app",
    "pages.dev",
    "surge.sh",
    "web.app",
    "firebaseapp.com",
}
BEIAN_RE = re.compile(r"(?:^|[./_-])(?:icp|beian)(?:[./_-]|$)", re.IGNORECASE)
CONTAINERS = {"li", "article", "section", "div", "p", "td", "dd", "tr"}


def blocked(url):
    """Reject directories, social platforms, filing links and hosting homepages."""
    host = (urlsplit(url).hostname or "").lower()
    domain = key(url)
    if domain in denied or any(host == item or host.endswith("." + item) for item in denied):
        return True
    return host in STATIC_HOMES or bool(BEIAN_RE.search(host + urlsplit(url).path))


def anchor_text(anchor):
    label = tidy(anchor.text_content())
    if not label:
        label = tidy(
            anchor.get("aria-label", "")
            or anchor.get("title", "")
            or " ".join(anchor.xpath(".//img/@alt"))
        )
    return label[:120]


def context_text(anchor, label):
    """Keep at most 160 characters around the link in its nearest card container."""
    node = anchor.getparent()
    while node is not None and node.tag not in CONTAINERS | {"body", "html"}:
        node = node.getparent()
    if node is None or node.tag in {"body", "html"}:
        text = tidy(" ".join([anchor.text_content(), anchor.tail or ""]))
    else:
        text = tidy(node.text_content())
    if len(text) <= 160:
        return text
    position = text.casefold().find(label.casefold()) if label else -1
    start = max(0, position - 40) if position >= 0 else 0
    return text[start : start + 160]


def school_clue(text):
    """Return a short source snippet only when it contains a public school hint."""
    return text if SCHOOL_RE.search(text) else ""


def extract_friend_links(base_url, source_html, known_keys):
    """Parse one local HTML string without performing any network requests.

    Return {"friend_pages": [...], "candidates": [...]}. Candidates contain
    url/title_hint/school_clue; the CLI adds the original campus attribution.
    """
    base_url = clean(base_url)
    if not base_url:
        raise ValueError("base_url must be a clean HTTPS URL")
    known = known_keys
    base_host = urlsplit(base_url).hostname
    base_key = key(base_url)
    try:
        doc = lxml_html.fromstring(
            source_html, parser=lxml_html.HTMLParser(no_network=True, recover=True)
        )
    except (etree.LxmlError, ValueError):
        return {"friend_pages": [], "candidates": []}

    for meta in doc.xpath("//meta[@name][@content]"):
        if meta.get("name").lower() in {"robots", "webshowdirectory", "googlebot"} and re.search(
            r"\b(?:noindex|none)\b", meta.get("content"), re.IGNORECASE
        ):
            return {"friend_pages": [], "candidates": []}
    for node in doc.xpath("//script|//style|//template|//noscript|//*[@hidden]"):
        node.drop_tree()

    friend_pages = []
    about_pages = []
    page_keys = set()
    candidates = []
    candidate_keys = set()
    for anchor in doc.xpath("//a[@href]"):
        try:
            url = clean(urljoin(base_url, anchor.get("href", "").strip()))
        except ValueError:
            continue
        if not url:
            continue
        host = urlsplit(url).hostname
        label = anchor_text(anchor)
        path = urlsplit(url).path
        if host == base_host:
            if url == base_url or url in page_keys:
                continue
            if FRIEND_RE.search(label + " " + path):
                friend_pages.append(url)
                page_keys.add(url)
            elif ABOUT_RE.match(path):
                about_pages.append(url)
                page_keys.add(url)
            continue
        domain = key(url)
        if (
            domain == base_key
            or domain in known
            or domain in candidate_keys
            or blocked(url)
        ):
            continue
        context = context_text(anchor, label)
        candidates.append(
            {
                "url": url,
                "title_hint": label or host,
                "school_clue": school_clue(context),
            }
        )
        candidate_keys.add(domain)
    return {
        "friend_pages": (friend_pages + about_pages)[:MAX_FRIEND_PAGES],
        "candidates": candidates,
    }


def load_campuses(path=OUT / "campuses.js"):
    prefix = "const webshowCampuses = "
    text = path.read_text(encoding="utf8")
    if not text.startswith(prefix):
        raise ValueError("Unrecognized campuses file")
    return json.loads(text[len(prefix) :])


def sources(root=ROOT):
    """Load crawl seeds and all domain keys already present in both public datasets."""
    library = root / "showcase" / "library"
    campuses = load_campuses(library / "campuses.js")
    known = {key(row[0]) for row in load_public(library / "sites.js")}
    seeds = []
    for campus in campuses:
        for resource in campus.get("resources", []):
            known.add(key(resource["url"]))
        for site in campus["sites"]:
            url = clean(site["url"])
            if url:
                known.add(key(url))
                seeds.append((campus["name"], url))
    return seeds, known


def safe_session():
    """Use the existing public-IP resolver with a hard ten-second request timeout."""
    connector = aiohttp.TCPConnector(
        limit=4,
        limit_per_host=1,
        ttl_dns_cache=90,
        family=socket.AF_INET,
        resolver=PublicDNS(),
        ssl=ssl.create_default_context(),
    )
    return aiohttp.ClientSession(
        connector=connector,
        cookie_jar=aiohttp.DummyCookieJar(),
        trust_env=False,
        timeout=aiohttp.ClientTimeout(total=PAGE_TIMEOUT, connect=5, sock_read=5),
        headers=headers,
    )


async def fetch_page(session, url):
    # check.fetch enforces robots.txt, same-site redirects, HTML-only responses,
    # an HTTP noindex check and a 240000-byte cap (below 1 MiB).
    return await asyncio.wait_for(fetch(session, url), timeout=PAGE_TIMEOUT)


async def run(seeds, known_keys, output, limit):
    """Crawl at most one seed plus two friend pages per seed; write hints only."""
    count = 0
    seen = set(known_keys)
    with output.open("x", encoding="utf8", newline="\n") as stream:
        async with safe_session() as session:
            for campus, seed in seeds[:limit]:
                pages = [seed]
                index = 0
                while index < len(pages) and index <= MAX_FRIEND_PAGES:
                    try:
                        final, text = await fetch_page(session, pages[index])
                        result = extract_friend_links(final, text, seen)
                    except (
                        asyncio.TimeoutError,
                        aiohttp.ClientError,
                        OSError,
                        ValueError,
                        UnicodeError,
                        LookupError,
                        etree.LxmlError,
                        Skip,
                    ) as error:
                        print(f"Skipped {pages[index]}: {error}", file=sys.stderr)
                        index += 1
                        continue
                    index += 1
                    if index == 1:
                        pages.extend(result["friend_pages"])
                    for candidate in result["candidates"]:
                        row = {
                            "url": candidate["url"],
                            "title_hint": candidate["title_hint"],
                            "from_campus": campus,
                            "from_site": seed,
                            "school_clue": candidate["school_clue"],
                        }
                        stream.write(json.dumps(row, ensure_ascii=False) + "\n")
                        stream.flush()
                        seen.add(key(candidate["url"]))
                        count += 1
    return count


def output_path(raw, root=ROOT):
    """Permit output outside the repository, or only in ignored .verification/."""
    path = raw.expanduser().resolve()
    root = root.resolve()
    verification = root / ".verification"
    repository = next(
        (parent for parent in path.parents if (parent / ".git").exists()), None
    )
    if repository is not None and repository != root:
        raise ValueError("Output must be outside other Git worktrees")
    if path == verification or path.is_dir():
        raise ValueError("Output must be a JSONL file, not a directory")
    if path.is_relative_to(root) and not path.is_relative_to(verification):
        raise ValueError("Repository output must be inside .verification/")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "--limit", type=int, default=50, help="Maximum curated seed sites to visit"
    )
    args = parser.parse_args()
    if args.limit < 1:
        parser.error("--limit must be positive")
    try:
        output = output_path(args.output)
    except ValueError as error:
        parser.error(str(error))
    output.parent.mkdir(parents=True, exist_ok=True)
    seeds, known = sources()
    try:
        count = asyncio.run(run(seeds, known, output, args.limit))
    except FileExistsError:
        parser.error(f"Refusing to overwrite existing output: {output}")
    print(f"Wrote {count} new candidates to {output}")


if __name__ == "__main__":
    main()

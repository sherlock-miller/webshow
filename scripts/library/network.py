"""Recheck published entry pages from a confirmed mainland connection."""

import argparse
import asyncio
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import getproxies

from check import clean, inspect, session
from export_sites import ROOT, load_public

ZONE = timezone(timedelta(hours=8))
SHOWCASE = ROOT / "showcase"
NETWORK_ERRORS = {
    "ConnectionTimeoutError", "SocketTimeoutError", "TimeoutError",
    "ClientConnectorError", "ClientConnectorDNSError", "ServerDisconnectedError",
    "ClientOSError", "ClientConnectionResetError",
}


def catalogues():
    picks = re.findall(r"url: '([^']+)'", (SHOWCASE / "picks.js").read_text(encoding="utf8"))
    raw = (SHOWCASE / "library/campuses.js").read_text(encoding="utf8")
    campuses = json.loads(raw.split("=", 1)[1])
    sites = sorted(load_public(), key=lambda row: ("中文" not in row[3], not row[8]))
    library = [s["url"] for c in campuses for s in c["sites"]] + [s[0] for s in sites]
    seeds = (ROOT / "catalog.mjs").read_text(encoding="utf8").split("export const sampleSubmission")[0]
    picks.extend(re.findall(r"url: '([^']+)'", seeds))
    return picks, library


def outcome(result):
    if "error" in result:
        return result["error"]
    title = result["title"]
    if not title or re.search(
        r"just a moment|access denied|checking your browser|captcha|forbidden|"
        r"verify you are human|page not found|security check|域名停靠|安全验证|无法访问|网站已关闭",
        title, re.I,
    ):
        return "uncertain"
    return "ok" if result["chars"] >= 40 or result["controls"] else "thin"


def records(path):
    history = {}
    if path.exists():
        with path.open(encoding="utf8") as f:
            for line in f:
                if not line.endswith("\n"):
                    raise ValueError("Repair incomplete last record before resuming")
                url, stamp, status = json.loads(line)
                history.setdefault(url, []).append((stamp, status))
    return history


async def check_route(client, alternate=False):
    async with client.get("https://www.cloudflare.com/cdn-cgi/trace", allow_redirects=False) as r:
        lines = (await r.text()).splitlines()
        country = next((v[4:] for v in lines if re.fullmatch("loc=[A-Z]{2}", v)), None)
        if r.status != 200 or not country or (country == "CN") == alternate or "warp=off" not in lines:
            raise RuntimeError("Unexpected exit region")


def failed_twice(attempts):
    return len(attempts) == 2 and all(code in NETWORK_ERRORS for _, code in attempts)


def classify(attempts, alternate):
    if not attempts:
        return "unknown"
    stamp, status = attempts[-1]
    if status == "ok":
        return "cn" if len(attempts) == 1 else "mixed"
    if failed_twice(attempts) and alternate:
        end, other = alternate[-1]
        delta = datetime.fromisoformat(end) - datetime.fromisoformat(stamp)
        if other == "ok" and timedelta(0) <= delta <= timedelta(days=1):
            return "proxy"
    return "unknown"


def datasets():
    picks, library = catalogues()
    return [
        (picks, "networkPicks", SHOWCASE / "network-data.js"),
        (library, "networkLibrary", SHOWCASE / "library/network-data.js"),
    ]


def write_data(name, path, rows):
    data = json.dumps(rows, separators=(",", ":")).replace('","https://', '",\n"https://')
    path.write_text(f"const {name} = {data}\n", encoding="utf8", newline="\n")


def prune():
    """Remove withdrawn URLs without expiring or renewing any other checks."""
    for urls, name, path in datasets():
        if path.exists():
            allowed = set(urls)
            groups = json.loads(path.read_text(encoding="utf8").removeprefix(f"const {name} = "))
            for _, _, group in groups:
                group[:] = [url for url in group if url in allowed]
            write_data(name, path, [row for row in groups if row[2]])


def export(log, other):
    direct = records(log)
    alternate = records(other) if other else {}
    files = datasets()
    if any(set(urls) - direct.keys() for urls, _, _ in files):
        raise ValueError("Incomplete direct check. Resume before replacing the snapshot.")
    for urls, name, path in files:
        groups = defaultdict(list)
        counts = Counter()
        for url in sorted(set(urls)):
            attempts = direct.get(url)
            code = classify(attempts, alternate.get(url))
            counts[code] += 1
            if code != "unknown":
                day = datetime.fromisoformat(attempts[-1][0]).astimezone(ZONE).date().isoformat()
                groups[day, code].append(url)
        rows = [[date, code, group] for (date, code), group in sorted(groups.items())]
        write_data(name, path, rows)
        print(name, counts)


async def run(path, workers, limit, compare=None):
    history = records(path)
    urls = list(dict.fromkeys(url for group in catalogues() for url in group))
    if any(clean(url) != url.split("#")[0] for url in urls):
        raise ValueError("Review unsupported entry URL")
    counts = Counter()
    proxy = None
    if compare:
        direct = records(compare)
        urls = [u for u in urls if failed_twice(direct.get(u, []))]
        proxy = getproxies().get("https", "")
        parsed = urlsplit(proxy)
        if parsed.hostname != "127.0.0.1" or parsed.scheme != "http" or parsed.username:
            raise ValueError("Expected an existing unauthenticated loopback HTTP proxy")
    async with session(workers, proxy=proxy) as client:
        await check_route(client, bool(compare))
        with path.open("a", encoding="utf8") as output:
            async def worker(queue):
                for url in queue:
                    status = outcome(await inspect(client, clean(url)))
                    stamp = datetime.now(ZONE).isoformat(timespec="seconds")
                    history.setdefault(url, []).append((stamp, status))
                    output.write(json.dumps([url, stamp, status]) + "\n")
                    output.flush()
                    counts[status] += 1
                    if counts.total() % 250 == 0:
                        print(stamp, counts.total(), counts.most_common(5), flush=True)

            for attempt in range(1 if compare else 2):
                pending = [url for url in urls if len(history.get(url, [])) == attempt
                           and (not attempt or history[url][-1][1] in NETWORK_ERRORS)]
                pending = pending[:max(0, limit-counts.total())]
                if not pending:
                    continue
                print("Pass", attempt+1, len(pending), flush=True)
                for start in range(0, len(pending), 2000):
                    queue = iter(pending[start:start+2000])
                    await asyncio.gather(*(worker(queue) for _ in range(workers)))
                    await check_route(client, bool(compare))
    print(counts)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path, nargs="?")
    parser.add_argument("--prune", action="store_true", help="Remove withdrawn entries only, without requests")
    parser.add_argument("--workers", type=int, default=8, choices=range(1, 81))
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("--compare", type=Path, help="Compare twice-failed entries from this direct log via the configured local proxy")
    parser.add_argument("--export", action="store_true", help="Write the public results from a direct log, without requests")
    parser.add_argument("--alternate", type=Path, help="Optional comparison log for export")
    args = parser.parse_args()
    if args.prune:
        if args.log or args.compare or args.export or args.alternate:
            parser.error("Use --prune alone")
        prune()
        raise SystemExit()
    if not args.log or args.limit < 1 or (args.export and args.compare) or (args.alternate and not args.export):
        parser.error("Invalid mode or limit")
    if args.export:
        if not args.log.is_file() or (args.alternate and not args.alternate.is_file()):
            parser.error("Missing input log")
        export(args.log, args.alternate)
    else:
        if args.compare and args.compare.resolve() == args.log.resolve():
            parser.error("Keep the two logs separate")
        asyncio.run(run(args.log, args.workers, args.limit, args.compare))

"""Read public HTML only. Never load scripts, images, cookies or browser state."""

import asyncio
import ipaddress
import re
import socket
import ssl
import urllib.parse as u
from datetime import datetime, timedelta, timezone

import aiohttp
import tldextract
from lxml import etree, html
from protego import Protego

suffix = tldextract.TLDExtract(
    suffix_list_urls=(), cache_dir=None, include_psl_private_domains=True
)
UA = "WebshowDirectory"
headers = {
    "User-Agent": UA + "/1.0 (+https://github.com/sherlock-miller/webshow)",
    "Accept-Encoding": "gzip, deflate",
}
denied = {
    "github.com",
    "gitlab.com",
    "codeberg.org",
    "youtube.com",
    "youtu.be",
    "google.com",
    "facebook.com",
    "instagram.com",
    "x.com",
    "twitter.com",
    "linkedin.com",
    "medium.com",
    "substack.com",
    "reddit.com",
    "tiktok.com",
    "ycombinator.com",
    "w3cay.com",
    "archive.org",
    "producthunt.com",
    "apple.com",
    "itch.io",
    "amazon.com",
    "npmjs.com",
    "newsblur.com",
    "discord.com",
    "discord.gg",
    "vimeo.com",
    "microsoft.com",
    "vercel.com",
    "openai.com",
    "wikipedia.org",
    "bsky.app",
    "patreon.com",
    "feedburner.com",
    "t.me",
    "weibo.com",
    "qq.com",
    "baidu.com",
    "bilibili.com",
    "zhihu.com",
    "csdn.net",
    "cnblogs.com",
    "notion.so",
    "figma.com",
    "bit.ly",
    "tinyurl.com",
    "goo.gl",
    "t.co",
    "dev.to",
    "sourceforge.net",
    "huggingface.co",
    "stackoverflow.com",
    "pypi.org",
    "crates.io",
    "chromewebstore.google.com",
    "googleusercontent.com",
    "githubusercontent.com",
    "blogspot.com",
    "wordpress.com",
    "wordpress.org",
}


def clean(raw, special=False):
    if not raw or len(raw) > 240 or re.search(r'[\x00-\x20\\<>"\x60{}]', raw):
        return
    try:
        a = u.urlsplit(raw)
        host = a.hostname or ""
        if (
            a.scheme != "https"
            or a.netloc.lower() != host
            or not re.fullmatch(
                r"(?:[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.|[a-z0-9]\.)+[a-z]{2,24}", host
            )
        ):
            return
        if "xn--" in host or host.endswith(
            (
                ".local",
                ".internal",
                ".test",
                ".onion",
                ".arpa",
                ".example",
                ".invalid",
                ".localhost",
            )
        ):
            return
        if a.query and not all(
            k.lower().startswith("utm_")
            for k in u.parse_qs(a.query, keep_blank_values=True)
        ):
            return
        if (
            "//" in a.path
            or ".." in a.path
            or not re.fullmatch(r"[/a-zA-Z0-9~_.+@-]*", a.path)
        ):
            return
        if not special and re.search(
            r"\.(?:xml|zip|pdf|gif|png|svg|js|css|mp\d|jpg|webp|atom|rss|txt|json|gz|md|exe|apk)$|(?:^|/)(?:login|logout|signin|signup|register|redirect|go|download|checkout|admin|auth|account|oauth|out|unsubscribe|invite|track|wp-admin|rss|feed|atom)(?:/|$)",
            a.path,
            re.IGNORECASE,
        ):
            return
        return "https://" + host + (a.path or "/")
    except ValueError:
        return


def key(url):
    host = u.urlsplit(url).hostname
    return suffix(host).top_domain_under_public_suffix or host.removeprefix("www.")


class PublicDNS(aiohttp.resolver.ThreadedResolver):
    async def resolve(self, host, port=443, family=socket.AF_INET):
        results = await super().resolve(host, port, socket.AF_INET)
        for row in results:
            ip = ipaddress.ip_address(row["host"])
            if not ip.is_global or ip.is_multicast or ip.is_reserved:
                raise OSError("non-public address")
        return results


def session(limit, *, proxy=None):
    resolver = PublicDNS()

    async def validate_destination(request, handler):
        # A proxy connection skips the normal resolver for the target host.
        await resolver.resolve(request.url.host)
        return await handler(request)

    connector = aiohttp.TCPConnector(
        limit=limit,
        limit_per_host=1,
        ttl_dns_cache=90,
        family=socket.AF_INET,
        resolver=resolver,
        ssl=ssl.create_default_context(),
    )
    return aiohttp.ClientSession(
        connector=connector,
        cookie_jar=aiohttp.DummyCookieJar(),
        trust_env=False,
        proxy=proxy,
        middlewares=(validate_destination,) if proxy else (),
        timeout=aiohttp.ClientTimeout(total=15, connect=8, sock_read=8),
        headers=headers,
    )


class Skip(Exception):
    pass


async def read(r, cap):
    data = bytearray()
    async for block in r.content.iter_chunked(16384):
        data.extend(block)
        if len(data) >= cap:
            break
    return bytes(data[:cap])


async def robots(s, url):
    path = "https://" + u.urlsplit(url).netloc + "/robots.txt"
    for _ in range(5):
        async with s.get(path, allow_redirects=False) as r:
            if r.status in (404, 410):
                return None
            if r.status in (301, 302, 303, 307, 308):
                dest = clean(u.urljoin(path, r.headers.get("Location", "")), True)
                if (
                    not dest
                    or key(dest) != key(path)
                    or not dest.endswith("/robots.txt")
                ):
                    raise Skip("robots-redirect")
                path = dest
                continue
            if r.status != 200:
                raise Skip("robots-" + str(r.status))
            b = await read(r, 512000)
            if len(b) >= 512000:
                raise Skip("robots-size")
            text = b.decode("utf-8-sig", "replace")
            if "<html" in text[:500].lower():
                return None
            return Protego.parse(text)
    raise Skip("robots-loop")


async def fetch(s, url, config=False):
    seen = set()
    policy = {}
    for _ in range(5):
        if url in seen:
            raise Skip("loop")
        seen.add(url)
        host = u.urlsplit(url).netloc
        if host not in policy:
            policy[host] = await robots(s, url)
        rules = policy[host]
        if rules and not rules.can_fetch(url, UA):
            raise Skip("robots-disallow")
        delay = (rules.crawl_delay(UA) if rules else 0) or 0.35
        if delay > 12:
            raise Skip("delay")
        await asyncio.sleep(max(0.35, delay))
        async with s.get(url, allow_redirects=False) as r:
            if r.status in (301, 302, 303, 307, 308):
                target = clean(u.urljoin(url, r.headers.get("Location", "")), config)
                if not target or key(target) != key(url):
                    raise Skip("redirect")
                url = target
                continue
            if r.status != 200:
                raise Skip("page-" + str(r.status))
            if "attachment" in r.headers.get("Content-Disposition", "").lower():
                raise Skip("attachment")
            if re.search(
                "noindex|none",
                ",".join(r.headers.getall("X-Robots-Tag", [])),
                re.IGNORECASE,
            ):
                raise Skip("noindex")
            if not config and r.content_type not in [
                "text/html",
                "application/xhtml+xml",
            ]:
                raise Skip("type")
            data = await read(r, 128000 if config else 240000)
            encoding = r.charset
            if not encoding:
                m = re.search(rb'charset=["\x27 ]?([\w-]+)', data[:4000], re.IGNORECASE)
                encoding = m[1].decode("ascii") if m else "utf8"
            try:
                text = data.decode(encoding, "replace")
            except (LookupError, UnicodeError):
                text = data.decode("utf8", "replace")
            return url, text
    raise Skip("hops")


def tidy(text):
    return " ".join(
        re.sub(
            r"[\x00-\x08\x0e-\x1f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]",
            "",
            text,
        ).split()
    )


def extract(url, text):
    if not text.strip():
        raise Skip("empty")
    doc = html.fromstring(text, parser=html.HTMLParser(no_network=True, recover=True))
    meta = {
        m.get("name", m.get("property", "")).lower(): m.get("content", "")
        for m in doc.xpath("//meta")
    }
    for m in doc.xpath("//meta"):
        if m.get("http-equiv", "").lower() == "refresh":
            raise Skip("refresh")
        if m.get("name", "").lower() in [
            "robots",
            "googlebot",
            UA.lower(),
        ] and re.search(r"\b(noindex|none)\b", m.get("content", ""), re.IGNORECASE):
            raise Skip("noindex")
    if re.search(
        "Please remove this page from Webshow|请\\s*Webshow\\s*停止推荐|请勿收录|禁止收录",
        text,
        re.IGNORECASE,
    ):
        raise Skip("opt-out")
    title = tidy(doc.findtext(".//title", "") or meta.get("og:title", ""))
    lang = doc.get("lang", "").lower()[:8]
    # Keep language codes only. Never visit or export alternate URLs.
    alternates = sorted({
        link.get("hreflang").strip().lower()[:16]
        for link in doc.xpath("//head/link[@hreflang and @href]")
        if "alternate" in link.get("rel", "").lower().split()
    })
    desc = tidy(meta.get("description", "") or meta.get("og:description", ""))[:300]
    etree.strip_elements(
        doc,
        "script",
        "style",
        "template",
        "svg",
        "noscript",
        # libxml may nest an implicit body under head when both end tags are omitted.
        "head" if doc.find("body") is not None else "title",
        "iframe",
        with_tail=False,
    )
    body = tidy(" ".join(doc.itertext()))
    heads = [
        tidy(x.text_content())[:110]
        for x in doc.xpath("//h1|//h2|//h3|//article/header")[:10]
    ]
    links = [tidy(x.text_content())[:100] for x in doc.xpath("//a[@href]")[:120]]
    return {
        "url": url,
        "title": title[:200],
        "description": desc,
        "lang": lang,
        "alternates": alternates,
        "chars": len(body),
        "body": body[:5000],
        "links": len(links),
        "labels": [x for x in links if len(x) > 10][:12],
        "heads": heads,
        "dates": len(re.findall(r"\b20(?:1\d|2\d)\b", body[:5000])),
        "articles": len(doc.xpath("//article|//time")),
        "controls": len(
            doc.xpath("//button|//canvas|//input|//textarea|//select|//video|//audio")
        ),
        "checked": datetime.now(timezone(timedelta(hours=8))).date().isoformat(),
    }


async def inspect(s, url):
    try:
        final, text = await asyncio.wait_for(fetch(s, url), timeout=40)
        return extract(final, text)
    except Skip as e:
        return {"error": str(e)}
    except (
        aiohttp.ClientError,
        OSError,
        ValueError,
        UnicodeError,
        etree.LxmlError,
        LookupError,
    ) as e:
        return {"error": type(e).__name__}

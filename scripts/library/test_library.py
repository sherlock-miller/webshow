"""Offline regression tests. No requests are made."""

import json
import tempfile
import unittest
from pathlib import Path

from candidates import distinct, wander
from network import classify, datasets, outcome
from check import Skip, clean, extract, key
from export_sites import OUT, load_public, order, write
from discover_campuses import extract_friend_links, output_path
from select_sites import blocked, evaluate, language, language_label, select


class Directory(unittest.TestCase):
    def test_network_snapshot(self):
        for urls, name, path in datasets():
            seen = set()
            allowed = set(urls)
            data = path.read_text(encoding="utf8")
            self.assertTrue(data.startswith(f"const {name} = "))
            for date, code, group in json.loads(data.split("=", 1)[1]):
                self.assertRegex(date, r"^20[0-9]{2}-[0-9]{2}-[0-9]{2}$")
                self.assertIn(code, ("cn", "mixed", "proxy"))
                self.assertTrue(group)
                for url in group:
                    self.assertIn(url, allowed)
                    self.assertNotIn(url, seen)
                    seen.add(url)

    def test_network_evidence(self):
        t = "2026-12-31T10:00:00+08:00"
        timeout = (t, "ConnectionTimeoutError")
        ok = (t, "ok")
        self.assertEqual(classify([], [ok]), "unknown")
        self.assertEqual(classify([ok], []), "cn")
        self.assertEqual(classify([timeout, ok], []), "mixed")
        self.assertEqual(classify([timeout], [ok]), "unknown")
        self.assertEqual(classify([timeout, timeout], [ok]), "proxy")
        self.assertEqual(classify([timeout, timeout], [timeout]), "unknown")
        self.assertEqual(classify([timeout, timeout], [("2027-01-02T10:00:00+08:00", "ok")]), "unknown")
        for reason in ("robots-403", "page-404", "ClientConnectorCertificateError", "thin"):
            self.assertEqual(classify([timeout, (t, reason)], [ok]), "unknown")
        self.assertEqual(outcome({"title": "Just a moment...", "chars": 300}), "uncertain")
        self.assertEqual(outcome({"title": "Starter", "chars": 0, "controls": 0}), "thin")

    def test_canonical(self):
        self.assertEqual(
            clean("https://WWW.example.com?utm_source=x#top"),
            "https://www.example.com/",
        )
        for site in (
            "http://a.org/",
            "https://user@a.org/",
            "https://127.0.0.1/",
            "https://a.org:8443/",
            "https://a.org/?token=secret",
            "https://a.org/foo.exe",
            "https://a.local/",
            "https://a.org/../go",
            "https://a.org/login",
            "https://a.org/a\\b",
        ):
            self.assertIsNone(clean(site), site)
        self.assertEqual(key("https://www.photo.example.co.uk/"), "example.co.uk")
        self.assertNotEqual(
            key("https://first.github.io/"), key("https://second.github.io/")
        )
        seeds = [
            ("https://example.org/page", "H", "123"),
            ("https://www.example.org/", "K", ""),
        ]
        self.assertEqual(list(distinct(seeds)), [list(seeds[0])])

    def test_wander_links_only(self):
        sample = """const wander = {
          pages: ['https://alpha.org/', 'https://b.org/'],
          consoles: ["https://console.org/wander/"],
          ignore: ['https://ignored.org/']
        }"""
        self.assertEqual(
            list(wander(sample)),
            [
                ("pages", "https://alpha.org/"),
                ("pages", "https://b.org/"),
                ("consoles", "https://console.org/wander/"),
            ],
        )

    def test_exclusions(self):
        url = "https://example.org/"
        for snippet in (
            '<meta name="robots" content="noindex">',
            '<meta http-equiv="Refresh" content="0">',
            "请 Webshow 停止推荐此页",
            "Please remove this page from Webshow",
        ):
            with self.assertRaises(Skip):
                extract(url, "<html><head>" + snippet + "</head></html>")
        for title in (
            "Domain for sale",
            "Coming Soon",
            "403 Forbidden",
            "Foo kazino",
            "NBA直播",
            "数字资产交易平台",
            "Example News",
        ):
            page = extract(url, "<html><title>" + title + "</title><p>small</p></html>")
            self.assertIsInstance(evaluate([key(url), url, "K", "", page]), str)

    def test_site_languages(self):
        def classify(tag, body, head=""):
            site = extract(
                "https://sample.org/",
                f'<html lang="{tag}"><head><title>Lab</title>{head}</head>'
                f"<body>{body}</body></html>",
            )
            return language_label(site, language(site))

        self.assertEqual(classify("zh-Hant", "我的筆記"), "中文")
        self.assertEqual(classify("en", "这是中文内容" * 20), "中文")
        self.assertEqual(classify("ja-JP", "海の見える駅"), "日文")
        self.assertEqual(classify("ko", "안녕하세요"), "韩文")
        self.assertEqual(classify("de_AT", "Archiv"), "德文")
        self.assertEqual(classify("en-US", "Japanese ポーのブログ"), "英文")
        self.assertEqual(classify("en", "English | 简体中文 日本語"), "英文、中文、日文")
        self.assertEqual(
            classify("en", "Article " * 80 + "English Nederlands Italiano Português(BR) 繁體中文 日本語 한국어"),
            "英文、中文、日文、韩文、葡萄牙文",
        )
        self.assertEqual(classify("en", "English article about 中文 and 日本語"), "英文")
        self.assertEqual(classify("en", "Deutsch Español 中文"), "英文")
        self.assertEqual(classify("zh", "中文 中文 English 中文"), "中文、英文")
        self.assertEqual(classify("", "123"), "未标注")
        self.assertEqual(classify("nl", "Archief"), "其他")
        self.assertEqual(
            classify(
                "en", "Demo",
                '<link rel="alternate" hreflang="zh-CN" href="/cn">'
                '<link rel="alternate" hreflang="zh-Hant" href="/tw">'
                '<link rel="alternate" hreflang="x-default" href="/">'
                '<link rel="canonical" hreflang="fr" href="/fr">',
            ),
            "英文、中文",
        )

    def test_pipeline(self):
        records = []
        for i in [1, 2]:
            url = "https://sample" + str(i) + ".org/"
            text = (
                '<html lang="en"><title>Sketchbook '
                + str(i)
                + "</title><article><h1>Illustrations</h1>"
                + ("My recent illustrations and drawings. " * 18)
                + "</article></html>"
            )
            records.append([key(url), url, "H", "123", extract(url, text)])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "local.jsonl"
            path.write_text(
                "".join(json.dumps(r) + "\n" for r in records), encoding="utf8"
            )
            sites, reasons = select([path])
            self.assertEqual(len(sites), 1)
            self.assertEqual(reasons["duplicate"], 1)
            self.assertEqual(sites[0][2], "设计创作")
            out = Path(tmp) / "sites.js"
            write(sites, out)
            self.assertNotIn("My recent", out.read_text(encoding="utf8"))
            self.assertEqual(load_public(out), sites)
            with self.assertRaises(ValueError):
                list(order(sites + sites))
            for invalid in ["", "中文、中文", "英文、未标注", "法文、其他", "未知语言"]:
                with self.assertRaises(ValueError):
                    list(order([sites[0][:3] + [invalid] + sites[0][4:]]))

    def test_roundtrip(self):
        self.assertEqual(list(order(load_public())), load_public())

    def test_campus_domains(self):
        # The curated list survives bulk rebuilds. Apply the same public-suffix
        # and removal checks across both sources before publishing a new batch.
        domains = {key(row[0]) for row in load_public()}
        text = (OUT / "campuses.js").read_text(encoding="utf8")
        for campus in json.loads(text.removeprefix("const webshowCampuses = ")):
            for resource in campus.get("resources", []):
                url = resource["url"]
                self.assertEqual(clean(url), url)
                self.assertFalse(blocked(key(url)))
            for site in campus["sites"]:
                url = site["url"]
                self.assertEqual(clean(url), url)
                if "evidence" in site:
                    self.assertEqual(clean(site["evidence"]), site["evidence"])
                domain = key(url)
                self.assertNotIn(domain, domains)
                self.assertFalse(blocked(domain))
                domains.add(domain)


class CampusDiscovery(unittest.TestCase):
    def test_extract_friend_pages_and_public_hints(self):
        source = """
        <a href="/about">About</a>
        <a href="/p/links/">友链</a>
        <a href="/friends/">Friends</a>
        <a href="/partners/">伙伴</a>
        <ul><li><a href="https://student.dev/notes/">小林的笔记</a> · ZJU 课程手记</li></ul>
        <a href="https://student.dev/duplicate/">重复域名</a>
        <a href="https://known.dev/">已收录</a>
        <a href="https://www.github.com/reader">社交平台</a>
        <a href="https://bilibili.com/">视频平台</a>
        <a href="https://github.io/">托管首页</a>
        <a href="https://icp.gov.cn/">备案</a>
        <a href="https://secret.dev/?token=example">临时链接</a>
        <a href="http://plain.dev/">明文链接</a>
        <a href="https://[broken/">无效链接</a>
        <div hidden><a href="https://hidden.dev/">隐藏链接</a></div>
        """
        result = extract_friend_links("https://seed.dev/", source, {"known.dev"})
        self.assertEqual(
            result["friend_pages"],
            ["https://seed.dev/p/links/", "https://seed.dev/friends/"],
        )
        self.assertEqual(result["candidates"], [{
            "url": "https://student.dev/notes/",
            "title_hint": "小林的笔记",
            "school_clue": "小林的笔记 · ZJU 课程手记",
        }])

    def test_noindex_page_is_excluded(self):
        source = '<meta name="robots" content="nofollow, noindex"><a href="https://student.dev/">笔记</a>'
        self.assertEqual(
            extract_friend_links("https://seed.dev/", source, set()),
            {"friend_pages": [], "candidates": []},
        )

    def test_output_rejects_source_directories(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            output = root / ".verification" / "campuses.jsonl"
            self.assertEqual(output_path(output, root), output.resolve())
            with self.assertRaises(ValueError):
                output_path(root / "scripts" / "campuses.jsonl", root)


if __name__ == "__main__":
    unittest.main()

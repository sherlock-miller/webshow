"""Offline regression tests. No requests are made."""

import json
import tempfile
import unittest
from pathlib import Path

from candidates import distinct, wander
from check import Skip, clean, extract, key
from export_sites import OUT, load_public, order, write
from select_sites import blocked, evaluate, select


class Directory(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()

"""Site-wide regression checks for canonical homepage navigation."""

import json
import re
import unittest
from pathlib import Path


REPO = Path(__file__).resolve().parents[1]
SITE_CONFIG = json.loads(
    (REPO / "homepage/content/site.json").read_text(encoding="utf-8")
)
CANONICAL_HOME = SITE_CONFIG["targetOrigin"].rstrip("/") + "/"
PUBLIC_PAGES = {
    "/": REPO / "index.html",
    "/homepage-preview/": REPO / "homepage-preview/index.html",
    "/research/": REPO / "research/index.html",
    "/case-studies/": REPO / "case-studies/index.html",
    **{str(path.relative_to(REPO)): path for path in (REPO / "cognitive-security/topic").rglob("index.html")},
    "/drivers/": REPO / "drivers/index.html",
    "/drivers/codebook/": REPO / "drivers/codebook/index.html",
    "/cognitive-security/": REPO / "cognitive-security/index.html",
}
SECTIONS = ["Understand behavior", "Influence behavior", "Examine evidence", "Develop skills"]
GLOBAL_LABELS = ("Home", *SECTIONS, "About", "Subscribe")


def header_markup(page: str) -> str:
    match = re.search(r"<header\b.*?</header>", page, flags=re.DOTALL)
    if match is None:
        raise AssertionError("Public page has no header")
    return match.group(0)


def is_home_target(value: str) -> bool:
    return value in {CANONICAL_HOME, "/"}


class SiteNavigationTests(unittest.TestCase):
    def test_canonical_home_comes_from_existing_site_configuration(self):
        self.assertEqual("https://psywerx.io/", CANONICAL_HOME)
        builder = (REPO / "homepage/tools/build_homepage.py").read_text(encoding="utf-8")
        template = (REPO / "homepage/src/homepage.template.html").read_text(
            encoding="utf-8"
        )
        self.assertIn('home_url = site["targetOrigin"].rstrip("/") + "/"', builder)
        self.assertEqual(4, template.count('href="{{HOME_URL}}"'))

    def test_every_public_header_uses_psywerx_home_and_global_menu(self):
        for route, path in PUBLIC_PAGES.items():
            with self.subTest(route=route):
                page = path.read_text(encoding="utf-8")
                header = header_markup(page)

                brand_links = re.findall(
                    r'<a\b[^>]*class="[^"]*(?:brand|wordmark|psywerx-global-brand)[^"]*"[^>]*href="([^"]+)"[^>]*aria-label="PSYWERX home"[^>]*>.*?<img\b[^>]*alt="PSYWERX"',
                    page,
                    flags=re.DOTALL,
                )
                self.assertGreaterEqual(len(brand_links), 1)
                self.assertTrue(all(is_home_target(link) for link in brand_links))

                home_links = re.findall(
                    r'<a\b[^>]*href="([^"]+)"[^>]*>\s*Home\s*</a>', header
                )
                self.assertGreaterEqual(len(home_links), 1)
                self.assertTrue(all(is_home_target(link) for link in home_links))

                for label in GLOBAL_LABELS:
                    self.assertIn(label, header)

    def test_sections_are_first_level_items_on_both_menus(self):
        for route, path in PUBLIC_PAGES.items():
            header = header_markup(path.read_text(encoding="utf-8"))
            menus = re.findall(r"<nav\b[^>]*>(.*?)</nav>", header, flags=re.S)
            self.assertEqual(len(menus), 2, route)
            for menu in menus:
                # Check the top row, not labels inside a single disclosure.
                self.assertEqual(re.findall(r"<summary>([^<]+)</summary>", menu), SECTIONS, route)
                row = re.sub(r"<details\b.*?</details>", "", menu, flags=re.S)
                self.assertEqual(re.findall(r"<a\b[^>]*>([^<]+)</a>", row), ["Home", "About", "Subscribe"], route)
                self.assertNotIn("Explore", menu, route)
                self.assertEqual(menu.count('class="psywerx-section-panel"'), 4)
                self.assertIn('href="/drivers/codebook/"', menu)
                self.assertIn('href="/cognitive-security/topic/"', menu)

    def test_header_matches_shared_markup(self):
        expected = (REPO / "shared/site-header.html").read_text(encoding="utf-8").strip()
        def normalized(value):
            return value.replace('href="' + CANONICAL_HOME + '"', 'href="/"').replace(' aria-current="page"', '')
        for route, path in PUBLIC_PAGES.items():
            with self.subTest(route=route):
                page = path.read_text(encoding="utf-8")
                self.assertEqual(normalized(header_markup(page)), normalized(expected))
                self.assertIn('/shared/site-header.css?', page)
                self.assertIn('/shared/site-header.js?', page)
                self.assertIn('src="/assets/wordmark.webp"', header_markup(page))
        self.assertIn('id="newsletter"', PUBLIC_PAGES["/"].read_text(encoding="utf-8"))
        self.assertNotIn("filter:brightness(0)", (REPO / "research/assets/research.css").read_text(encoding="utf-8"))

    def test_public_tools_load_the_shared_header_contract(self):
        expected = {
            "/drivers/": '../shared/site-header.css',
            "/drivers/codebook/": '../../shared/site-header.css',
            "/cognitive-security/": '../shared/site-header.css',
        }
        for route, stylesheet in expected.items():
            with self.subTest(route=route):
                page = PUBLIC_PAGES[route].read_text(encoding="utf-8")
                self.assertIn('href="/' + stylesheet.lstrip('./') + '?', page)
                self.assertIn('class="psywerx-global-header"', page)
                self.assertIn('class="psywerx-product-bar"', page)


if __name__ == "__main__":
    unittest.main(verbosity=2)

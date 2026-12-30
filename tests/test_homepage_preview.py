"""Offline and repository-integration acceptance tests for the homepage launch."""
import hashlib
import importlib.util
import json
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SOURCE = REPO / "homepage"
PREVIEW = REPO / "homepage-preview"
sys.path.insert(0, str(SOURCE / "tools"))
import research_stream as stream

spec = importlib.util.spec_from_file_location("builder", SOURCE / "tools/build_homepage.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def dataset():
    return tuple(
        json.loads((SOURCE / "content" / name).read_text(encoding="utf-8"))
        for name in ("site.json", "platform.json")
    )


def temporary_source():
    context = tempfile.TemporaryDirectory()
    root = Path(context.name)
    shutil.copytree(SOURCE / "content", root / "content")
    shutil.copytree(SOURCE / "src", root / "src")
    shutil.copytree(REPO / "data/research-stream", root / "data/research-stream")
    return context, root


class HomepageTests(unittest.TestCase):
    def test_approved_taxonomies(self):
        self.assertTrue(builder.validate(*dataset()))

    def test_exact_single_brand_line(self):
        self.assertEqual(dataset()[0]["brandLine"], "exploring the human condition from theory to practice")

    def test_approved_live_explorers(self):
        live = [tool for area in dataset()[1] for tool in area["tools"] if tool["status"] == "live"]
        self.assertEqual({tool["path"] for tool in live}, {"/drivers/", "/cognitive-security/", "/research/", "/case-studies/"})

    def test_learning_availability(self):
        tools = dataset()[1][-1]["tools"]
        self.assertEqual([tool["status"] for tool in tools], ["soon", "planned"])

    def test_menus_follow_the_four_section_directory(self):
        groups = builder.read_json(SOURCE / "content/preview-platform.json")
        menu = builder.resource_groups(groups, dataset()[1], menu=True)
        for dest in (REPO, PREVIEW):
            page = (dest / "index.html").read_text(encoding="utf-8")
            self.assertEqual(page.count(menu), 2)
            self.assertEqual(page.count('id="learning-section"'), 1)
            self.assertNotIn('class="front-course', page)
            self.assertNotIn('class="section learning-panel', page)
            self.assertNotIn("free online course", page.lower())

    def test_all_four_stream_categories(self):
        self.assertEqual({category["id"] for category in dataset()[0]["feedCategories"]}, set(builder.EXPECTED_FEED))

    def test_invalid_site_url_rejected(self):
        site, platform = dataset()
        site["targetOrigin"] = "javascript:alert(1)"
        with self.assertRaises(ValueError):
            builder.validate(site, platform)

    def test_unverified_newsletter_action_rejected(self):
        site, platform = dataset()
        site["newsletterAction"] = "https://example.com/subscribe"
        with self.assertRaises(ValueError):
            builder.validate(site, platform)

    def test_preview_has_no_cname(self):
        self.assertFalse((PREVIEW / "CNAME").exists())

    def test_preview_directory_and_mission(self):
        page = (PREVIEW / "index.html").read_text(encoding="utf-8")
        self.assertIn('content="noindex,nofollow"', page)
        self.assertIn(dataset()[0]["mission"], page)
        self.assertIn("attitudes, perceptions, and behavior", page)
        self.assertNotIn("Six areas. Connected knowledge.", page)
        self.assertNotIn("Explore the connections.", page)
        self.assertNotIn('href="#area-learning"', page)
        self.assertEqual(page.count('class="resource-group"'), 4)
        groups = builder.read_json(SOURCE / "content/preview-platform.json")
        self.assertEqual([g["label"] for g in groups], [
            "Understand behavior", "Influence behavior", "Examine evidence", "Develop skills"
        ])
        self.assertIn(builder.resource_groups(groups, dataset()[1]), page)
        self.assertEqual(page.count('class="resource"'), 9)
        self.assertEqual(page.count('<a class="resource"'), 4)
        self.assertEqual(page.count('class="availability is-live"'), 4)
        self.assertEqual(page.count('class="availability is-soon"'), 3)
        self.assertEqual(page.count('class="availability is-planned"'), 2)

    def test_public_homepage_has_the_approved_layout(self):
        page = (REPO / "index.html").read_text(encoding="utf-8")
        main = page.split('<main id="main">', 1)[1].split("</main>", 1)[0]
        groups = builder.read_json(SOURCE / "content/preview-platform.json")
        self.assertIn("attitudes, perceptions, and behavior", main)
        self.assertIn('id="archive-heading">Case of the day</h2>', main)
        self.assertIn(builder.resource_groups(groups, dataset()[1], link_prefix="."), main)
        self.assertEqual(main.count('class="resource-group"'), 4)
        self.assertLess(main.index('id="from-the-archive"'), main.index('id="platform"'))
        self.assertLess(main.index('id="platform"'), main.index('id="research"'))
        self.assertIn('id="feed-title">Recent research</h2>', main)
        self.assertIn('id="front-more"', main)
        self.assertNotIn("Homepage preview", page)
        self.assertNotIn("Six areas. Connected knowledge.", page)
        self.assertNotIn("Explore the connections.", page)
        self.assertIn('content="index,follow"', page)
        self.assertIn('<link rel="canonical" href="https://psywerx.io/">', page)

    def test_preview_only_links_to_live_resources(self):
        groups = builder.read_json(SOURCE / "content/preview-platform.json")
        groups[0]["tools"][1]["path"] = "/theories/"
        with self.assertRaisesRegex(ValueError, "Only live tools"):
            builder.resource_groups(groups, dataset()[1])

    def test_no_secret_or_private_source_urls(self):
        public_files = [REPO / "index.html", REPO / "robots.txt", REPO / "sitemap.xml", REPO / "data/research-stream/public_feed.json"] + list((REPO / "assets").glob("*"))
        text = "\n".join(
            path.read_text(encoding="utf-8")
            for path in public_files
            if path.suffix in (".html", ".js", ".css", ".json", ".txt", ".xml")
        )
        self.assertNotRegex(text, r"https://(?:docs\.google\.com|drive\.google\.com)")
        self.assertNotRegex(text, r"sk-[a-zA-Z0-9_-]{20,}|ghp_[a-zA-Z0-9]{20,}|C:\\\\Users")
        self.assertNotRegex(text, r"[ÃƒÂ¢Ãƒâ€šÃ¯Â¿Â½]")

    def test_verified_mailerlite_signup_form(self):
        page = (REPO / "index.html").read_text(encoding="utf-8")
        self.assertIn('action="https://assets.mailerlite.com/jsonp/2519483/forms/195936376173102135/subscribe"', page)
        self.assertIn('name="fields[email]"', page)
        self.assertIn('name="ml-submit" value="1"', page)
        self.assertIn('name="anticsrf" value="true"', page)
        self.assertIn('target="_blank"', page)
        self.assertNotIn("groot.mailerlite.com", page)

    def test_no_search_or_ai_control(self):
        page = (REPO / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('type="search"', page)
        self.assertNotIn("Ask PSYWERX", page)

    def test_all_root_assets_exist(self):
        page = (REPO / "index.html").read_text(encoding="utf-8")
        for asset in re.findall(r'(?:src|href)="(assets/[^\"]+)"', page):
            self.assertTrue((REPO / asset.partition("?")[0]).is_file(), asset)

    def test_homepage_uses_current_archive_script_and_styles(self):
        for base in [REPO, PREVIEW]:
            page = (base / "index.html").read_text(encoding="utf-8")
            for name in ("home.js", "home.css", "preview.css"):
                content = (base / "assets" / name).read_text(encoding="utf-8")
                version = hashlib.sha256(content.encode("utf-8")).hexdigest()[:12]
                self.assertIn(f'"assets/{name}?v={version}"', page)

    def test_release_build_is_deterministic(self):
        context, root = temporary_source()
        with context:
            builder.build("release", "local", root)
            first = {path.relative_to(root / "site"): path.read_bytes() for path in (root / "site").rglob("*") if path.is_file()}
            first_public = (root / "data/research-stream/public_feed.json").read_bytes()
            builder.build("release", "local", root)
            second = {path.relative_to(root / "site"): path.read_bytes() for path in (root / "site").rglob("*") if path.is_file()}
            self.assertEqual(first, second)
            self.assertEqual(first_public, (root / "data/research-stream/public_feed.json").read_bytes())

    def test_release_includes_only_published_database_records(self):
        context, root = temporary_source()
        with context:
            database = root / "data/research-stream/research_items.jsonl"
            records = stream.load_database(database)
            published = [record for record in records if record["streamDecision"] == "publish"]
            excluded = [record for record in records if record["streamDecision"] != "publish"]
            report = builder.build("release", "local", root)
            page = (root / "site/index.html").read_text(encoding="utf-8")
            data_text = (root / "site/assets/home-data.js").read_text(encoding="utf-8")
            self.assertEqual(report["feedTotal"], len(published))
            self.assertEqual(report["feedCount"], min(24, len(published)))
            self.assertGreater(report["feedTotal"], 0)
            for record in excluded:
                self.assertNotIn(record["itemId"], data_text)
            self.assertIn("./drivers/", page)
            self.assertIn('data-tool="case-studies" href="./case-studies/"', page)
            self.assertNotIn("noindex,nofollow", page)
            self.assertNotIn("questionAndWhy", data_text)
            self.assertIn('<link rel="canonical" href="https://psywerx.io/">', page)
            self.assertIn('<meta name="robots" content="index,follow">', page)

    def test_release_renders_only_public_projection_fields_and_dates(self):
        context, root = temporary_source()
        with context:
            builder.build("release", "local", root)
            page = (root / "site/index.html").read_text(encoding="utf-8")
            data_text = (root / "site/assets/home-data.js").read_text(encoding="utf-8")
            data = json.loads(data_text[len("window.PSYWERX_HOME = "):].strip().removesuffix(";"))
            self.assertGreater(len(data["feed"]), 0)
            first = data["feed"][0]
            self.assertEqual(set(first), set(stream.PUBLIC_FIELDS))
            self.assertRegex(first["dateAdded"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertTrue(first["sourcePublishedAt"] is None or re.fullmatch(r"\d{4}-\d{2}-\d{2}", first["sourcePublishedAt"]))
            self.assertIn(first["streamTitle"], page)
            self.assertIn(first["attribution"], page)
            self.assertIn("Published ", page)
            self.assertIn("Added ", page)
            self.assertIn('class="feed-meta"', page)
            for private_field in ("questionAndWhy", "whatTheyDid", "whatTheyFound", "whatItMeans", "sourceVerified", "decisionDate"):
                self.assertNotIn(private_field, page + data_text)

    def test_public_stream_allowlist_matches_builder(self):
        self.assertEqual(
            set(builder.PUBLIC_FEED_FIELDS),
            {"itemId", "streamTitle", "streamSummary", "attribution", "sourceUrl", "categories", "sourcePublishedAt", "dateAdded"},
        )

    def test_preview_excludes_canonical_research_notes(self):
        text = (PREVIEW / "assets/home-data.js").read_text(encoding="utf-8")
        data = json.loads(text[len("window.PSYWERX_HOME = "):].strip().removesuffix(";"))
        for item in data["feed"]:
            self.assertEqual(set(item), set(stream.PUBLIC_FIELDS))
        for private_field in ("questionAndWhy", "whatTheyDid", "whatTheyFound", "whatItMeans", "sourceVerified", "decisionDate"):
            self.assertNotIn(private_field, text)

    def test_verified_integrations_only(self):
        site = dataset()[0]
        self.assertEqual(site["newsletterAction"], "https://assets.mailerlite.com/jsonp/2519483/forms/195936376173102135/subscribe")
        self.assertEqual(site["linkedinUrl"], "https://www.linkedin.com/company/psywerx")

    def test_launch_root_replaces_redirect_and_targets_apex_cname(self):
        page = (REPO / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('http-equiv="refresh"', page)
        self.assertNotIn("window.location.replace", page)
        self.assertEqual((REPO / "CNAME").read_text(encoding="utf-8").strip(), "psywerx.io")

    def test_production_discovery_files(self):
        self.assertEqual((REPO / "robots.txt").read_text(encoding="utf-8"), "User-agent: *\nAllow: /\nSitemap: https://psywerx.io/sitemap.xml\n")
        sitemap = (REPO / "sitemap.xml").read_text(encoding="utf-8")
        for url in ("https://psywerx.io/", "https://psywerx.io/drivers/", "https://psywerx.io/drivers/codebook/", "https://psywerx.io/cognitive-security/", "https://psywerx.io/research/", "https://psywerx.io/case-studies/"):
            self.assertIn(f"<loc>{url}</loc>", sitemap)

    def test_production_social_metadata(self):
        page = (REPO / "index.html").read_text(encoding="utf-8")
        self.assertIn('property="og:title"', page)
        self.assertIn('name="twitter:card" content="summary_large_image"', page)
        self.assertIn('property="og:image" content="https://psywerx.io/assets/brand-banner.webp"', page)


if __name__ == "__main__":
    unittest.main(verbosity=2)

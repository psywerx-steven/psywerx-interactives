"""Integrity and privacy checks for the public Case Study Explorer."""
import hashlib
import json
import re
import unittest
from pathlib import Path
from urllib.parse import urlsplit

SITE = Path(__file__).resolve().parents[1]
DATA = SITE / 'case-studies' / 'data'


class CaseStudyTests(unittest.TestCase):
    def test_public_collection(self):
        catalog = json.loads((DATA / 'index.json').read_bytes())
        self.assertEqual(set(catalog), {'schema', 'edition', 'count', 'parts', 'entries'})
        self.assertEqual(catalog['schema'], 1)
        entries = catalog['entries']
        self.assertEqual(len(entries), catalog['count'])
        self.assertTrue(entries)
        for key in ('id', 'title', 'sequence'):
            self.assertEqual(len({e[key].casefold() for e in entries}), len(entries))
        self.assertEqual({f.name for f in DATA.iterdir()},
                         {'index.json'} | {p['file'] for p in catalog['parts']})
        for e in entries:
            self.assertEqual(set(e), {'id', 'sequence', 'title', 'date', 'setting', 'objectives', 'approach', 'period', 'part'})
            self.assertRegex(e['id'], r'^[a-zA-Z0-9-]+$')
            self.assertRegex(e['sequence'], r'^F?[0-9]+$')
            self.assertTrue(0 <= e['part'] < len(catalog['parts']))
            for key in ('date', 'setting', 'title'):
                self.assertTrue(e[key].strip())
            for key in ('period', 'objectives', 'approach'):
                self.assertIsInstance(e[key], list)
                self.assertTrue(e[key] and all(x.strip() for x in e[key]))
        for number, part in enumerate(catalog['parts']):
            self.assertEqual(set(part), {'file', 'count', 'sha256'})
            self.assertRegex(part['file'], r'^cases-\d+\.json$')
            raw = (DATA / part['file']).read_bytes().replace(b'\r\n', b'\n')
            self.assertEqual(hashlib.sha256(raw).hexdigest(), part['sha256'])
            cases = json.loads(raw)
            self.assertEqual(len(cases), part['count'])
            self.assertEqual(set(cases), {e['id'] for e in entries if e['part'] == number})
            for key, case in cases.items():
                with self.subTest(case=key):
                    self.assertEqual(set(case), {'what', 'how', 'sources'})
                    for section, size in (('what', 2), ('how', 3)):
                        self.assertTrue(case[section])
                        for entry in case[section]:
                            self.assertEqual(len(entry), size)
                            self.assertTrue(all(t.strip() for t in entry[:-1]))
                            self.assertTrue(entry[-1])
                            for ref in entry[-1]:
                                self.assertIn(str(ref), case['sources'])
                    for n, ref in case['sources'].items():
                        self.assertRegex(n, r'^[1-9]\d*$')
                        self.assertEqual(len(ref), 2)
                        self.assertTrue(ref[0].strip())
                        url = urlsplit(ref[1])
                        self.assertEqual(url.scheme, 'https')
                        self.assertTrue(url.hostname and '.' in url.hostname)
                        self.assertIsNone(url.username)
                        self.assertIsNone(url.password)
                        self.assertFalse(url.hostname.endswith(('.local', 'chatgpt.com', 'drive.google.com', 'docs.google.com')))
        for path in DATA.iterdir():
            self.assertIsNone(re.search(r'libfile_|C:\\\\Users\\|/mnt/data/|PSYWERX_V5_|ghp_[A-Za-z0-9]{20,}|github_pat_|(?<![a-zA-Z0-9])sk-[a-zA-Z0-9_-]{20,}', path.read_text('utf-8')), path)

    def test_discovery(self):
        self.assertIn('href="./case-studies/"', (SITE / 'index.html').read_text('utf-8'))
        self.assertIn('https://psywerx.io/case-studies/', (SITE / 'sitemap.xml').read_text('utf-8'))
        for name in ('index.html', 'cases.js', 'cases.css'):
            self.assertTrue((DATA.parent / name).is_file())

    def test_daily_archive(self):
        from datetime import date
        archive = json.loads((DATA.parent / 'archive.json').read_bytes())
        start = date.fromisoformat(archive['start'])
        days = archive['days']
        self.assertGreaterEqual(len(days), 365)
        self.assertEqual(len(days), len({card['id'] for card in days}))
        catalog = json.loads((DATA / 'index.json').read_bytes())
        entries = {e['id']: e for e in catalog['entries']}
        cases = {}
        for part in catalog['parts']:
            cases.update(json.loads((DATA / part['file']).read_bytes()))
        for card in days:
            with self.subTest(id=card['id']):
                record = entries[card['id']]
                expected = {field: record[field] for field in ('id', 'date', 'setting', 'title')}
                expected['lead'] = cases[record['id']]['what'][0][0]
                self.assertEqual(card, expected)
        # Preserve the order of the 2027 editorial calendar.
        for day, key in [(date(2027, 1, 1), 'GkwRed'), (date(2027, 12, 31), 'WSAce')]:
            self.assertEqual(days[(day - start).days % len(days)]['id'], key)

    def test_archive_in_both_homepage_builds(self):
        for root in (SITE, SITE / 'homepage-preview'):
            self.assertIn('id="from-the-archive"', (root / 'index.html').read_text('utf-8'))
            for name in ('home.js', 'home.css'):
                self.assertEqual((root / 'assets' / name).read_text('utf-8'),
                                 (SITE / 'homepage/src/assets' / name).read_text('utf-8'))

    def test_directory_matches_all_published_tags(self):
        directory = json.loads((DATA.parent / 'topics.json').read_bytes())
        entries = json.loads((DATA / 'index.json').read_bytes())['entries']
        self.assertEqual(set(directory), {'setting', 'objectives', 'approach', 'period'})
        for field, topics in directory.items():
            labels = {name for entry in entries
                      for name in ([entry[field]] if field == 'setting' else entry[field])}
            self.assertEqual(set(topics), labels)
            for name, item in topics.items():
                with self.subTest(field=field, name=name):
                    self.assertTrue(item['description'].strip())
                    if field == 'period':
                        self.assertNotIn('icon', item)
                        continue
                    self.assertTrue(item['icon'])
                    for node, attrs in item['icon']:
                        self.assertIn(node, {'path', 'rect', 'circle', 'line'})
                        self.assertTrue(set(attrs) <= {'x', 'y', 'cx', 'cy', 'r', 'rx', 'ry',
                                                       'height', 'width', 'x1', 'x2', 'y1', 'y2', 'd'})

    def test_sharing_assets_and_views(self):
        page = (DATA.parent / 'index.html').read_text('utf-8')
        for tab in ('settings', 'objectives', 'approaches', 'periods', 'catalog'):
            self.assertIn(f'href="?view={tab}"', page)
        self.assertIn('id="case-context"', page)
        self.assertIn('id="card-dialog"', page)
        for platform in ('linkedin', 'x', 'bluesky'):
            self.assertIn(f'data-share="{platform}"', page)
        self.assertTrue((DATA.parent / 'share-card.js').is_file())
        self.assertTrue((DATA.parent / 'lucide-LICENSE.txt').is_file())
        for sheet in 'abc':
            file = DATA.parent / f'illustrations-{sheet}.webp'
            self.assertEqual(file.read_bytes()[8:12], b'WEBP')

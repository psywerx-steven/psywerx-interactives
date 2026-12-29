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

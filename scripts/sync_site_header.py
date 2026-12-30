"""Refresh the static PSYWERX navigation. Rebuild home and Topic Guides afterward."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def sync():
    header = (ROOT / "shared/site-header.html").read_text(encoding="utf-8").strip()
    for path in (
        "drivers/index.html",
        "drivers/codebook/index.html",
        "cognitive-security/index.html",
        "case-studies/index.html",
        "homepage/src/research/research.template.html",
        "research/index.html",
        "homepage/src/homepage.template.html",
    ):
        target = ROOT / path
        before = target.read_text(encoding="utf-8")
        markup = header
        if path.endswith("homepage.template.html"):
            markup = markup.replace('href="https://psywerx.io/"', 'href="{{HOME_URL}}"')
            markup = markup.replace('href="/">Home', 'href="{{HOME_URL}}"{{HOME_CURRENT}}>Home')
        after, count = re.subn(r'<header class="psywerx-global-header">.*?</header>',
                               lambda _: markup, before, count=1, flags=re.S)
        if count != 1:
            raise ValueError(f"Missing global header in {target}")
        if after != before:
            target.write_text(after, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    sync()

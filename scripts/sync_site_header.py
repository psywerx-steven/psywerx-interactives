"""Refresh the static PSYWERX navigation. Rebuild home and Topic Guides afterward."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


sys.path.insert(0, str(ROOT / "homepage/tools"))
from build_homepage import read_json, resource_groups


def render_header():
    content = ROOT / "homepage/content"
    groups = resource_groups(
        read_json(content / "preview-platform.json"),
        read_json(content / "platform.json"),
        menu=True,
    )
    panel = f'''<div class="psywerx-menu-grid">{groups}</div>
          <div class="psywerx-menu-references">
            <a href="/drivers/codebook/">Driver Codebook</a>
            <a href="/cognitive-security/topic/">Topic Guides</a>
            <a href="/#platform">All platform areas <span aria-hidden="true">→</span></a>
          </div>'''
    template = (ROOT / "shared/site-header.template.html").read_text(encoding="utf-8")
    return template.replace("{{EXPLORE}}", panel).strip()


def sync():
    header = render_header()
    (ROOT / "shared/site-header.html").write_text(header + "\n", encoding="utf-8", newline="\n")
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

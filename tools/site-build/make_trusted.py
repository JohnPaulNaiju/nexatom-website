"""Write the two "Trusted by" strips: logo + full name on the home page, logo + short name on
the time tagger pages.

    python3 tools/site-build/make_trusted.py "$PWD/site"
    python3 tools/site-build/apply_chrome.py "$PWD/site"   # refresh the ?v= fingerprints

Edit USERS to add or reorder a user. Each user's logo is assets/images/trusted/logos/<stem>.png:
the official logo in one grey ink (#5b6870) on a transparent background, 160px tall, cropped
to its edges. Each was drawn on white, then every pixel became that grey with alpha
min(1, (1 - luminance - 0.04) * 1.7), so white goes transparent and dark parts solid.
Sources (December 2026):
  rri           www.rri.res.in/sites/default/files/rrilogo2.png
  iisc          www.iisc.ac.in/wp-content/uploads/2019/08/IISc_Logo-1.jpg (2019 brand logo)
  iit-madras    commons.wikimedia.org/wiki/File:IIT_Madras_Logo_(Black_and_White).svg
  igcar         www.igcar.gov.in/images/igcarnew.png
  csir-npl      en.wikipedia.org/wiki/File:Logo_NPL_india.svg
  quanfluence   quanfluence.com/wp-content/uploads/2024/12/favicon-1.png (symbol)
  iit-kharagpur en.wikipedia.org/wiki/File:IIT_Kharagpur_Logo.svg The home page shows logo + full name; the time tagger pages show logo +
short name. Run this again after changing a logo so the width/height attributes are right.
"""
import re
import struct
import sys
from pathlib import Path

# short name, lines of the full name, file stem, full name, (unused) widths
USERS = [
    ('RRI', ['Raman Research', 'Institute'], 'rri', 'Raman Research Institute', 45, 90),
    ('IISc', ['Indian Institute', 'of Science'], 'iisc', 'Indian Institute of Science', 47, 75),
    ('IIT', ['Indian Institute of', 'Technology Madras'], 'iit-madras', 'IIT Madras', 31, 100),
    ('IGCAR', ['Indira Gandhi Centre', 'for Atomic Research'], 'igcar', 'Indira Gandhi Centre for Atomic Research', 84, 107),
    ('CSIR-NPL', ['National Physical', 'Laboratory'], 'csir-npl', 'CSIR National Physical Laboratory', 123, 89),
    ('Quanfluence', [], 'quanfluence', 'Quanfluence', 158, 0),
    ('IIT', ['Indian Institute of', 'Technology Kharagpur'], 'iit-kharagpur', 'IIT Kharagpur', 31, 116),
]

# Short names on the time tagger pages, where they differ from the first column.
SIDE = {'iit-madras': 'IIT Madras', 'iit-kharagpur': 'IIT Kharagpur', 'csir-npl': 'CSIR&#8209;NPL'}  # non-breaking hyphen

LOGO_H = 80   # px, the height every logo file is rendered at


def logo(site, stem):
    """The logo's served path below assets/ and its width at LOGO_H."""
    rel = 'assets/images/trusted/logos/%s.png' % stem
    with open(Path(site) / rel, 'rb') as f:
        w, h = struct.unpack('>II', f.read(24)[16:24])
    return rel, round(w * LOGO_H / h)


def full_name(lines, alt):
    return ' '.join(lines) if lines else alt


def main(site):
    site = Path(site)

    # Home: a horizontal marquee in the hero (two copies of the row for a seamless loop),
    # logo + full name. The time tagger phone strip uses the same row with short names.
    def row(hidden, prefix='', short=False):
        items = ''
        for abbr, lines, stem, alt, _, _ in USERS:
            rel, w = logo(site, stem)
            name = SIDE.get(stem, abbr) if short else full_name(lines, alt)
            items += ('            <li><img src="%s%s" alt="" width="%d" height="%d" loading="lazy" decoding="async">'
                      '<span>%s</span></li>\n' % (prefix, rel, w, LOGO_H, name))
        return '          <ul class="home-trusted-row%s"%s>\n%s          </ul>\n' % (
            ' is-short' if short else '', ' aria-hidden="true"' if hidden else '', items)

    home = site / 'index.html'
    s = home.read_text()
    s, n = re.subn(r'(<div class="home-trusted-track">\n).*?(        </div>\n        </div>\n      </div>\n    </section>)',
                   lambda m: m.group(1) + row(False) + row(True) + m.group(2), s, count=1, flags=re.S)
    assert n == 1, 'home strip not found'
    s = s.replace('        <!-- Placeholder logos: replace the files in assets/images/trusted/ and the alt text with real university and company logos. -->\n', '')
    home.write_text(s)

    # Time taggers: a vertical marquee fixed to the left edge.
    def col(hidden):
        items = ''
        for abbr, lines, stem, alt, _, _ in USERS:
            rel, w = logo(site, stem)
            items += ('          <li title="%s"><img src="%s%s" alt="" width="%d" height="%d" loading="lazy" decoding="async">'
                      '<span class="tt-trusted-abbr">%s</span></li>\n' % (alt, PREFIX, rel, w, LOGO_H, SIDE.get(stem, abbr)))
        return '        <ul class="tt-trusted-list"%s>\n%s        </ul>\n' % (' aria-hidden="true"' if hidden else '', items)

    # Pinned to the left edge of the window on the family page and the three model pages
    # (build_product_pages.py runs this too). It sits at body level, after </main>, so no
    # scrolling container or transform can carry it along.
    tt = site / 'products/time-taggers'
    for page in [tt / 'index.html'] + sorted(tt.glob('*/index.html')):
        global PREFIX
        PREFIX = '../' * (len(page.relative_to(site).parts) - 1)
        aside = ('  <aside class="tt-trusted" aria-label="Trusted by">\n'
                 '    <p class="tt-trusted-label">Trusted by</p>\n'
                 '    <div class="tt-trusted-viewport">\n      <div class="tt-trusted-track">\n'
                 + col(False) + col(True) +
                 '      </div>\n    </div>\n  </aside>\n')
        s = page.read_text()
        s = re.sub(r' *<aside class="tt-trusted".*?</aside>\n', '', s, flags=re.S)
        assert s.count('  </main>\n') == 1, page
        s = s.replace('  </main>\n', '  </main>\n' + aside, 1)

        # Phones and tablets: the home page's horizontal strip at the top of the second
        # section, inside it, so it shares that section's background.
        prefix = '../' * (len(page.relative_to(site).parts) - 1)
        strip = ('      <aside class="tt-trusted-strip" aria-label="Trusted by">\n'
                 '        <div class="tt-wrap home-trusted">\n'
                 '        <p class="home-trusted-label">Trusted by research groups and industry teams</p>\n'
                 '        <div class="home-trusted-viewport">\n        <div class="home-trusted-track">\n'
                 + row(False, prefix, True) + row(True, prefix, True) +
                 '        </div>\n        </div>\n        </div>\n      </aside>\n')
        s = re.sub(r' *<aside class="tt-trusted-strip".*?</aside>\n', '', s, flags=re.S)
        start = s.index('<main')
        end = s.index('    </section>\n', start) + len('    </section>\n')
        second = re.compile(r'\s*<section[^>]*>\n').match(s, end)
        assert second, page
        s = s[:second.end()] + strip + s[second.end():]
        page.write_text(s)
    print('trusted: %d users' % len(USERS))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'site')

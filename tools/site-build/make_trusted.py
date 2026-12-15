"""Write the "Trusted by" name marks and the two strips that show them.

    python3 tools/site-build/make_trusted.py "$PWD/site"
    python3 tools/site-build/apply_chrome.py "$PWD/site"   # refresh the ?v= fingerprints

Edit USERS to add or reorder a user. The SVGs in assets/images/trusted/ are typeset name
marks; to use an official logo instead, replace that user's SVG with the logo file (keep the
name, or change `file` here) and run this again so the width/height attributes are right.
Widths are measured Helvetica widths at the sizes used below.
"""
import re
import sys
from pathlib import Path

# short name, lines of the full name, file stem, alt text, short name width (26px bold),
# widest full-name line (11.5px)
USERS = [
    ('RRI', ['Raman Research', 'Institute'], 'rri', 'Raman Research Institute', 45, 90),
    ('IISc', ['Indian Institute', 'of Science'], 'iisc', 'Indian Institute of Science', 47, 75),
    ('IIT', ['Indian Institute of', 'Technology Madras'], 'iit-madras', 'IIT Madras', 31, 100),
    ('IGCAR', ['Indira Gandhi Centre', 'for Atomic Research'], 'igcar', 'Indira Gandhi Centre for Atomic Research', 84, 107),
    ('CSIR-NPL', ['National Physical', 'Laboratory'], 'csir-npl', 'CSIR National Physical Laboratory', 123, 89),
    ('Quanfluence', [], 'quanfluence', 'Quanfluence', 158, 0),
    ('IIT', ['Indian Institute of', 'Technology Kharagpur'], 'iit-kharagpur', 'IIT Kharagpur', 31, 116),
]

# Names in the narrow time tagger strip that replace short name + full name.
SIDE = {'iit-madras': 'IIT Madras', 'iit-kharagpur': 'IIT Kharagpur', 'csir-npl': 'CSIR&#8209;NPL'}  # non-breaking hyphen

INK = '#1c2a31'
FONT = 'Helvetica, Arial, sans-serif'
H = 48


def svg(abbr, lines, alt, aw, nw):
    if not lines:
        w = aw + 2
        body = '<text x="0" y="33" font-family="%s" font-size="26" font-weight="700" letter-spacing="-0.3" fill="%s">%s</text>' % (FONT, INK, abbr)
    else:
        x = aw + 13
        w = x + 12 + nw + 2
        body = ('<text x="0" y="33" font-family="%s" font-size="26" font-weight="700" letter-spacing="-0.3" fill="%s">%s</text>'
                '<rect x="%d" y="11" width="1.2" height="27" fill="%s" opacity="0.35"/>' % (FONT, INK, abbr, x, INK))
        for i, line in enumerate(lines):
            body += '<text x="%d" y="%d" font-family="%s" font-size="11.5" fill="%s" opacity="0.78">%s</text>' % (
                x + 12, 22 + i * 14, FONT, INK, line)
    return w, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d"><title>%s</title>%s</svg>\n' % (
        w, H, w, H, alt, body)


def main(site):
    site = Path(site)
    out = site / 'assets/images/trusted'
    out.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for abbr, lines, stem, alt, aw, nw in USERS:
        w, text = svg(abbr, lines, alt, aw, nw)
        (out / (stem + '.svg')).write_text(text)
        sizes[stem] = w

    # Home: a horizontal marquee in the hero (two copies of the row for a seamless loop).
    def row(hidden):
        items = ''.join(
            '            <li><img src="assets/images/trusted/%s.svg" alt="%s" width="%d" height="%d" loading="lazy" decoding="async"></li>\n'
            % (stem, '' if hidden else alt, sizes[stem], H) for _, _, stem, alt, _, _ in USERS)
        return '          <ul class="home-trusted-row"%s>\n%s          </ul>\n' % (' aria-hidden="true"' if hidden else '', items)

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
            name = '' if not lines or stem in SIDE and stem != 'csir-npl' else '<span class="tt-trusted-name">%s</span>' % ' '.join(lines)
            items += '          <li><span class="tt-trusted-abbr">%s</span>%s</li>\n' % (SIDE.get(stem, abbr), name)
        return '        <ul class="tt-trusted-list"%s>\n%s        </ul>\n' % (' aria-hidden="true"' if hidden else '', items)

    aside = ('  <aside class="tt-trusted" aria-label="Trusted by">\n'
             '    <p class="tt-trusted-label">Trusted by</p>\n'
             '    <div class="tt-trusted-viewport">\n      <div class="tt-trusted-track">\n'
             + col(False) + col(True) +
             '      </div>\n    </div>\n  </aside>\n')
    # Inside the first screen of the family page (its sticky story stage) and of the three
    # model pages (their hero), so it stays with that screen and scrolls away with it.
    tt = site / 'products/time-taggers'
    for page in [tt / 'index.html'] + sorted(tt.glob('*/index.html')):
        s = page.read_text()
        s = re.sub(r' *<aside class="tt-trusted".*?</aside>\n', '', s, flags=re.S)
        for anchor, pad in (('      <div class="tt-story-sticky">\n', '        '), ('    <section class="tt-hero">\n', '      ')):
            if anchor in s:
                s = s.replace(anchor, anchor + ''.join(pad[:-2] + l + '\n' if l else '\n' for l in aside.rstrip('\n').split('\n')), 1)
                break
        else:
            raise SystemExit('no hero found in %s' % page)
        page.write_text(s)
    print('trusted: %d users' % len(USERS))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'site')

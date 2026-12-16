"""Write the shared header and footer into every page of the site.

Usage: python3 apply_chrome.py <abs path to site/>
Idempotent: replaces the existing <header class="site-header"> and <footer class="site-footer"> blocks,
keeps the page's current nav item, adds site.js and the js class hook, and fingerprints local
CSS/JS links (?v=<hash>). Run it after changing any stylesheet or script.
"""
import hashlib
import re
import sys
from pathlib import Path

NAV = [('Home', ''), ('Products', 'products/'), ('Downloads', 'downloads/'),
       ('Achievements', 'achievements/'), ('Press', 'press/'), ('Team', 'team/'), ('Contact', 'contact/')]


CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'


def products_menu(P):
    """The Products dropdown: categories on the left, each with a flyout of its products."""
    def prod(href, img, name, spec):
        return ('                    <a class="nav-prod" href="{P}{href}"><img src="{P}assets/images/nav/{img}" alt="" width="320" height="240" loading="lazy" decoding="async">'
                '<span><b>{name}</b><small>{spec}</small></span></a>').format(P=P, href=href, img=img, name=name, spec=spec)
    return '''          <div class="nav-menu" id="nav-products">
            <p class="nav-menu-kicker">Products</p>
            <ul class="nav-cats">
              <li class="nav-cat is-on">
                <a class="nav-cat-link" href="{P}products/time-taggers/"><span class="nav-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3l2-6 3 12 2-8 2 4h6"/></svg></span><span class="nav-cat-text"><b>Time taggers</b><small>Picosecond event timing, 8 to 32 inputs</small></span>{chev}</a>
                <div class="nav-pane">
                  <p class="nav-pane-title">Universal time taggers</p>
                  <div class="nav-prods">
{p1}
{p2}
{p3}
                  </div>
                  <a class="nav-pane-all" href="{P}products/time-taggers/">Compare the family {chev}</a>
                </div>
              </li>
              <li class="nav-cat">
                <a class="nav-cat-link" href="{P}products/laser-systems/"><span class="nav-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h10v6H3zM13 12h8M18 9.5l3 2.5-3 2.5"/></svg></span><span class="nav-cat-text"><b>Tunable laser systems</b><small>CW lasers and laser control</small></span>{chev}</a>
                <div class="nav-pane">
                  <p class="nav-pane-title">Tunable laser systems</p>
                  <a class="nav-feature" href="{P}products/laser-systems/"><img src="{P}assets/images/nav/laser.jpg" alt="" width="420" height="315" loading="lazy" decoding="async"><span><b>Precision laser systems</b><small>Continuously tunable CW lasers and control interfaces for quantum optics and spectroscopy.</small></span></a>
                  <a class="nav-pane-all" href="{P}products/laser-systems/">View laser systems {chev}</a>
                </div>
              </li>
              <li class="nav-cat">
                <a class="nav-cat-link" href="{P}contact/"><span class="nav-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a4 4 0 0 1 8 0a4 4 0 0 0 8 0M4 6v12M20 6v12"/></svg></span><span class="nav-cat-text"><b>Balanced homodyne detector</b><small>BHD &middot; coming soon</small></span>{chev}</a>
                <div class="nav-pane">
                  <p class="nav-pane-title">Balanced homodyne detector</p>
                  <div class="nav-soon"><span class="nav-badge">Coming soon</span><p>A balanced homodyne detector (BHD) is on the way. Tell us about your measurement and we will keep you posted.</p><a class="nav-pane-all" href="{P}contact/">Talk to us {chev}</a></div>
                </div>
              </li>
            </ul>
          </div>'''.format(P=P, chev=CHEVRON,
                       p1=prod('products/time-taggers/utt810/', 'utt810.jpg', 'UTT810', '8 inputs'),
                       p2=prod('products/time-taggers/utt-16in-8out/', 'utt160810.jpg', 'UTT160810', '16 inputs, 8 outputs'),
                       p3=prod('products/time-taggers/utt32/', 'utt3210.jpg', 'UTT3210', '32 inputs'))


def header(P, current):
    links = []
    for label, href in NAV:
        h = (P + href) or './'
        cls = 'nav-link nav-cta' if label == 'Contact' else 'nav-link'
        cur = ' aria-current="page"' if label == current else ''
        link = '<a class="%s" href="%s"%s>%s</a>' % (cls, h, cur, label)
        if label == 'Products':
            links.append('        <div class="nav-item has-menu">\n          %s\n'
                         '          <button class="nav-sub" type="button" aria-expanded="false" aria-controls="nav-products"><span class="sr-only">Show products</span>'
                         '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>\n%s\n        </div>' % (link, products_menu(P)))
        else:
            links.append('        ' + link)
    home = P or './'
    return '''  <header class="site-header">
    <div class="site-header-inner">
      <a class="brand" href="%s" aria-label="Nexatom Research &amp; Instruments home"><img class="brand-logo" src="%sassets/images/nexatom-lockup.png" alt="Nexatom Research &amp; Instruments" width="451" height="158"></a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav"><span class="sr-only">Menu</span><i></i><i></i></button>
      <nav class="site-nav" id="site-nav" aria-label="Primary navigation">
%s
      </nav>
    </div>
  </header>''' % (home, P, '\n'.join(links))


def footer(P):
    home = P or './'
    return '''  <footer class="site-footer">
    <div class="site-footer-inner">
      <div class="footer-brand">
        <a class="footer-logo" href="{home}" aria-label="Nexatom Research &amp; Instruments home"><img src="{P}assets/images/nexatom-lockup.png" alt="" width="451" height="158" loading="lazy" decoding="async"></a>
        <p>Indigenous precision laser systems, universal time taggers and scientific instruments. Let's build together.</p>
        <span class="footer-contact"><a href="mailto:subodh@nexatom.in">subodh@nexatom.in</a><a href="tel:+918884998660">+91 8884998660</a></span>
      </div>
      <nav class="footer-links" aria-label="Footer navigation">
        <div class="footer-col">
          <p class="footer-title">Products</p>
          <a href="{P}products/time-taggers/">Time Taggers</a>
          <a href="{P}products/time-taggers/utt810/">UTT810 &middot; 8 channel</a>
          <a href="{P}products/time-taggers/utt-16in-8out/">UTT160810 &middot; 16 channel</a>
          <a href="{P}products/time-taggers/utt32/">UTT3210 &middot; 32 channel</a>
          <a href="{P}products/laser-systems/">Laser Systems</a>
        </div>
        <div class="footer-col">
          <p class="footer-title">Software</p>
          <a href="{P}downloads/">Downloads</a>
          <a href="{P}downloads/utt810/">UTT810 software</a>
          <a href="{P}downloads/utt810/sdk-preview/">SDK preview</a>
        </div>
        <div class="footer-col">
          <p class="footer-title">Company</p>
          <a href="{P}achievements/">Achievements</a>
          <a href="{P}press/">Press</a>
          <a href="{P}team/">Team</a>
          <a href="{P}contact/">Contact</a>
        </div>
      </nav>
    </div>
    <div class="site-footer-base">
      <span>&copy; <span data-year>2026</span> Nexatom Research &amp; Instruments Pvt. Ltd.</span>
      <span class="footer-mii"><img src="{P}assets/images/make-in-india.png" alt="Make in India" width="289" height="132" loading="lazy" decoding="async"></span>
    </div>
    <div class="footer-wordmark" aria-hidden="true">
      <svg viewBox="-12 0 1241 222" focusable="false">
        <defs><linearGradient id="footer-wordmark-ink" x1="0" y1="10" x2="0" y2="212" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0.12"/><stop offset="1" stop-color="#fff" stop-opacity="0.02"/></linearGradient></defs>
        <g fill="url(#footer-wordmark-ink)" font-size="200" font-weight="700" text-anchor="middle">
          <text x="71.5" y="210">N</text><text x="230.5" y="210">E</text><text x="386.5" y="210">X</text>
          <text x="775" y="210">T</text><text x="940" y="210">O</text><text x="1131" y="210">M</text>
        </g>
        <path d="M500 214L585 43L670 214" fill="none" stroke="url(#footer-wordmark-ink)" stroke-width="30" stroke-miterlimit="8"/>
      </svg>
    </div>
  </footer>'''.format(P=P, home=home)


ASSET_REF = re.compile(r'((?:href|src)="[^"]*?assets/((?:css|js)/[^"?#]+\.(?:css|js)))(?:\?v=[0-9a-f]+)?"')


def fingerprint(text, site):
    """Add ?v=<content hash> to local CSS and JS links, so browsers fetch a file again
    whenever it changes instead of pairing a new page with an old cached stylesheet.
    tt-3d.js is skipped: the 3D scripts import it by plain path, and a versioned preload
    link would load it twice."""
    def sub(m):
        rel = m.group(2)
        f = site / 'assets' / rel
        if rel.startswith('js/vendor/') or rel == 'js/tt-3d.js' or not f.exists():
            return m.group(1) + '"'
        return '%s?v=%s"' % (m.group(1), hashlib.md5(f.read_bytes()).hexdigest()[:10])
    return ASSET_REF.sub(sub, text)


def main(site):
    site = Path(site)
    for page in sorted(site.rglob('*.html')):
        rel = page.relative_to(site)
        P = '../' * (len(rel.parts) - 1)
        if rel.as_posix() == '404.html':
            # GitHub Pages serves the 404 page at any path, so it links absolutely.
            P = 'https://www.nexatom.in/'
        text = page.read_text(encoding='utf-8')
        m = re.search(r'  <header class="site-header">.*?</header>', text, re.S)
        cur = re.search(r'aria-current="page">([A-Za-z]+)</a>', m.group(0))
        text = text[:m.start()] + header(P, cur.group(1) if cur else None) + text[m.end():]
        m = re.search(r'  <footer class="site-footer">.*?</footer>', text, re.S)
        text = text[:m.start()] + footer(P) + text[m.end():]
        # Exactly one site.js, right after the footer (any old copy, fingerprinted or not, goes).
        tag = '<script src="%sassets/js/site.js"></script>' % P
        text = re.sub(r'  <script src="[^"]*assets/js/site\.js(?:\?v=[0-9a-f]+)?"></script>\n', '', text)
        text = text.replace('</footer>\n', '</footer>\n  ' + tag + '\n', 1)
        hook = "<script>document.documentElement.classList.add('js')</script>"
        if hook not in text:
            text = re.sub(r'(<meta name="viewport"[^>]*>)', r'\1\n  ' + hook, text, count=1)
        text = fingerprint(text, site)
        page.write_text(text, encoding='utf-8')
        print('chrome', rel)


if __name__ == '__main__':
    main(sys.argv[1])

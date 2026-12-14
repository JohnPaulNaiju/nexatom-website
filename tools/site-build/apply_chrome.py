"""Write the shared header and footer into every page of the site.

Usage: python3 apply_chrome.py <abs path to site/>
Idempotent: replaces the existing <header class="site-header"> and <footer class="site-footer"> blocks,
keeps the page's current nav item, adds site.js and the js class hook.
"""
import re
import sys
from pathlib import Path

NAV = [('Home', ''), ('Products', 'products/'), ('Downloads', 'downloads/'),
       ('Achievements', 'achievements/'), ('Press', 'press/'), ('Team', 'team/'), ('Contact', 'contact/')]


def header(P, current):
    links = []
    for label, href in NAV:
        h = (P + href) or './'
        attrs = ' class="nav-cta"' if label == 'Contact' else ''
        cur = ' aria-current="page"' if label == current else ''
        links.append('        <a%s href="%s"%s>%s</a>' % (attrs, h, cur, label))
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
      <span class="footer-tag">Precision light &middot; Timing &middot; Measurement</span>
    </div>
  </footer>'''.format(P=P, home=home)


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
        tag = '<script src="%sassets/js/site.js"></script>' % P
        text = re.sub(r'  <script src="[^"]*assets/js/site\.js"></script>\n', '', text)
        if tag not in text:
            text = text.replace('</footer>\n', '</footer>\n  ' + tag + '\n', 1)
        hook = "<script>document.documentElement.classList.add('js')</script>"
        if hook not in text:
            text = re.sub(r'(<meta name="viewport"[^>]*>)', r'\1\n  ' + hook, text, count=1)
        page.write_text(text, encoding='utf-8')
        print('chrome', rel)


if __name__ == '__main__':
    main(sys.argv[1])

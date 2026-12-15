#!/usr/bin/env python3
"""Generate the three time tagger product pages from shared sections of the family page."""
import os
import re
import sys
from pathlib import Path

SITE = Path(sys.argv[1])
FAMILY = (SITE / 'products/time-taggers/index.html').read_text()
P = '../../../'


def family_section(sec_id):
    m = re.search(r'    <section class="[^"]*" id="%s">.*?\n    </section>\n' % sec_id, FAMILY, re.S)
    if not m:
        raise SystemExit('missing section ' + sec_id)
    return m.group(0).replace('../../', P)


HEADER = '''  <header class="site-header">
    <a class="brand" href="../../../" aria-label="Nexatom Research &amp; Instruments home"><img class="brand-logo" src="../../../assets/images/nexatom-lockup.png" alt="Nexatom Research &amp; Instruments"></a>
    <nav class="site-nav" aria-label="Primary navigation">
      <a href="../../../">Home</a>
      <a href="../../../products/" aria-current="page">Products</a>
      <a href="../../../downloads/">Downloads</a>
      <a href="../../../achievements/">Achievements</a>
      <a href="../../../press/">Press</a>
      <a href="../../../team/">Team</a>
      <a href="../../../contact/">Contact</a>
    </nav>
  </header>
'''

FOOTER = '''  <footer class="site-footer">
    <div class="site-footer-inner">
      <div>
        <span>Nexatom Research &amp; Instruments Pvt. Ltd.</span>
        <span class="footer-contact"><a href="mailto:subodh@nexatom.in">subodh@nexatom.in</a> | +91 8884998660</span>
      </div>
      <nav class="footer-links" aria-label="Footer navigation">
        <a href="../../../products/">Products</a>
        <a href="../../../products/time-taggers/">Time Taggers</a>
        <a href="../../../products/laser-systems/">Laser Systems</a>
        <a href="../../../downloads/">Downloads</a>
        <a href="../../../contact/">Contact</a>
      </nav>
    </div>
  </footer>
  <script src="../../../assets/js/tt-page.js"></script>
  <script src="../../../assets/js/tt-charts.js"></script>
  <script src="../../../assets/js/image-lightbox.js"></script>
  <script type="module" src="../../../assets/js/tt-viewer.js"></script>
  <script src="../../../assets/js/tt-agent.js"></script>
  <script type="module" src="../../../assets/js/tt-setup.js"></script>
'''


def ports(rows, misc):
    out = ['          <div class="tt-panel-diagram tt-beam" role="img" aria-label="%s">' % misc['label']]
    for label, items, kind in rows:
        cells = ''.join(
            '<span class="tt-port%s">%s</span>' % (' ' + kind if kind else '', n) if n else '<span class="tt-port is-empty"></span>'
            for n in items)
        out.append('            <div class="tt-port-row"><b>%s</b>%s</div>' % (label, cells))
    out.append('            <div class="tt-port-misc">%s</div>' % ''.join(
        '<span class="%s">%s</span>' % (c, t) if c else '<span>%s</span>' % t for t, c in misc['items']))
    out.append('          </div>')
    return '\n'.join(out)


def spec_rows(rows):
    return '\n'.join('              <tr><th scope="row">%s</th><td>%s</td></tr>' % r for r in rows)


def spec_tables(rows):
    half = (len(rows) + 1) // 2
    out = []
    for part in (rows[:half], rows[half:]):
        out.append('''          <div class="tt-table-wrap tt-reveal">
            <table class="spec-table">
              <tbody>
%s
              </tbody>
            </table>
          </div>''' % '\n'.join('  ' + r for r in spec_rows(part).split('\n')))
    return '\n'.join(out)


ACCURACY = ('          ' + '''<figure class="tt-plotwin tt-reveal">
          <div class="tt-plotwin-bar"><span class="tt-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="tt-plotwin-app">UTT810 &middot; two-channel timing</span><em>Measured data</em></div>
          <div class="tt-plotwin-title">Coincidence timing histogram</div>
          <div class="tt-plotwin-plot"><canvas data-chart="accuracy" role="img" aria-label="Coincidence timing histogram from a two-channel UTT810 measurement: a Gaussian peak near 1388 picoseconds, 49 picoseconds FWHM, with a fit and a zoomed view of the peak"></canvas></div>
          <figcaption class="tt-plotwin-foot"><span class="tt-live-dot" aria-hidden="true"></span>49 ps FWHM, Gaussian fit<span><a href="@P@assets/images/time-taggers/tt-accuracy-histogram.jpg">Original plot</a></span></figcaption>
        </figure>''').replace('@P@', '../../../')


def figure(src, alt, caption, cls='tt-photo'):
    return ('          <figure class="%s tt-reveal">\n'
            '            <img src="%sassets/images/time-taggers/%s" alt="%s" loading="lazy" decoding="async" data-expand-image>\n'
            '            <figcaption>%s</figcaption>\n'
            '          </figure>') % (cls, P, src, alt, caption)


TIMING = [
    ('Timing', '1 ps time bin width, &lt;10 ps timing jitter, 4 ns dead time'),
    ('Sampling rate', '125 MSPS'),
    ('Inputs', '0 to 5 V input range, 0 to 2.5 V threshold in 1 mV steps, 1 mV to 100 mV hysteresis, 50 ohms impedance, 1 ps to 4 ns physical delay'),
    ('Processing', 'Time histogram, coincidence histogram, and correlation measurement with Real-time FPGA processing'),
    ('Correlation', 'Real-time linear and multi-tau auto/cross correlation modes with minimum 8 ns bin width'),
    ('Interface', 'USB 3 data transfer &gt;300 MB/s'),
]

MODELS = {
    'utt810': {
        'model': 'utt810', 'name': 'UTT810', 'channels': 8,
        'title': 'UTT810 8-Channel Universal Time Tagger',
        'description': 'Nexatom UTT810 8-channel universal time tagger with 1 ps time bin width, under 10 ps timing jitter, 4 ns dead time, USB 3, a native GUI, Nexatom MCP and C, C++, Python and MATLAB APIs.',
        'h1': 'Nexatom UTT810 Universal Time Tagger',
        'lead': 'An 8-channel FPGA-based universal time tagger with 1 ps time bin width, &lt;10 ps timing jitter, 4 ns dead time, and GUI/API support for recording absolute time tags.',
        'badges': ['8 SMA inputs', '4 GPIO', '10 MHz external sync', 'Windows installer'],
        'actions': [('downloads/utt810/', 'Download Software', ''), ('downloads/utt810/sdk-preview/', 'SDK Preview', ' secondary'), ('products/time-taggers/', 'All time taggers', ' secondary')],
        'fallback_alt': 'Nexatom UTT810 time tagger, top panel with eight SMA inputs and four GPIO connectors',
        'ports_text': ('Eight inputs and four GPIO on one panel',
                       '<p>The UTT810 top panel carries eight SMA inputs along two edges and four GPIO connectors. Each input has its own threshold, edge, delay and hysteresis.</p>'
                       '<p>Connect an external 10 MHz TTL clock signal to GPIO pin 2 to lock the time tagger to the rest of your lab. The GUI detects a valid clock when Use External Sync is enabled.</p>'),
        'ports': ports([('IN', [1, 2, 3, 4, 5, 6, 7, 8], ''), ('GPIO', [1, 2, 3, 4, None, None, None, None], 'is-gpio')],
                       {'label': 'UTT810 connector layout: eight inputs and four GPIO', 'items': [('USB 3', 'usb'), ('10 MHz sync on GPIO 2', ''), ('Power', 'usb')]}),
        'specs': [('Model', 'Nexatom UTT810 Universal Time Tagger'), ('Channels', '8 input channels, 4 GPIO')] + TIMING + [
            ('Software', 'GUI and API with absolute time-tag saving; Nexatom MCP; C, C++, Python and MATLAB'),
            ('Synchronization', 'External 10 MHz TTL clock signal on GPIO pin 2. The GUI detects a valid clock when Use External Sync is enabled.'),
        ],
        'coinc': 'Multi-fold coincidence histograms up to 8 channels.',
        'multi': 'Eight input channels support multi-channel event timing and analysis.',
        'gallery_head': ('In the lab', 'Hardware and software views', 'UTT810 combines enclosed timing hardware, GUI/API software, and a packaged instrument workflow for laboratory use.'),
        'gallery': [
            ('utt810-box.png', 'Nexatom UTT810 enclosed 8-channel hardware', 'Enclosed 8-channel time tagger hardware with front-panel connectors.'),
            ('utt810-product.jpg', 'Nexatom UTT 810 time tagger hardware, packaging, and software screens', 'UTT810 hardware, packaging and software.'),
            ('utt810-packaging-detail.jpg', 'Nexatom UTT810 packaging and product identity detail', 'Standard UTT810 packaging and product presentation.'),
            ('utt810-software-detail.jpg', 'Nexatom UTT810 software screens showing histogram, coincidence, and correlation views', 'Measurement views for histogram, coincidence, and correlation workflows.'),
        ],
        'performance': True,
        'cta': ('Get started with UTT810', 'Install the Windows software, then future updates are available inside the app.',
                [('downloads/utt810/', 'Download Windows software', ''), ('downloads/utt810/sdk-preview/', 'SDK Preview', ' secondary'), ('contact/', 'Contact Nexatom', ' secondary')]),
    },
    'utt-16in-8out': {
        'model': 'utt160810', 'name': 'UTT160810', 'channels': 16,
        'title': 'UTT160810 16-Input, 8-Output Universal Time Tagger',
        'description': 'Nexatom UTT160810 universal time tagger with 16 inputs, 8 pulse outputs, an external clock input, under 10 ps timing jitter and 1 ps time bin width.',
        'h1': 'Nexatom UTT160810 Universal Time Tagger',
        'lead': 'A 16-input, 8-output universal time tagger for multi-channel timing workflows that need 16 input channels and 8 output channels, with the same picosecond timing core as UTT810.',
        'badges': ['16 SMA inputs', '8 pulse outputs', 'Ext. CLK input', 'Fast TIHI'],
        'actions': [('contact/', 'Discuss UTT160810', ''), ('downloads/utt810/sdk-preview/', 'SDK Preview', ' secondary'), ('products/time-taggers/', 'All time taggers', ' secondary')],
        'fallback_alt': 'Nexatom UTT160810 time tagger, top panel with sixteen inputs, eight outputs and an external clock input',
        'ports_text': ('Sixteen inputs, eight outputs',
                       '<p>The UTT160810 top panel carries a row of eight pulse outputs above two rows of eight SMA inputs, plus a dedicated Ext. CLK input and GPIO.</p>'
                       '<p>The pulse outputs (DTC) and Fast TIHI are supported in the SDK preview, so the same instrument can time incoming events and drive timed pulses back into the experiment.</p>'),
        'ports': ports([('OUT', [1, 2, 3, 4, 5, 6, 7, 8], 'is-out'), ('IN', [1, 2, 3, 4, 5, 6, 7, 8], ''), ('IN', [9, 10, 11, 12, 13, 14, 15, 16], '')],
                       {'label': 'UTT160810 connector layout: eight outputs and sixteen inputs', 'items': [('Ext. CLK', ''), ('GPIO', ''), ('USB 3', 'usb')]}),
        'specs': [('Model', 'Nexatom UTT160810 Universal Time Tagger'), ('Variant', '16 input / 8 output time tagger'), ('Channels', '16 input channels, 8 pulse outputs (DTC), GPIO')] + TIMING + [
            ('Software', 'Native GUI, Nexatom MCP, C, C++, Python and MATLAB APIs; Fast TIHI and pulse outputs in the SDK preview'),
            ('Synchronization', 'Dedicated Ext. CLK input for an external 10 MHz reference'),
            ('Use case', 'Custom board for 16-input, 8-output timing systems'),
            ('Integration', 'Contact Nexatom for software and system integration details.'),
        ],
        'coinc': 'Multi-fold coincidence histograms across the 16 inputs.',
        'multi': 'Sixteen inputs and eight outputs for timing systems that measure and drive events.',
        'gallery_head': ('Hardware overview', 'Board inside the enclosure', 'The UTT160810 is built on a custom Nexatom time-tagging board for multi-channel input and synchronized output systems, with top-side signal-conditioning electronics and a connector-side RF interface.'),
        'gallery': [
            ('utt160810-enclosure.jpg', 'Nexatom UTT160810 enclosure with eight SMA outputs, sixteen SMA inputs, external clock and GPIO', 'UTT160810 enclosure: 8 outputs, 16 inputs.'),
            ('tt-16-8-top.jpg', 'Top view of Nexatom 16 input 8 output time tagger PCB', 'Top-side view with Nexatom PCB silkscreen.'),
            ('tt-16-8-bottom.jpg', 'Bottom view of Nexatom 16 input 8 output time tagger PCB connectors', 'Connector-side view of the custom board.'),
            ('family-desk.jpg', 'Nexatom UTT160810, UTT3210 and UTT810 time taggers on a desk in front of their packaging', 'The UTT family with its packaging.'),
        ],
        'performance': False,
        'cta': ('Plan a UTT160810 system', 'Discuss channel mapping, outputs, synchronisation and integration with the Nexatom team.',
                [('contact/', 'Discuss your experiment', ''), ('downloads/utt810/sdk-preview/', 'SDK Preview', ' secondary'), ('products/time-taggers/', 'Compare models', ' secondary')]),
    },
    'utt32': {
        'model': 'utt3210', 'name': 'UTT3210', 'channels': 32,
        'title': 'UTT3210 32-Channel Universal Time Tagger',
        'description': 'Nexatom UTT3210 32-channel universal time tagger with under 10 ps timing jitter, 1 ps time bin width, an external clock input and the same software as UTT810.',
        'h1': 'Nexatom UTT3210 Universal Time Tagger',
        'lead': 'A 32-channel universal time tagger for high-channel-count event timing, with the same &lt;10 ps timing jitter, 1 ps time bins and software as UTT810.',
        'badges': ['32 SMA inputs', 'Ext. CLK input', 'GPIO', 'Same software as UTT810'],
        'actions': [('contact/', 'Discuss UTT3210', ''), ('downloads/utt810/sdk-preview/', 'SDK Preview', ' secondary'), ('products/time-taggers/', 'All time taggers', ' secondary')],
        'fallback_alt': 'Nexatom UTT3210 time tagger, top panel with thirty-two SMA inputs and an external clock input',
        'ports_text': ('Thirty-two inputs on one panel',
                       '<p>The UTT3210 top panel carries four rows of eight SMA inputs, with inputs 1 to 16 along one edge and 17 to 32 along the other, plus a dedicated Ext. CLK input and GPIO.</p>'
                       '<p>Use it for detector arrays, multi-party quantum networks and any experiment where eight or sixteen inputs are not enough.</p>'),
        'ports': ports([('IN', list(range(1, 9)), ''), ('IN', list(range(9, 17)), ''), ('IN', list(range(17, 25)), ''), ('IN', list(range(25, 33)), '')],
                       {'label': 'UTT3210 connector layout: thirty-two inputs', 'items': [('Ext. CLK', ''), ('GPIO', ''), ('USB 3', 'usb')]}),
        'specs': [('Model', 'Nexatom UTT3210 Universal Time Tagger'), ('Variant', '32-channel, 10 ps class time tagger'), ('Channels', '32 input channels, GPIO')] + TIMING + [
            ('Software', 'Native GUI, Nexatom MCP, C, C++, Python and MATLAB APIs'),
            ('Synchronization', 'Dedicated Ext. CLK input for an external 10 MHz reference'),
            ('Use case', 'Custom board for high-channel-count timing systems'),
            ('Integration', 'Contact Nexatom for software and system integration details.'),
        ],
        'coinc': 'Multi-fold coincidence histograms across the 32 inputs.',
        'multi': 'Thirty-two input channels for detector arrays and high-channel-count event timing.',
        'gallery_head': ('Hardware overview', 'Board inside the enclosure', 'The UTT3210 is built on a high-channel-count Nexatom time-tagging board that combines repeated channel electronics with a dense SMA connector interface.'),
        'gallery': [
            ('utt3210-enclosure.jpg', 'Nexatom UTT3210 enclosure with thirty-two SMA inputs, external clock and GPIO', 'UTT3210 enclosure with 32 SMA inputs.'),
            ('tt-32-top.jpg', 'Top view of Nexatom 32-channel time tagger PCB', 'Top-side view with Nexatom PCB silkscreen.'),
            ('tt-32-bottom.jpg', 'Bottom view of Nexatom 32-channel time tagger PCB connectors', 'Connector-side view of the 32-channel board.'),
            ('family-lineup.jpg', 'Nexatom UTT3210 and UTT1610 boxes either side of the UTT810 and both multi-channel time taggers', 'The UTT family with its packaging.'),
        ],
        'performance': False,
        'cta': ('Plan a UTT3210 system', 'Discuss channel count, synchronisation and integration with the Nexatom team.',
                [('contact/', 'Discuss your experiment', ''), ('downloads/utt810/sdk-preview/', 'SDK Preview', ' secondary'), ('products/time-taggers/', 'Compare models', ' secondary')]),
    },
}


def actions(items, indent):
    return '\n'.join('%s<a class="button%s" href="%s%s">%s</a>' % (indent, cls, P, href, text) for href, text, cls in items)


def build(slug, m):
    s = []
    s.append('''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="%s">
  <title>%s | Nexatom Research &amp; Instruments</title>
  <link rel="stylesheet" href="../../../assets/css/styles.css">
  <link rel="stylesheet" href="../../../assets/css/time-taggers.css">
  <link rel="icon" type="image/png" href="../../../assets/images/nexatom-favicon-filled.png">
</head>
<body>
''' % (m['description'], m['title']))
    s.append(HEADER)
    s.append('  <main class="page tt-main">\n')
    # Hero
    s.append('''    <section class="tt-hero">
      <div class="tt-wrap tt-hero-grid">
        <div>
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="../../../">Home</a><span>/</span><a href="../../../products/">Products</a><span>/</span><a href="../../../products/time-taggers/">Time Taggers</a><span>/</span><span>%(name)s</span>
          </nav>
          <div class="tt-kicker">Universal Time Tagger &middot; %(channels)d channels</div>
          <h1>%(h1)s</h1>
          <p class="tt-lead">%(lead)s</p>
          <div class="tt-badges">%(badges)s</div>
          <div class="actions">
%(actions)s
          </div>
        </div>
        <div class="tt-viewer" data-model="../../../assets/models/%(model)s.glb" data-logo='{"logoFlip":true}'>
          <img class="tt-viewer-fallback" src="../../../assets/images/time-taggers/lineup-%(model)s.jpg" alt="%(fallback_alt)s">
          <span class="tt-viewer-hint" aria-hidden="true">Drag to rotate</span>
        </div>
      </div>
      <div class="tt-wrap">
        <div class="tt-metrics tt-reveal">
          <div class="tt-metric"><strong>%(channels)d</strong><span>input channels</span></div>
          <div class="tt-metric"><strong>&lt;10 ps</strong><span>timing jitter</span></div>
          <div class="tt-metric"><strong>1 ps</strong><span>time bin width</span></div>
          <div class="tt-metric"><strong>4 ns</strong><span>dead time</span></div>
          <div class="tt-metric"><strong>125 MSPS</strong><span>sampling rate</span></div>
          <div class="tt-metric"><strong>USB 3</strong><span>&gt;300 MB/s</span></div>
        </div>
      </div>
    </section>
''' % dict(m, badges=''.join('<span class="tt-badge">%s</span>' % b for b in m['badges']),
           actions=actions(m['actions'], '            ')))
    # Ports
    head, body = m['ports_text']
    s.append('''    <section class="tt-section" id="connectors">
      <div class="tt-wrap tt-ports">
        <div class="tt-reveal">
          <div class="tt-kicker">Connectors</div>
          <h2>%s</h2>
          %s
        </div>
        <div class="tt-reveal">
%s
        </div>
      </div>
    </section>
''' % (head, body, m['ports']))
    # Gallery
    kicker, h2, intro = m['gallery_head']
    s.append('''    <section class="tt-section" id="hardware">
      <div class="tt-wrap">
        <div class="tt-section-head tt-reveal">
          <div class="tt-kicker">%s</div>
          <h2>%s</h2>
          <p>%s</p>
        </div>
        <div class="tt-photo-grid tt-bento">
%s
        </div>
      </div>
    </section>
''' % (kicker, h2, intro, '\n'.join(figure(*g) for g in m['gallery'])))
    # Shared software sections
    for sec in ('gui', 'mcp', 'mcp-agent', 'experiments', 'export', 'api'):
        s.append(family_section(sec))
    # Applications
    apps = [
        ('Coincidence counting', m['coinc']),
        ('Correlation measurements', 'Real-time linear and multi-tau auto/cross correlation modes with minimum 8 ns bin width.'),
        ('Synchronized timing', 'External 10 MHz TTL clock support through GPIO pin 2.' if slug == 'utt810' else 'External clock input for coordinated instrument timing.'),
        ('Quantum optics', 'Antibunching, two-photon interference, Bell tests and QKD timing.'),
        ('Spectroscopy', 'Used for time-correlated measurements in spectroscopy experiments.'),
        ('Biology and biophysics', 'Can support photon-timing and correlation workflows used in FCS, DLS, and DCS experiments, subject to the detector, optical setup, count rates, and analysis pipeline.'),
        ('Particle physics', 'Time-of-flight between scintillators and detector hit timing.'),
        ('Multi-channel event timing', m['multi']),
    ]
    s.append('''    <section class="tt-section" id="applications">
      <div class="tt-wrap">
        <div class="tt-section-head tt-reveal">
          <div class="tt-kicker">Applications</div>
          <h2>Where %s is used</h2>
        </div>
        <div class="tt-apps">
%s
        </div>
      </div>
    </section>
''' % (m['name'], '\n'.join('          <div class="tt-app tt-reveal"><h3>%s</h3><p>%s</p></div>' % a for a in apps)))
    # Specs
    s.append('''    <section class="tt-section" id="specifications">
      <div class="tt-wrap tt-specs-table">
        <div class="tt-section-head tt-reveal">
          <div class="tt-kicker">Specifications</div>
          <h2>%s specifications</h2>
        </div>
        <div class="tt-spec-cols">
%s
        </div>
      </div>
    </section>
''' % (m['name'], spec_tables(m['specs'])))
    # Performance (UTT810 only: measured data exists for this model)
    if m['performance']:
        s.append('''    <section class="tt-section" id="performance">
      <div class="tt-wrap">
        <div class="tt-section-head tt-reveal">
          <div class="tt-kicker">Performance</div>
          <h2>Measured performance</h2>
          <p>A two-channel coincidence measurement with UTT 810 produced a combined coincidence peak of approximately 49 ps FWHM / 20.81 ps RMS across two channels, with an effective single-channel contribution of approximately 24.5 ps FWHM / 10.5 ps RMS. These values include signal source and measurement-chain uncertainty.</p>
        </div>
        <div class="tt-photo-grid">
%s
%s
        </div>
      </div>
    </section>
''' % (ACCURACY,
       figure('utt810-working-setup.jpg', 'Nexatom UTT 810 connected to a pulse source and laptop running time tagger software', 'UTT810 connected to a pulse source and a laptop running the time tagger software.')))
    # Closing call to action
    h, p, acts = m['cta']
    s.append('''    <section class="tt-section tt-dark tt-finale" id="get-started">
      <div class="tt-wrap">
        <div class="tt-cta tt-beam tt-reveal">
          <div class="tt-kicker">Get started</div>
          <h2>%s</h2>
          <p>%s</p>
          <div class="actions">
%s
          </div>
          <ul class="tt-finale-facts">
            <li><strong>%d</strong><span>input channels</span></li>
            <li><strong>&lt;10 ps</strong><span>timing jitter</span></li>
            <li><strong>1 ps</strong><span>time bin width</span></li>
            <li><strong>GUI + SDK</strong><span>C, C++, Python, MATLAB</span></li>
          </ul>
        </div>
      </div>
    </section>
''' % (h, p, actions(acts, '            '), m['channels']))
    s.append('  </main>\n')
    # The vertical Trusted by strip, shared with the family page (written by make_trusted.py).
    trusted = re.search(r'  <aside class="tt-trusted".*?</aside>\n', FAMILY, re.S)
    if trusted:
        s.append(trusted.group(0))
    s.append(FOOTER)
    s.append('</body>\n</html>\n')
    html = ''.join(s)
    # Alternate section backgrounds after the hero.
    html = html.replace('class="tt-section tt-soft"', 'class="tt-section"')
    parts = html.split('    <section class="tt-section')
    k = 0
    for i in range(1, len(parts)):
        if parts[i].startswith(' tt-dark'):
            k = 0
            continue
        k += 1
        if k % 2 == 0:
            parts[i] = ' tt-soft' + parts[i] if parts[i].startswith('"') else parts[i].replace(' tt-section-tight', ' tt-section-tight tt-soft', 1)
    html = '    <section class="tt-section'.join(parts)
    (SITE / 'products/time-taggers' / slug / 'index.html').write_text(html)
    print('wrote', slug, len(html))


for slug, m in MODELS.items():
    build(slug, m)

# Shared header/footer from apply_chrome.py (keeps generated pages in step with the rest of the site).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import apply_chrome
apply_chrome.main(SITE)

# Tools

Helpers used to build and check the static site. None of them run on the live site.

## Site checks

- `verify_site.py`: checks every page for the shared header and footer, the current-page
  link, the stylesheet, logo and favicon, and other site rules. Run from the repo root:
  `python3 tools/verify_site.py`
- `test_download_metadata.js`: tests for `site/assets/js/download-metadata.js`.

## Site build (`site-build/`)

The three time tagger product pages (`site/products/time-taggers/utt810/`, `utt-16in-8out/`,
`utt32/`) are generated. Edit the family page `site/products/time-taggers/index.html`, then run:

```bash
python3 tools/site-build/build_product_pages.py "$PWD/site"
```

- `build_product_pages.py` copies the shared sections (GUI, MCP, MCP agent, experiments,
  export, APIs) from the family page into each product page, with that model's specs, photos
  and 3D model. It then runs `apply_chrome.py`.
- `make_trusted.py` writes the "Trusted by" name marks (`site/assets/images/trusted/`), the
  scrolling strip on the home page and the vertical strip on the time tagger page, from its
  `USERS` list. Run `apply_chrome.py` after it. To use an official logo, replace that user's SVG.
- `apply_chrome.py` writes the shared header and footer into every page of the site. It can
  also run on its own: `python3 tools/site-build/apply_chrome.py "$PWD/site"`
  It also stamps every local CSS and JS link with a fingerprint of the file (`styles.css?v=…`),
  so visitors never get a new page with an old cached stylesheet. **Run it after editing any
  file in `site/assets/css/` or `site/assets/js/`.**

Run `verify_site.py` afterwards.

## 3D models (`models/`)

The web models in `site/assets/models/` are the finished Blender exports (December 2026):
`nexAtom_UTT_8ch.glb` is `utt810.glb`, `nexAtom_UTT_16ch.glb` is `utt160810.glb` and
`nexAtom_UTT_32ch.glb` is `utt3210.glb`. They carry their own materials and printed labels,
so `site/assets/js/tt-3d.js` shows them as they are; it only finds the SMA jacks (nodes named
`sma_jack_*`) for the input animation.

The files on the site are packed with [gltfpack](https://github.com/zeux/meshoptimizer)
1.3 (meshopt compression and quantisation), which cuts each download from about 1.4 MB
to about 0.4 MB with no visible change. `tt-3d.js` gives `GLTFLoader` the matching decoder,
`vendor/three/libs/meshopt_decoder.module.js`. To update a model, pack the Blender export
and replace the file under the same name:

```
gltfpack -i nexAtom_UTT_8ch.glb -o site/assets/models/utt810.glb -cc -kn -km -ke
```

`-kn` keeps the named nodes, so the `sma_jack_*` connectors stay findable; `-km` and `-ke`
keep the materials and extras. Do not add `-tc` or `-si`: textures and geometry stay as exported.

The steps below are the older pipeline from the enclosure CAD (STEP) files, which are not in
this repo. A raw CAD export like that has no textures, and `tt-3d.js` then gives it the
product finish and a logo itself.

1. `step2glb.py SRC.step OUT.glb [linear_deflection] [angular_deflection]` converts a STEP
   assembly to glTF. Needs OpenCascade's Python bindings (`pip install cadquery-ocp`).
2. `build_models.py`, run from a folder that holds `glb/utt810_raw.glb`,
   `glb/utt160810_raw.glb` and `glb/utt3210_raw.glb`, keeps the visible parts and writes
   `glb/<model>_web.glb`.
3. `glbtool.py` is the GLB editing library behind it (drop nodes, graft nodes, repack);
   `glbinfo.py` and `glbnames.py` print a model's size and node names.

## Video (`media/`)

macOS command-line tools (AVFoundation) used to prepare the GUI clips in
`site/assets/videos/time-taggers/`. Run with `swift <file>.swift ...` or compile with
`swiftc -O <file>.swift -o <name>`.

- `trim.swift SRC OUT START END` cuts a clip without re-encoding.
- `cropper.swift` crops a region to a muted H.264 clip or a JPEG still (usage in the file).
- `transcode.swift SRC OUT WIDTH HEIGHT BITRATE FPS` re-encodes to H.264.

## Preview

`python3 tools/serve.py` serves `site/` at http://localhost:8000 (and on your network at this
computer's IP). It sends `Cache-Control: no-cache`, so browsers always pick up the latest edit.

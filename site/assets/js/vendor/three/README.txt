three.js r187 (npm three@0.187.0), MIT licence (see LICENSE).
Copied unmodified except: bare `three` imports in loaders/, utils/ and environments/
rewritten to the relative path ../three.module.js so no import map is needed.
libs/meshopt_decoder.module.js is three's copy of the meshoptimizer decoder (MIT), unmodified;
GLTFLoader uses it to read the gltfpack-compressed models.
three.core.js and three.module.js are the minified r187 files from jsDelivr (Terser, generated from
the official build/three.core.js and build/three.module.js; three.js no longer ships .min files),
saved under the original names. They download at about 200 KB compressed instead of 420 KB.

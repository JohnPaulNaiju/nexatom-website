"""Trim the raw CAD exports into the web models. Run from a folder holding glb/<model>_raw.glb."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glbtool import *

# 8 channel: keep enclosure + only externally visible PCB parts
j, b = load('glb/utt810_raw.glb')
keep = ('PLUGIN', '10144517', 'Connectors', '=>[0:1:1:2448]')
for nd in j['nodes']:
    if nd.get('name', '').startswith('DesignRootModel'):
        nd['children'] = [c for c in nd.get('children', []) if any(k in j['nodes'][c].get('name', '') for k in keep)]
j, b = repack(j, b)
print('utt810 tris', tri_count(j), 'bytes', len(b))
save('glb/utt810_web.glb', j, b)

# 16 channel: drop the internal board compound
j, b = load('glb/utt160810_raw.glb')
drop(j, ['A70-112-331N126'])
j, b = repack(j, b)
print('utt160810 tris', tri_count(j), 'bytes', len(b))
save('glb/utt160810_web.glb', j, b)

# 32 channel: same enclosure as 16ch; graft its IN connectors (+ mirrored copies) and the Ext. CLK connector
j, b = load('glb/utt3210_raw.glb')
d, db = load('glb/utt160810_web.glb')


def keep_in(m):
    return list(m) if m[12] > 0.02 or abs(m[12] + 0.0151) < 0.002 else None


def mirror_in(m):
    if m[12] <= 0.02:
        return None
    n = list(m)
    n[12] = -m[12]
    return n


j, b = graft(j, b, d, db, 'SMA', [keep_in, mirror_in])
j, b = repack(j, b)
print('utt3210 tris', tri_count(j), 'bytes', len(b))
save('glb/utt3210_web.glb', j, b)

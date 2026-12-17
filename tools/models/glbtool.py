"""Minimal GLB editing: drop node subtrees by name, graft nodes from a donor GLB, repack buffers.

usage:
  glbtool.py in.glb out.glb --drop NAME1,NAME2 [--graft donor.glb PATTERN MODE] [--quantize]
"""
import json
import struct
import sys
import math


def load(path):
    b = open(path, 'rb').read()
    jlen = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jlen])
    off = 20 + jlen
    blen = struct.unpack('<I', b[off:off + 4])[0]
    binary = b[off + 8:off + 8 + blen]
    return j, binary


def mat_mul(a, b):  # column-major 4x4
    r = [0.0] * 16
    for c in range(4):
        for rr in range(4):
            r[c * 4 + rr] = sum(a[k * 4 + rr] * b[c * 4 + k] for k in range(4))
    return r


def node_matrix(nd):
    if 'matrix' in nd:
        return list(nd['matrix'])
    t = nd.get('translation', [0, 0, 0])
    q = nd.get('rotation', [0, 0, 0, 1])
    s = nd.get('scale', [1, 1, 1])
    x, y, z, w = q
    m = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
         2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
         2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
         t[0], t[1], t[2], 1]
    for c in range(3):
        for r in range(3):
            m[c * 4 + r] *= s[c]
    return m


I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]


def world_matrices(j):
    out = {}

    def walk(i, parent):
        m = mat_mul(parent, node_matrix(j['nodes'][i]))
        out[i] = m
        for c in j['nodes'][i].get('children', []):
            walk(c, m)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, I4)
    return out


def repack(j, binary):
    """Drop unreachable nodes/meshes/accessors/bufferViews/materials and rebuild the buffer."""
    reach = set()

    def walk(i):
        reach.add(i)
        for c in j['nodes'][i].get('children', []):
            walk(c)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r)
    node_map = {old: new for new, old in enumerate(sorted(reach))}
    nodes = []
    for old in sorted(reach):
        nd = dict(j['nodes'][old])
        if 'children' in nd:
            nd['children'] = [node_map[c] for c in nd['children'] if c in node_map]
            if not nd['children']:
                del nd['children']
        nodes.append(nd)
    used_meshes = sorted({nd['mesh'] for nd in nodes if 'mesh' in nd})
    mesh_map = {o: n for n, o in enumerate(used_meshes)}
    meshes = [j['meshes'][o] for o in used_meshes]
    for nd in nodes:
        if 'mesh' in nd:
            nd['mesh'] = mesh_map[nd['mesh']]
    acc_used, mat_used = [], []
    for m in meshes:
        for p in m['primitives']:
            acc_used += list(p['attributes'].values())
            if 'indices' in p:
                acc_used.append(p['indices'])
            if 'material' in p:
                mat_used.append(p['material'])
    acc_used = sorted(set(acc_used))
    acc_map = {o: n for n, o in enumerate(acc_used)}
    mat_used = sorted(set(mat_used))
    mat_map = {o: n for n, o in enumerate(mat_used)}
    new_bin = bytearray()
    views, accs = [], []
    for o in acc_used:
        a = dict(j['accessors'][o])
        bv = j['bufferViews'][a['bufferView']]
        comp = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}[a['componentType']]
        ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        elem = comp * ncomp
        stride = bv.get('byteStride', elem)
        start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        chunk = bytearray()
        for k in range(a['count']):
            chunk += binary[start + k * stride:start + k * stride + elem]
        while len(new_bin) % 4:
            new_bin.append(0)
        nv = {'buffer': 0, 'byteOffset': len(new_bin), 'byteLength': len(chunk)}
        if 'target' in bv:
            nv['target'] = bv['target']
        new_bin += chunk
        a['bufferView'] = len(views)
        a.pop('byteOffset', None)
        views.append(nv)
        accs.append(a)
    for m in meshes:
        for p in m['primitives']:
            p['attributes'] = {k: acc_map[v] for k, v in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = acc_map[p['indices']]
            if 'material' in p:
                p['material'] = mat_map[p['material']]
    j['nodes'] = nodes
    j['scenes'] = [{'nodes': [node_map[r] for r in j['scenes'][j.get('scene', 0)]['nodes']]}]
    j['scene'] = 0
    j['meshes'] = meshes
    j['accessors'] = accs
    j['bufferViews'] = views
    j['materials'] = [j['materials'][o] for o in mat_used]
    while len(new_bin) % 4:
        new_bin.append(0)
    j['buffers'] = [{'byteLength': len(new_bin)}]
    return j, bytes(new_bin)


def save(path, j, binary):
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack('<II', len(binary), 0x004E4942))
        f.write(binary)


def drop(j, names):
    for nd in j['nodes']:
        if 'children' in nd:
            nd['children'] = [c for c in nd['children']
                              if not any(n in j['nodes'][c].get('name', '') for n in names)]


def graft(j, binary, donor_j, donor_bin, pattern, transforms):
    """Copy every donor mesh node whose name contains pattern, once per transform function.

    transforms: list of functions(world_matrix) -> new world matrix (or None to skip).
    New nodes are added as scene roots with absolute matrices.
    """
    wm = world_matrices(donor_j)
    # Append donor buffer, then remap donor accessors/views/materials/meshes.
    pad = (-len(binary)) % 4
    base = len(binary) + pad
    binary = binary + b'\0' * pad + donor_bin
    v0, a0, m0, me0 = len(j['bufferViews']), len(j['accessors']), len(j['materials']), len(j['meshes'])
    for bv in donor_j['bufferViews']:
        nb = dict(bv)
        nb['byteOffset'] = bv.get('byteOffset', 0) + base
        j['bufferViews'].append(nb)
    for a in donor_j['accessors']:
        na = dict(a)
        na['bufferView'] = a['bufferView'] + v0
        j['accessors'].append(na)
    j['materials'] += donor_j.get('materials', [])
    for m in donor_j['meshes']:
        nm = json.loads(json.dumps(m))
        for p in nm['primitives']:
            p['attributes'] = {k: v + a0 for k, v in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] += a0
            if 'material' in p:
                p['material'] += m0
        j['meshes'].append(nm)
    roots = j['scenes'][j.get('scene', 0)]['nodes']
    count = 0
    for i, nd in enumerate(donor_j['nodes']):
        if 'mesh' not in nd:
            continue
        # match against node or any ancestor name
        if pattern not in nd.get('name', '') and not any(
                pattern in donor_j['nodes'][p].get('name', '') and i in _descendants(donor_j, p)
                for p in range(len(donor_j['nodes']))):
            continue
        for tf in transforms:
            m = tf(wm[i])
            if m is None:
                continue
            j['nodes'].append({'name': 'graft ' + nd.get('name', ''), 'mesh': nd['mesh'] + me0, 'matrix': m})
            roots.append(len(j['nodes']) - 1)
            count += 1
    print('grafted', count)
    return j, binary


_desc_cache = {}


def _descendants(j, p):
    if p not in _desc_cache:
        out = set()
        stack = list(j['nodes'][p].get('children', []))
        while stack:
            c = stack.pop()
            out.add(c)
            stack += j['nodes'][c].get('children', [])
        _desc_cache[p] = out
    return _desc_cache[p]


def tri_count(j):
    t = 0
    for nd in j['nodes']:
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                t += j['accessors'][p['indices']]['count'] // 3
    return t

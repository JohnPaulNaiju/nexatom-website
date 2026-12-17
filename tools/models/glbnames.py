import json,struct,sys,collections
p=sys.argv[1]
b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n])
mesh_tris=[sum(j['accessors'][pr['indices']]['count']//3 for pr in m['primitives']) for m in j['meshes']]
agg=collections.defaultdict(lambda:[0,0])
for nd in j['nodes']:
    if 'mesh' in nd:
        k=nd.get('name','?').split(' (')[0][:30]; agg[k][0]+=1; agg[k][1]+=mesh_tris[nd['mesh']]
print(len(agg),'distinct names')
for k,(c,t) in sorted(agg.items(),key=lambda x:-x[1][1])[:45]: print(f'{t:8d} {c:4d}  {k}')
# top-level tree
def walk(i,d):
    nd=j['nodes'][i]
    if d<3: print('  '*d+nd.get('name','?')[:40], len(nd.get('children',[])))
    for c in nd.get('children',[]): walk(c,d+1)
for r in j['scenes'][0]['nodes']: walk(r,0)

import json,struct,sys,collections
for p in sys.argv[1:]:
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n])
    tris=0; per=collections.Counter()
    for m in j['meshes']:
        for pr in m['primitives']:
            c=j['accessors'][pr['indices']]['count']//3; tris+=c; per[m.get('name','?')[:40]]+=c
    print(p.split('/')[-1], 'meshes',len(j['meshes']),'nodes',len(j['nodes']),'mats',len(j.get('materials',[])),'tris',tris)
    for m in j.get('materials',[])[:12]: print('  mat',m.get('name'),m.get('pbrMetallicRoughness',{}).get('baseColorFactor'))
    for k,v in per.most_common(8): print('  ',v,k)

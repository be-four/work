"""Verify generated Three.js GLBs before APK packaging."""
import json, struct, hashlib, pathlib
def read(path):
 data=path.read_bytes()
 magic,version,size=struct.unpack_from('<4sII',data)
 assert (magic,version,size)==(b'glTF',2,len(data)),path
 n,typ=struct.unpack_from('<I4s',data,12)
 assert typ==b'JSON'
 return json.loads(data[20:20+n]),hashlib.sha256(data).hexdigest()
world=pathlib.Path('app/src/main/assets/world')
g,_=read(world/'civilis-world.glb')
names={v.get('name') for v in g['nodes']}
assert all('citizen_'+str(i) in names for i in range(500))
assert all('house_'+str(i) in names for i in range(500))
catalog=json.loads((world/'citizens.json').read_text())
assert len(catalog)==50 and sum(c['sex']=='F' for c in catalog)==25
founders=sorted(pathlib.Path('assets/citizens').glob('founder-*.glb'))
assert len(founders)==50
hashes=set()
for f in founders:
 model,digest=read(f)
 hashes.add(digest)
 assert len(model.get('materials',[]))>=5
 assert len(model.get('meshes',[]))>=5
assert len(hashes)==50
assert (world/'civilis-world.glb').stat().st_size<95*1024**2
print('Validated 50 distinct founder GLBs, 500 citizen slots, 500 shelter slots, and native world geometry.')

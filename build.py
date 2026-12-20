#!/usr/bin/env python3
"""Bundle the native-free, offline Lukis editor into one portable HTML file."""
import argparse,base64,gzip,json,subprocess,sys
from pathlib import Path
options=argparse.ArgumentParser(description=__doc__)
options.add_argument('--uncompressed-wasm',action='store_true',
                     help='Support older browsers without gzip DecompressionStream')
args=options.parse_args()
root=Path(__file__).resolve().parent
def encode(path):return base64.b64encode((root/path).read_bytes()).decode()
subprocess.run(['cargo','build','--locked','--release','--lib','--features','site-layout','--target','wasm32-unknown-unknown'],check=True,cwd=root)
sys.path.insert(0, str(root/'site'))
from branding import portable
page=portable((root/'web/index.html').read_text())
def js(obj):
 return json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
def read(file):return (root/file).read_text(encoding='utf-8')
photos=json.loads(read('assets/photos/index.json'))
previews=json.loads(read('assets/photos/previews.json'))
# Keep original JPEGs out of executable JS. The catalogue and search list
# draw small square previews and resolve the original only on insertion.
originals=[]
for index,photo in enumerate(photos):
 photo['preview']=previews[photo['id']]
 data=encode('assets/photos/'+photo['file'])
 originals.append(f'<script type="application/octet-stream" id="photo-data-{index}">{data}</script>')
wasm=(root/'target/wasm32-unknown-unknown/release/lukis.wasm').read_bytes()
if not args.uncompressed_wasm:
 wasm=gzip.compress(wasm,compresslevel=9,mtime=0)
from tools.catalogue import catalogue
notices=[*sorted((root/'fonts').glob('*-OFL.txt')),root/'assets/MagicTouch-LICENSE.txt',root/'assets/Phosphor-LICENSE.txt',root/'assets/Fluent-LICENSE.txt',root/'assets/Tabler-LICENSE.txt',root/'assets/photos/CREDITS.md']
notices.append(root/'assets/Taffy-LICENSE.txt')
elements={file.stem:json.loads(file.read_text(encoding='utf-8'))
          for file in sorted((root/'assets/elements').glob('*.json'))}
art_notices={key:read(filename) for key,filename in {
 'lukis':'LICENSE','phosphor':'assets/Phosphor-LICENSE.txt','tabler':'assets/Tabler-LICENSE.txt',
 'fluent':'assets/Fluent-LICENSE.txt'}.items()}
assets=dict(lukisProducts=json.loads(read('web/product-lessons.json')), ART_NOTICES=art_notices, ELEMENTS=elements, ICON_NAMES=json.loads(read('assets/icon-names.json')), PHOTOS=photos,
 NOTICES='\n\n'.join(p.name+'\n'+p.read_text() for p in notices))
css='\n'.join(read('web/'+name+'.css') for name in ['editor','studio','photo-tools','cutout','layers','layer-hover','inline','shell','review','uploads','exports','production','versions','inspect','studio-tools','connect','invite','hello','activity','themes','palettes','dither','picker','catalogue','precision','components','brand-kit','resize','bar-colour','gallery','studio-ai','panels','dropdowns','context-menu','mobile-quick','space','director','offline','phone-sheet','phone-tools','taste','select-bars','one-picker','object-bars','bar-move','phone-bars','boards','theme-bloom'])
script='"use strict";\n'+''.join('const '+key+'='+js(obj)+';\n' for key,obj in assets.items())
script+='const lukisKnowledge='+js(json.loads(read('tools/design-knowledge.json')))+';\n'
script+=read('tools/design-guide.cjs')+'\n'+read('web/compose.js')+'\n'+read('web/product-lessons.js')+'\n'
css+='\n'+read('web/locale.css')
script+='const interfaceWords='+js(json.loads(read('web/locale-ms.json')))+';\n'+read('web/locale.js')+'\n'
script+='\n'.join(read('web/'+name+'.js') for name in ['assets-runtime','theme-bloom','brand-art','restaurant','prints','templates','templates-social','brand-roles','editor','fast-edit','space','gesture','library','dropdowns','elements','catalogue','community','cutout','photo-tools','controls','layer-groups','layers','layer-hover','inline','shell','phone-sheet','commands','context-menu','boards','locked','review','launch','vector','uploads','export-render','export-worker','exports','mobile-quick','versions','autosave','offline','inspect','studio-tools','recovery','pack','simulate','production','ai-design','ai-create','invite-prompt','hello','activity','presence','invite','connect','palettes','dither','picker','precision','components','brand-kit','resize','bar-colour','phone-tools','directions','ai-proof','studio-ai','studio-tools-api','gallery','director-engine','director-edit','director-protocol','director-landscape','director-still','director-render','director-browser','director-live','director-guest','director','taste','select-bars','one-picker','object-bars','bar-move','phone-bars'])
css+='\n'+read('web/taste-mobile.css')
css+='\n'+read('web/taste-intent.css')
script+='\n'+read('web/taste-intent.js')
script+='\n'+read('web/taste-reasons.js')
script+='\n'+read('web/taste-heat.js')
css+='\n'+read('web/taste-heat.css')
script+='\n'+read('web/taste-quick.js')
script+='\n'+read('web/taste-badges.js')
script+='\n'+read('web/taste-fit.js')
css+='\n'+read('web/brand-once.css')
script+='\n'+read('web/brand-once.js')
site='\n'.join(read('web/site-'+name+'.js') for name in ['model','poster','layout','art','page','export','check','menu','map','touch','mode'])
site=site.replace('__SITE_LICENSES__',js({face:read('fonts/'+face+'-OFL.txt') for face in ['DMSans','LilitaOne','Anton','PlayfairDisplay','JetBrainsMono']}))
site=site.replace('__SITE_STYLE__',read('web/site-page.css'))
css+='\n'+read('web/bulk-create.css')
script+='\n'+read('web/bulk-pack.js')+'\n'+read('web/bulk-create.js')
script+='\n'+read('web/modes.js')+'\n'+read('web/hit-math.js')+'\n'+read('web/layout-tools.js')+'\n'+read('web/start.js')
page=page.replace('__SITE_PACK__',base64.b64encode(site.encode()).decode())
css+='\n'+read('web/modes.css')+'\n'+read('web/site-touch.css')
def mode_data(name, source):
 data=source.encode()
 if not args.uncompressed_wasm: data=gzip.compress(data,mtime=0)
 return f'<script type="application/octet-stream" id="{name}-source">{base64.b64encode(data).decode()}</script>'
modes=mode_data('vid',read('web/motion.mjs')+'\nconst vidCSS='+js(read('web/vid.css'))+';\n'+
                '\n'.join(read('web/'+name+'.js') for name in ['vid-copy','vid-gif','vid-minis','vid-hold','vid-menu','vid-codecs','vid']))
# Inline modules cannot import a sibling on file://. Bind the vendored ESM
# exports locally without opening script-src to blob or external scripts.
bunny=read('spikes/s3/vendor/mediabunny.min.mjs')
body,exports=bunny.rsplit('export{',1)
names=[part.strip().split(' as ') for part in exports.split('}')[0].split(',')]
bindings=','.join(pair[-1]+':'+pair[0] for pair in names)
modes+=mode_data('mux',body+'const api={'+bindings+'};')
modes+='<script type="text/plain" id="mux-license">Mediabunny 1.66.8 · https://github.com/Vanilagy/mediabunny/tree/v1.66.8\n'+read('spikes/s3/vendor/MEDIABUNNY-LICENSE-MPL-2.0.txt')+'</script>'
for token,value in [
 ('MODE_DATA',modes),
 ('THEMES',read('web/themes.js')),
 ('CSS',css.replace('__FONT__',encode('fonts/DMSans.ttf')).replace('__HELLO_FONT__',encode('fonts/LilitaOne.ttf'))),
 ('WAIT_CSS',read('web/wait.css')),
 ('WASM',base64.b64encode(wasm).decode('ascii')),
 ('PHOTO_DATA','\n'.join(originals)+'\n__PACK_BLOCKS__'),
 ('SAMPLE',json.dumps((root/'fixtures/products.csv').read_text()).replace('<','\\u003c')),
 ('SCRIPT',script)]:
 page=page.replace('__'+token+'__',value)
(root/'dist').mkdir(exist_ok=True)
(root/'dist/Lukis-Starter.html').write_text(page.replace('__PACK_BLOCKS__',''),encoding='utf-8')
page=page.replace('__PACK_BLOCKS__',catalogue(args.uncompressed_wasm))
(root/'dist/Lukis.html').write_text(page,encoding='utf-8')
print('dist/Lukis.html',len(page),'characters')

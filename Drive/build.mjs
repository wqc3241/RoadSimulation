// Offline build of this fixed, acyclic module graph. No network or package install.
import { readFileSync as read,writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { Script } from 'node:vm';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const txt=path=>read(path,'utf8');
const assets={};
for(const key of ['sky','asphalt','canopy','facades','sprays','materials'])
  assets[key]='data:image/webp;base64,'+read('assets/'+key+'.webp').toString('base64');
let js='(()=>{"use strict";globalThis.ROAD_ASSETS='+JSON.stringify(assets)+';\n';
const three=txt('vendor/three.module.min.js').replace(/export\s*\{([^}]+)\};?\s*$/,(_,exports)=>{
  const keys=exports.split(',').map(x=>x.split(/\s+as\s+/).reverse().join(':'));
  return 'return {'+keys.join(',')+'};';
});
js+='/* '+txt('vendor/LICENSE.three')+' */\nconst T=(()=>{'+three+'})();\n';
for (const id of ['routes','study','storage','buildings','traffic','signs','plant','road','sidewalk','view','world','wheel','console','infotainment','cockpit','dynamics','controls','audio','main']){
  const names=[];
  const mod=txt('src/'+id+'.js')
    .replace(/^import .*?;[ \t]*$/gm,'')
    .replace(/^export ((?:async )?(?:function|class|const) (\w+))/gm,(_,decl,name)=>{names.push(name);return decl;});
  const pre=names.length?'const {'+names.join(',')+'}=':'';
  js+=pre+'(()=>{\n'+mod+'\nreturn {'+names.join(',')+'};})();\n';
}
js+='})();';
new Script(js);
const html=txt('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+txt('style.css')+'</style>')
  .replace(/<script type="importmap">[\s\S]+?<\/script>/,'')
  .replace('<script type="module" src="./src/main.js"></script>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
if(html.includes('src="./src/') || html.includes('type="importmap"'))throw Error('Unexpected HTML template.');
writeFileSync(process.argv[2]||'RoadSimulation.html',html);


import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import {routes} from '../src/routes.js';

test('offline edition inlines program, photo textures and style sheet',t=>{
  const scratch=mkdtempSync(join(tmpdir(),'roadsim-build-'));
  t.after(()=>rmSync(scratch,{recursive:true,force:true}));
  const output=join(scratch,'RoadSimulation.html');
  execFileSync(process.execPath,[fileURLToPath(new URL('../build.mjs',import.meta.url)),output]);
  const html=readFileSync(output,'utf8');
  assert.equal((html.match(/data:image\/webp;base64,/g)||[]).length,3);
  assert.ok(!/<script[^>]+src=|<link rel="stylesheet"/.test(html));
  const code=html.match(/<script>([\s\S]+?)<\/script>/)[1];
  new Script(code);
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,id] of code.matchAll(/\$\('([\w-]+)'\)/g))assert.ok(ids.includes(id),'Missing '+id);
});
test('sampled alignments remain strictly monotonic and within the road grade envelope',()=>{
  for(const route of routes){
    const p=route.points;
    for(let i=1;i<p.length;i++){
      const ds=p[i][0]-p[i-1][0];
      assert.ok(ds>0&&ds<9);
      assert.ok(Math.abs(p[i][2]-p[i-1][2])/ds<.03);
    }
    assert.equal(route.length,p.at(-1)[0]);
    assert.ok(route.crossings.every(c=>c.s>=0&&c.s<route.length));
  }
});


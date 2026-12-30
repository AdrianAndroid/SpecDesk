import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {execute} from '../src/core.mjs';
import {run} from '../src/repository.mjs';
import {serve} from '../src/server.mjs';

const configure='doc.scan.configure';
function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-scan-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q','-b','main']);
  const write=(p,content='# 文档\n')=>{
    const file=path.join(root,p);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,content);
  };
  const call=(...args)=>execute(root,...args);
  function apply(args) {
    const plan=call(configure,args);
    call(configure,args,'apply',plan.token);
    return plan.index;
  }
  return {root,write,call,apply};
}

test('索引从配置的 OpenSpec 根扫描，去重排除且不自动迁移旧目录',t=>{
  const {root,write,call,apply}=fixture(t);
  write('openspec/specdesk/config.yaml','# project settings\nopenspecDir: specs/open # keep\nadrDir: extra/adr\nstandardsDir: extra/rules\narchitectureDir: specs/open/architecture\n');
  for(const p of ['README.md','AGENTS.md','specs/open/specs/public/spec.md','specs/open/guide.md','specs/open/changes/draft.md','specs/open/changes/archive/draft.md','specs/open/architecture/snapshot.md','extra/rules/rules.md','extra/adr/a.md','extra/tutorial/readme.md','extra/.private/a.md','extra/dist/d.md','extra/node_modules/x.md','docs/legacy.md']) write(p);
  fs.symlinkSync('../docs',path.join(root,'extra','alias'));
  const index=call('doc.index');
  assert.equal(index.limit,1000);
  assert.deepEqual(index.paths,['README.md','AGENTS.md','specs/open/guide.md','specs/open/specs/public/spec.md']);
  assert.deepEqual(call('doc.list'),index.paths);
  assert.equal(index.legacyDirectory,'docs');
  assert.equal(call('doc.show',{path:'docs/legacy.md'}).kind,'markdown');
  assert.deepEqual(apply({mode:'add',path:'specs/'}).added,[]);
  assert.deepEqual(apply({mode:'add',path:'extra/tutorial'}).added,['extra/tutorial/readme.md']);
  assert.deepEqual(apply({mode:'add',path:'extra'}).added,['extra/rules/rules.md']);
  assert.deepEqual(apply({mode:'remove',path:'extra/tutorial'}).removed,[]);
  assert.equal(call('doc.index').count,4);
  assert.equal(call('doc.show',{path:'extra/adr/a.md'}).kind,'markdown');
  assert.deepEqual(apply({mode:'add',path:'docs'}).added,['docs/legacy.md']);
  assert.equal(call('doc.index').legacyDirectory,null);
  assert.match(fs.readFileSync(path.join(root,'openspec/specdesk/config.yaml'),'utf8'),/# project settings\nopenspecDir: specs\/open # keep/);
});

test('仅发现多一篇才截断；固定入口不占配额；修改使用稳定的全局顺序',t=>{
  const {write,call,apply}=fixture(t);
  for(const p of ['README.md','AGENTS.md','openspec/z.md','openspec/a.md','extra/a.md'])write(p);
  assert.deepEqual(apply({mode:'limit',limit:2}),{oldLimit:1000,newLimit:2,added:[],removed:[],truncated:false,partial:false});
  assert.equal(call('doc.index').count,2);
  assert.deepEqual(apply({mode:'add',path:'extra'}).added,[]);
  assert.equal(call('doc.index').truncated,true);
  assert.deepEqual(call('doc.list'),['README.md','AGENTS.md','openspec/a.md','openspec/z.md']);
  assert.deepEqual(apply({mode:'limit',limit:3}).added,['extra/a.md']);
  assert.equal(call('doc.index').truncated,false);
  assert.deepEqual(apply({mode:'limit',limit:1}).removed,['openspec/z.md','extra/a.md']);
  assert.equal(call('doc.show',{path:'openspec/a.md'}).kind,'markdown');
  write(`openspec/${'nested/'.repeat(22)}deep.md`);
  apply({mode:'limit',limit:4});
  assert.equal(call('doc.index').partial,true);
  assert.equal(call('doc.index').truncated,false);
});

test('拒绝非法目录和上限，预览不写，配置或索引变化使预览失效',t=>{
  const {root,write,call,apply}=fixture(t);
  write('openspec/specs/example/spec.md'); write('extra/a.md');write('extra/.private/a.md');
  write('dist/a.md'); write('docs/adr/a.md');
  fs.symlinkSync(os.tmpdir(),path.join(root,'outside'));
  fs.symlinkSync('extra',path.join(root,'alias'));
  for(const p of ['/private','../extra','extra/../extra','extra/.private','extra/a.md','outside','alias','missing','docs/adr','dist']) assert.throws(()=>call(configure,{mode:'add',path:p}),{code:'INVALID_PATH'});
  if(fs.existsSync(path.join(root,'EXTRA'))) assert.throws(()=>call(configure,{mode:'add',path:'EXTRA'}),{code:'INVALID_PATH'});
  for(const limit of [0,-1,1.5,'12',Number.MAX_SAFE_INTEGER+1]) assert.throws(()=>call(configure,{mode:'limit',limit}),{code:'INVALID_INPUT'});
  assert.throws(()=>call(configure,{mode:'remove',path:'openspec'}),{code:'INVALID_INPUT'});
  const add={mode:'add',path:'extra'};
  write('specdesk.config.yml', 'invalid: [');
  const first=call(configure,add);
  assert.equal(first.files[0].path, 'openspec/specdesk/config.yaml');
  assert.equal(fs.existsSync(path.join(root,'openspec/specdesk/config.yaml')),false);
  write('openspec/specdesk/config.yaml','# external edit\n');
  assert.throws(()=>call(configure,add,'apply',first.token),{code:'STALE_PREVIEW'});
  const second=call(configure,add);
  write('extra/b.md');
  assert.throws(()=>call(configure,add,'apply',second.token),{code:'STALE_PREVIEW'});
  apply(add);
  fs.renameSync(path.join(root,'extra'),path.join(root,'moved'));
  assert.equal(call('doc.index').sources.at(-1).status,'missing');
  assert.deepEqual(call('doc.list'),['openspec/specs/example/spec.md']);
  apply({mode:'remove',path:'extra'});
  assert.equal(fs.existsSync(path.join(root,'moved','b.md')),true);
});

test('HTTP 共用预览确认，并约束额外目录正文、原文和图片',async t=>{
  const {root,write,call}=fixture(t);
  write('web-test/index.html','ok');
  write('manual/guide.md','# Guide\n\n![image](pic.png)\n');
  write('manual/pic.png','image bytes');
  write('manual/private.json','{}');
  write('other/hidden.md'); write('other/out.png');
  fs.symlinkSync('../other/hidden.md',path.join(root,'manual','link.md'));
  fs.symlinkSync('../other/out.png',path.join(root,'manual','link.png'));
  const {server,origin,url}=await serve(root,{staticDir:path.join(root,'web-test'),idleSeconds:0});
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  let cookie;
  const req=(route,data)=>fetch(origin+route,{headers:{...(cookie?{Cookie:cookie}:{}),...(data?{Origin:origin,'Content-Type':'application/json'}:{})},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  cookie=(await req('/api/session',{token:new URL(url).hash.slice(1)})).headers.get('set-cookie').split(';')[0];
  const op=(op,args,phase,token)=>req('/api/op',{op,args,phase,token});
  const read=(route,p)=>req(`${route}?${new URLSearchParams({path:p})}`);
  const args={mode:'add',path:'manual'};
  const external=call(configure,args);
  assert.equal((await op(configure,args,'apply',external.token)).status,409);
  assert.equal((await read('/api/files/raw','manual/guide.md')).status,400);
  const preview=async()=>(await (await op(configure,args)).json()).data;
  const plan=await preview();
  assert.deepEqual(plan.index.added,['manual/guide.md']);
  write('manual/another.md');
  assert.equal((await op(configure,args,'apply',plan.token)).status,409);
  assert.equal(fs.existsSync(path.join(root,'openspec/specdesk/config.yaml')),false);
  assert.equal((await op(configure,args,'apply',(await preview()).token)).status,200);
  for(const route of ['/api/docs/render','/api/files/raw']) {
    assert.equal((await read(route,'manual/guide.md')).status,200);
    for(const p of ['manual/link.md','manual/private.json','other/hidden.md','manual/../other/hidden.md'])assert.equal((await read(route,p)).status,400);
  }
  assert.equal(await (await read('/api/files/asset','manual/pic.png')).text(),'image bytes');
  assert.equal((await read('/api/files/asset','manual/link.png')).status,400);
  assert.equal((await read('/api/files/asset','other/out.png')).status,400);
  const remove={mode:'remove',path:'manual'};
  const removal=(await (await op(configure,remove)).json()).data;
  assert.equal((await op(configure,remove,'apply',removal.token)).status,200);
  assert.equal((await read('/api/files/raw','manual/guide.md')).status,400);
  assert.equal(fs.existsSync(path.join(root,'manual','guide.md')),true);
});

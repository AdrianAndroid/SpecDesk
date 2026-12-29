import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { execute } from '../src/core.mjs';
import { serve } from '../src/server.mjs';
import { run } from '../src/repository.mjs';

const cli=fileURLToPath(new URL('../bin/specdesk',import.meta.url));
function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q','-b','main']);
  run(root,'git',['config','user.name','Test']);run(root,'git',['config','user.email','test@example.invalid']);
  const put=(p,s)=>{const abs=path.join(root,p);fs.mkdirSync(path.dirname(abs),{recursive:true});fs.writeFileSync(abs,s);};
  return {root,put,op:(...args)=>execute(root,...args)};
}
const sha=s=>createHash('sha256').update(s).digest('hex');

test('Markdown frontmatter、TOC、图表和断链',t=>{
  const {put,op}=fixture(t);
  put('docs/a.md','---\nstatus: proposed\n---\n# 文档\n\n### 标题\n\n### 标题\n\n[存在](b.md#目标) [无效](missing.md) ![x](missing.png)\n\n```mermaid\nflowchart LR\nA-->B\n```');
  put('docs/b.md','# 目标');
  const doc=op('doc.show',{path:'docs/a.md'});
  assert.equal(doc.frontmatter.status,'proposed');
  assert.deepEqual(doc.toc.map(t=>t.anchor),['文档','标题','标题-2']);
  assert.equal(doc.links[0].target,'docs/b.md');
  assert.equal(doc.diagrams.length,1);
  assert.deepEqual(op('doc.check',{path:'docs/a.md'}).issues.map(i=>i.code),['HEADING_JUMP','BROKEN_LINK','MISSING_ASSET']);
});

test('架构和 ADR 按各自记录日期倒序，不使用文件修改时间',t=>{
  const {root,put,op}=fixture(t);
  const add=(dir,name,meta='')=>put(`docs/${dir}/${name}.md`,meta?`---\n${meta}\n---\n# ${name}`:`# ${name}`);
  add('architecture','0.1.0-baseline','version: 0.1.0\ndate: 2026-12-29');
  add('architecture','0.10.0-release','version: 0.10.0\ndate: 2026-12-29');
  add('architecture','2026-12-29-milestone','status: milestone');
  add('architecture','2026-12-30-next');
  add('architecture','2027-01-01-old','date: 2026-01-01');
  add('architecture','2027-02-30-invalid');
  add('architecture','workbench');
  add('adr','0001-old','date: 2026-01-01');
  add('adr','0002-same-day','date: 2026-12-29');
  add('adr','0003-new','date: 2026-12-30');
  add('adr','0004-no-date');
  add('adr','0005-invalid','date: 2027-02-30');
  add('adr','0006-same-day','date: 2026-12-29');
  const check=()=>{
    assert.deepEqual(op('architecture.list').map(p=>path.basename(p,'.md')),['2026-12-30-next','2026-12-29-milestone','0.10.0-release','0.1.0-baseline','2027-01-01-old','2027-02-30-invalid','workbench']);
    assert.deepEqual(op('adr.list').map(a=>a.id),['0003-new','0002-same-day','0006-same-day','0001-old','0004-no-date','0005-invalid']);
  };
  check();
  const future=new Date('2030-01-01');
  for(const p of ['docs/architecture/workbench.md','docs/adr/0001-old.md'])fs.utimesSync(path.join(root,p),future,future);
  check();
});

test('OpenSpec 每能力取最高正式版本，待归档版本不计入',t=>{
  const {put,op}=fixture(t);
  for(const [dir,v] of [['archive/2026-01-01-first','1.2.0'],['archive/2026-01-02-fix','1.2.1'],['archive/2026-01-03-bad','invalid'],['next','2.0.0']]) {
    put(`openspec/changes/${dir}/proposal.md`,`---\nversions:\n  demo:\n    version: ${v}\n    bump: patch\n---\n# A\n`);
    put(`openspec/changes/${dir}/tasks.md`,'- [x] done\n- [ ] pending\n');
  }
  const v=op('version'); assert.equal(v.projectVersion,'1.2.1'); assert.equal(v.capabilities[0].previousVersion,'1.2.0');
  assert.equal(v.pending[0].version,'2.0.0'); assert.equal(v.timeline.length,2); assert.deepEqual(op('change.show',{id:'next'}).progress,{completed:1,total:2});
});

test('仓库外、隐藏文件、非白名单文件和符号链接都拒绝',t=>{
  const {root,put,op}=fixture(t);put('docs/a.md','# A');
  fs.symlinkSync('/etc/hosts',path.join(root,'docs','escape.md'));
  for(const p of ['docs/../README.md','/etc/hosts','.git/config','docs/escape.md','docs/private.pem','docs\\a.md']) assert.throws(()=>op('doc.show',{path:p}),{code:'INVALID_PATH'});
});

test('ADR 创建预览、确认、状态流转及过期预览',t=>{
  const {root,put,op}=fixture(t),input={id:'0002-demo',title:'Decision'};
  const plan=op('adr.new',input);assert.match(plan.files[0].diff,/status: proposed/);
  assert.equal(fs.existsSync(path.join(root,'docs/adr/0002-demo.md')),false);
  assert.throws(()=>op('adr.new',input,'apply','invalid'),{code:'STALE_PREVIEW'});
  assert.deepEqual(op('adr.new',input,'apply',plan.token).written,['docs/adr/0002-demo.md']);
  const args={id:input.id,status:'accepted'}, stale=op('adr.status',args);
  put('docs/adr/0002-demo.md','---\nstatus: proposed\n---\n# edited');
  assert.throws(()=>op('adr.status',args,'apply',stale.token),{code:'STALE_PREVIEW'});
  const next=op('adr.status',args);op('adr.status',args,'apply',next.token);
  assert.equal(op('adr.show',{id:input.id}).status,'accepted');
  assert.throws(()=>op('adr.status',{id:input.id,status:'proposed'}),{code:'INVALID_INPUT'});
});

test('需求按创建时间和归档日期倒序，旧记录不随文件编辑移动',t=>{
  const {put,op}=fixture(t);
  for(const [id,created] of [['a-old','2026-12-29'],['z-new','2026-12-29T16:21:00+08:00'],['b-earlier','2026-12-29T08:20:00Z'],['a-unknown','bad'],['archive/2026-12-28-z','2026-12-29'],['archive/2026-12-29-a','2025-01-01']]) {
    put(`openspec/changes/${id}/proposal.md`,`---\ncreatedAt: '${created}'\n---\n# Demo`);
  }
  const ids=['z-new','b-earlier','a-old','a-unknown','a','z'];
  assert.deepEqual(op('change.list').map(c=>c.id),ids);
  put('openspec/changes/a-old/tasks.md','- [x] Edited');
  assert.deepEqual(op('change.list').map(c=>c.id),ids);
  assert.deepEqual(op('overview').activeChanges.map(c=>c.id),ids.slice(0,4));
});

test('OpenSpec CLI 新建、严格校验和归档',t=>{
  const {root,put,op}=fixture(t);
  const args={id:'add-demo',title:'Demo'};
  const create=op('change.new',args);assert.equal(fs.existsSync(path.join(root,create.scope)),false);
  const since=Date.now();
  op('change.new',args,'apply',create.token);
  const createdAt=op('change.show',{id:args.id}).createdAt;
  assert.match(createdAt,/T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Date.parse(createdAt)>=since&&Date.parse(createdAt)<=Date.now());
  assert.equal(fs.existsSync(path.join(root,create.scope,'.openspec.yaml')),true);
  assert.throws(()=>op('change.archive',{id:args.id}),{code:'VALIDATION_FAILED'});
  put(`${create.scope}/tasks.md`,'- [x] Done');
  put(`${create.scope}/specs/demo/spec.md`,'## ADDED Requirements\n\n### Requirement: Demo\nThe service SHALL work.\n\n#### Scenario: Example\n- **WHEN** enabled\n- **THEN** it works\n');
  const plan=op('change.archive',{id:args.id});assert.equal(plan.validation.exitCode,0);
  const out=op('change.archive',{id:args.id},'apply',plan.token);assert.equal(out.exitCode,0);
  assert.equal(op('change.show',{id:args.id}).state,'archived');
  assert.equal(fs.existsSync(path.join(root,'openspec/specs/demo/spec.md')),true);
});

test('插件声明、lint 预览、AI 本地 diff 审批',t=>{
  const {root,put,op}=fixture(t);
  put('specdesk.config.yml','lint:\n  - name: demo\n    command: [node, --version]\nplugins:\n  agent-harness:\n    enabled: false\n    kind: cli\n    capabilities: [ai.review]\n');
  assert.deepEqual(op('plugin.list').plugins[0].capabilities,['ai.review']);
  const lint=op('standards.validate',{name:'demo'});assert.equal(lint.exitCode,undefined);
  assert.equal(op('standards.validate',{name:'demo'},'apply',lint.token).passed,true);
  const before='# Before\n';put('docs/a.md',before);
  const bad={files:[{path:'docs/a.md',baseHash:sha(before),content:'# After\n\n[bad](404.md)'}]};
  assert.throws(()=>op('ai.apply',bad),{code:'VALIDATION_FAILED'});
  const input={files:[{path:'docs/a.md',baseHash:sha(before),content:'# After\n'}]};
  const plan=op('ai.apply',input);assert.match(plan.files[0].diff,/\+# After/);
  assert.equal(fs.readFileSync(path.join(root,'docs/a.md'),'utf8'),before);
  op('ai.apply',input,'apply',plan.token);assert.equal(op('doc.show',{path:'docs/a.md'}).title,'After');
});

test('Git 预览、提交及对本地裸仓库的受控 push',t=>{
  const {root,put,op}=fixture(t);
  const remote=path.join(root,'remote.git');run(root,'git',['init','-q','--bare',remote]);
  run(root,'git',['remote','add','origin',remote]);
  put('README.md','# First');run(root,'git',['add','README.md']);
  const initial={message:'test: initial commit'}, plan=op('git.commit',initial);assert.match(plan.diff,/First/);
  op('git.commit',initial,'apply',plan.token);run(root,'git',['push','-u','origin','main']);
  put('README.md','# Second');run(root,'git',['add','README.md']);
  const next={message:'test: next commit'};op('git.commit',next,'apply',op('git.commit',next).token);
  const push=op('git.push');assert.equal(push.ahead,1);
  op('git.push',{},'apply',push.token);assert.equal(op('git.status').ahead,0);
  const audit=fs.readFileSync(path.join(root,'.git/specdesk-audit.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(audit.at(-1).op,'git.push');assert.equal(audit.at(-1).result,'succeeded');
});

test('CLI v1 快照和错误码',t=>{
  const {root,put}=fixture(t);put('docs/adr/0001.md','---\nstatus: accepted\n---\n# Local');
  const call=(...args)=>spawnSync(process.execPath,[cli,'--repo',root,...args,'--json'],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(call('adr','list').stdout),{schemaVersion:1,data:[{id:'0001',title:'Local',status:'accepted',date:null,path:'docs/adr/0001.md',metadata:{status:'accepted'}}]});
  const missing=call('doc','show','docs/no.md');assert.equal(missing.status,1);assert.equal(JSON.parse(missing.stdout).error.code,'NOT_FOUND');
  const malformed=call('not-a-command');assert.equal(malformed.status,1);assert.equal(JSON.parse(malformed.stdout).error.code,'INVALID_INPUT');
});

test('HTTP 回环、一次性会话、CLI 一致性和确认写回',async t=>{
  const {root,put,op}=fixture(t);put('static/index.html','<html>test</html>');put('docs/start.md','# Start');
  const {server,origin,url}=await serve(root,{staticDir:path.join(root,'static'),idleSeconds:0});
  t.after(()=>server.close());assert.equal(server.address().address,'127.0.0.1');
  const post=(route,value,cookie='',customOrigin=origin)=>fetch(origin+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:customOrigin,Cookie:cookie},body:JSON.stringify(value)});
  const key=new URL(url).hash.slice(1);
  assert.equal((await post('/api/op',{op:'overview'})).status,403);
  assert.equal((await post('/api/session',{token:key},'','https://example.invalid')).status,403);
  const res=await post('/api/session',{token:key});assert.equal(res.status,200);
  assert.equal((await post('/api/session',{token:key})).status,403);
  const cookie=res.headers.get('set-cookie').split(';')[0];
  const query=await post('/api/op',{op:'doc.show',args:{path:'docs/start.md'}},cookie);
  assert.deepEqual((await query.json()).data,op('doc.show',{path:'docs/start.md'}));
  assert.equal((await fetch(origin+'/api/files/raw?path=docs%2F..%2F.git%2Fconfig',{headers:{Cookie:cookie}})).status,400);
  const action={op:'adr.new',args:{id:'confirmed',title:'Confirmed'}};
  const preview=(await (await post('/api/op',action,cookie)).json()).data;
  assert.equal(fs.existsSync(path.join(root,'docs/adr/confirmed.md')),false);
  assert.equal((await post('/api/op',{...action,phase:'apply',token:preview.token},cookie)).status,200);
  assert.equal((await post('/api/op',{...action,phase:'apply',token:preview.token},cookie)).status,409);
  assert.equal(op('adr.show',{id:'confirmed'}).status,'proposed');
});

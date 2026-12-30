import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import yaml from 'yaml';
import {execute} from '../src/core.mjs';
import {run} from '../src/repository.mjs';

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-architecture-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q']);
  const abs=p=>path.join(root,p);
  const put=(p,value)=>{fs.mkdirSync(path.dirname(abs(p)),{recursive:true});fs.writeFileSync(abs(p),value);};
  return {abs,put,read:p=>fs.readFileSync(abs(p),'utf8'),op:(...args)=>execute(root,...args)};
}

test('总览必须明确指定，历史单独归类，既有 ADR 链接不变',t=>{
  const {put,op}=fixture(t);
  const base='docs/architecture', current=`${base}/system.md`, history=`${base}/history/snapshot.md`;
  put(current,'# System\n\n[原决策](../adr/decision.md)\n');
  put(`${base}/module.md`,'# Module');put(history,'# Snapshot');
  put(`${base}/baseline.md`,'---\nversion: 1.0.0\ndate: 2026-12-01\n---\n# Baseline');
  put('docs/adr/decision.md','# Decision');
  assert.equal(op('architecture.workspace').overviewStatus,'unset');
  assert.equal(op('architecture.prompt').scenario,'organize');
  put('openspec/specdesk/config.yaml',`architectureOverview: ${history}\n`);
  assert.equal(op('architecture.workspace').overviewStatus,'invalid');
  assert.equal(op('architecture.prompt').scenario,'repair');
  put('openspec/specdesk/config.yaml',`architectureOverview: ${current}\n`);
  assert.deepEqual(op('architecture.workspace'),{scenario:'maintain',overview:current,overviewStatus:'ready',current:[`${base}/module.md`],history:[`${base}/baseline.md`,history]});
  assert.equal(op('doc.show',{path:'docs/adr/decision.md'}).title,'Decision');
  assert.equal(op('doc.check',{path:current}).passed,true);
});

test('首次分析不依赖代码差异，登记自定义总览后切换维护并拒绝旧预览', t => {
  const {put,op,read} = fixture(t);
  const config = 'openspec/specdesk/config.yaml';
  const base = 'design/system';
  const entry = base + '/overview.md';
  put(config, 'architectureDir: ' + base);
  put(base + '/history/old.md', '# Archived');
  put('openspec/specdesk/settings/prompts.yaml', 'architecture: 保留维护模板\n');
  const first = op('architecture.prompt');
  assert.equal(first.scenario, 'create');
  assert.ok(first.copyText.includes(entry));
  assert.match(first.copyText, /即使 Git 没有代码差异/);
  const args = {mode:'save',baseVersion:first.version,prompt:'建立项目总览'};
  const plan = op('architecture.prompt.configure',args);
  op('architecture.prompt.configure',args,'apply',plan.token);
  const saved = op('architecture.prompt');
  assert.ok(saved.copyText.includes(entry));
  assert.ok(saved.copyText.includes(args.prompt));
  const reset = {mode:'reset',baseVersion:saved.version};
  const preview = op('architecture.prompt.configure',reset);
  put(config, yaml.stringify({architectureDir:base,architectureOverview:entry}));
  put(entry, '# System');
  assert.throws(() => op('architecture.prompt.configure',reset,'apply',preview.token),{code:'STALE_PREVIEW'});
  const current = op('architecture.prompt');
  assert.equal(current.scenario,'maintain');
  assert.equal(current.prompt,'保留维护模板');
  assert.equal(yaml.parse(read(first.path)).architectureCreate,args.prompt);
  put(config, yaml.stringify({architectureDir:base,architectureOverview:base+'/missing.md'}));
  assert.equal(op('architecture.prompt').scenario,'repair');
});

test('提示词只在确认后保存，拒绝过期编辑并保留其他设置',t=>{
  const {put,abs,read,op}=fixture(t);
  put('openspec/specdesk/config.yaml','openspecDir: governance\n');
  const initial=op('architecture.prompt'), name=initial.path;
  assert.equal(name,'governance/specdesk/settings/prompts.yaml');
  assert.match(initial.prompt,/Mermaid.*ASCII/);
  const args={mode:'save',prompt:'自定义\n第二行',baseVersion:initial.version};
  const first=op('architecture.prompt.configure',args);
  assert.equal(fs.existsSync(abs(name)),false);
  op('architecture.prompt.configure',args,'apply',first.token);
  assert.equal(op('architecture.prompt').prompt,args.prompt);
  const second={...args,prompt:'新版本',baseVersion:op('architecture.prompt').version};
  const plan=op('architecture.prompt.configure',second);
  put(name,read(name)+'other: keep\n');
  assert.throws(()=>op('architecture.prompt.configure',second,'apply',plan.token),{code:'STALE_PREVIEW'});
  assert.throws(()=>op('architecture.prompt.configure',second),{code:'STALE_PREVIEW'});
  const reset={mode:'reset',baseVersion:op('architecture.prompt').version};
  op('architecture.prompt.configure',reset,'apply',op('architecture.prompt.configure',reset).token);
  assert.deepEqual(yaml.parse(read(name)),{other:'keep'});
  assert.equal(op('architecture.prompt').custom,false);
  assert.equal(op('architecture.prompt').prompt,initial.prompt);
  put('governance/specdesk/settings/notes.md','# Settings');
  assert.deepEqual(op('doc.index').paths,[]);
  put(name,'architectureCreate: [wrong]\n');
  assert.throws(()=>op('architecture.prompt'),{code:'INVALID_CONFIG'});
});

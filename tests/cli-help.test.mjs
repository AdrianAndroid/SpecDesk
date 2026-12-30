import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {webOperations} from '../src/core.mjs';
import {openspecBin} from '../src/openspec.mjs';
import {run} from '../src/repository.mjs';
import {commands} from '../web/src/cli-help.mjs';

const cli=fileURLToPath(new URL('../bin/specdesk',import.meta.url));
const call=(bin,args,cwd)=>{
  const {status,stdout,stderr,error}=spawnSync(process.execPath,[bin,...args],{cwd,encoding:'utf8',timeout:10000,env:{...process.env,OPENSPEC_TELEMETRY:'0'}});
  assert.ifError(error);
  return {status,stdout,stderr};
};

test('CLI 与 Web 公开四个入口，旧领域命令不保留',()=>{
  const help=call(cli,['--help']);
  assert.equal(help.status,0,help.stderr);
  assert.deepEqual(call(cli,[]),help);
  const shown=[...help.stdout.split('\nCommands:\n')[1].matchAll(/^  ([a-z][a-z-]*)\b/gm)].map(match=>match[1]);
  assert.deepEqual(shown,['init','ui','op','openspec']);
  assert.deepEqual(commands.map(([name])=>name),shown);
  for(const name of ['overview','version','open','skeleton','project','change','discussion','standards','architecture','adr','doc','git','plugin','ai']){
    const removed=call(cli,[name]);
    assert.equal(removed.status,1,name);
    assert.match(removed.stderr,/INVALID_INPUT/);
  }
});

test('op 为当前 Web 操作提供通用 JSON 入口，写入先预览后确认',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-op-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q']);
  fs.writeFileSync(path.join(root,'README.md'),'# Test\n');
  const op=(...args)=>call(cli,['--repo',root,'op',...args]);
  const listed=op('--list');
  assert.equal(listed.status,0,listed.stderr);
  assert.deepEqual(JSON.parse(listed.stdout).data.operations,webOperations);
  for(const current of ['overview','doc.show','doc.scan.configure','skill.list','skill.scan','skill.addPrompt','skill.edit','skill.configure','architecture.prompt','architecture.prompt.configure','change.new','change.archive','git.status','git.commit','git.push','project.init','skeleton.create']){
    assert.ok(webOperations.includes(current),current);
  }
  assert.equal(webOperations.includes('adr.list'),false);
  assert.equal(webOperations.includes('standards.validate'),false);
  const doc=op('doc.show','--args',JSON.stringify({path:'README.md'}));
  assert.equal(doc.status,0,doc.stderr);
  assert.equal(JSON.parse(doc.stdout).schemaVersion,1);
  assert.match(JSON.parse(doc.stdout).data.content,/# Test/);
  const unknown=op('adr.list');
  assert.equal(unknown.status,1);
  assert.equal(JSON.parse(unknown.stdout).error.code,'INVALID_INPUT');
  const retired=op('standards.validate','--args',JSON.stringify({name:'demo'}));
  assert.equal(retired.status,1);
  assert.equal(JSON.parse(retired.stdout).error.code,'INVALID_INPUT');
  const malformed=op('doc.show','--args','not-json');
  assert.equal(malformed.status,1);
  assert.equal(JSON.parse(malformed.stdout).error.code,'INVALID_INPUT');
  const readonly=op('doc.show','--args',JSON.stringify({path:'README.md'}),'--confirm','unused');
  assert.equal(readonly.status,1);
  assert.equal(JSON.parse(readonly.stdout).error.code,'INVALID_INPUT');
  const args=JSON.stringify({kind:'adrDir'});
  const preview=op('skeleton.create','--args',args);
  assert.equal(preview.status,0,preview.stderr);
  const token=JSON.parse(preview.stdout).data.token;
  assert.equal(fs.existsSync(path.join(root,'docs/adr/README.md')),false);
  const wrong=op('skeleton.create','--args',args,'--confirm','wrong-token');
  assert.equal(wrong.status,1);
  assert.equal(JSON.parse(wrong.stdout).error.code,'STALE_PREVIEW');
  const applied=op('skeleton.create','--args',args,'--confirm',token);
  assert.equal(applied.status,0,applied.stderr);
  assert.equal(fs.existsSync(path.join(root,'docs/adr/README.md')),true);
});

test('CLI 与 Web 命令帮助都说明 UI 默认不因空闲退出',()=>{
  const {stdout}=call(cli,['ui','--help']);
  const [,description,args]=commands.find(([name])=>name==='ui');
  for(const help of [stdout,description]){
    assert.match(help,/默认空闲不自动退出/);
    assert.match(help,/--idle 1800.*空闲 30 分钟后退出/);
  }
  assert.match(args,/--idle <seconds>/);
});

test('OpenSpec 使用原生命令、帮助、JSON、退出码和目标运行目录',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-openspec-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'openspec','changes'),{recursive:true});
  fs.mkdirSync(path.join(root,'openspec','specs'));
  const native=openspecBin();
  for(const args of [[],['--help'],['--version'],['--no-color','new','change','--help'],['list','--specs','--json'],['list','--','--help'],['not-a-command']]){
    assert.deepEqual(call(cli,['--repo',root,'openspec',...args]),call(native,args,root),args.join(' '));
  }
  const create=call(cli,['--repo',root,'openspec','new','change','add-example','--schema','spec-driven','--json']);
  assert.equal(create.status,0,create.stderr);
  assert.equal(JSON.parse(create.stdout).change.id,'add-example');
  assert.ok(fs.existsSync(path.join(root,'openspec','changes','add-example','.openspec.yaml')));
});

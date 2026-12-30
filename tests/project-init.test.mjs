import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execute } from '../src/core.mjs';
import { run } from '../src/repository.mjs';

const cli=fileURLToPath(new URL('../bin/specdesk',import.meta.url));
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-governance-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q']);
  const abs=p=>path.join(root,p);
  const write=(p,s)=>{fs.mkdirSync(path.dirname(abs(p)),{recursive:true});fs.writeFileSync(abs(p),s);};
  const op=(...args)=>execute(root,...args), preview=(args={})=>op('project.init',args);
  const apply=(args={},token=preview(args).token)=>op('project.init',args,'apply',token);
  return {root,abs,write,op,preview,apply,read:p=>fs.readFileSync(abs(p),'utf8')};
}

test('新项目接入只写预览文件，OpenSpec 归档后保留治理快照',t=>{
  const {abs,write,op,preview,apply,read}=fixture(t);
  write('docs/guide.md','# Existing docs');
  const p=preview();
  assert.equal(fs.existsSync(abs('openspec')),false);
  assert.equal(fs.existsSync(abs('AGENTS.md')),false);
  assert.deepEqual(apply({},p.token).written,p.files.map(f=>f.path));
  assert.equal(read('docs/guide.md'),'# Existing docs');
  assert.ok(p.files.some(file => file.path === 'openspec/specdesk/config.yaml'));
  assert.equal(fs.existsSync(abs('specdesk.config.yml')), false);
  assert.ok(p.files.every(file => file.path.startsWith('openspec/')));
  assert.equal(fs.existsSync(abs('AGENTS.md')), false);
  assert.equal(fs.existsSync(abs('.git/specdesk-audit.jsonl')), false);
  assert.equal(fs.existsSync(abs('.claude')),false);
  assert.equal(fs.existsSync(abs('.agents')),false);
  assert.deepEqual(op('architecture.list'),[]);
  assert.deepEqual(op('adr.list'),[]);
  const status=op('project.init.status');
  const target = 'openspec/specdesk/architecture/overview.md';
  assert.ok(read('openspec/specdesk/config.yaml').includes('architectureOverview: ' + target));
  assert.equal(fs.existsSync(abs(target)), false);
  assert.equal(op('architecture.prompt').scenario, 'create');
  assert.ok(op('architecture.prompt').copyText.includes(target));
  assert.ok(status.prompt.includes('openspec/specdesk/settings/skills.yaml'));
  assert.equal(status.rules,'missing');assert.equal(status.governanceReady,true);assert.equal(status.openSpecReady,true);
  assert.deepEqual(preview().files,[]);
  const snapshot='openspec/specdesk/architecture/0.1.0.md';
  write(snapshot,'# Baseline');
  const args={id:'add-demo',title:'Demo'};
  op('change.new',args,'apply',op('change.new',args).token);
  write('openspec/changes/add-demo/tasks.md','- [x] Done\n');
  write('openspec/changes/add-demo/specs/demo/spec.md','## ADDED Requirements\n\n### Requirement: Demo\nThe service SHALL work.\n\n#### Scenario: Example\n- **WHEN** enabled\n- **THEN** it works\n');
  op('change.archive',args,'apply',op('change.archive',args).token);
  assert.equal(read(snapshot),'# Baseline');
  assert.deepEqual(op('architecture.list'),[snapshot]);
});

test('先保存启动提示词再接入项目，保护其他未登记内容',t=>{
  const {op,apply,read} = fixture(t);
  const initial = op('prompt.get',{scenario:'startup'});
  const args = {scenario:'startup',mode:'save',baseVersion:initial.version,prompt:'请列出计划'};
  op('prompt.configure',args,'apply',op('prompt.configure',args).token);
  const saved = read(initial.path);
  assert.equal(op('project.init.status').layout,'default');
  apply();
  assert.equal(read(initial.path),saved);
  assert.match(op('project.init.status').prompt,/请列出计划/);
  const other = fixture(t);
  other.write(initial.path,saved);
  other.write('openspec/specdesk/settings/other.yaml','{}');
  assert.equal(other.op('project.init.status').layout,'occupied');
});

test('已有规则、旧路径、跨仓库和过期确认',t=>{
  const {write,preview,apply,read,abs}=fixture(t), other=fixture(t);
  const old='# Team policy\r\n- Put architecture at docs/architecture/.\r\n';
  write('docs/architecture/old.md','# Old');write('AGENTS.md',old);
  const p=preview();
  assert.equal(p.scope.paths.architectureDir,'docs/architecture');
  assert.throws(()=>other.apply({},p.token),{code:'STALE_PREVIEW'});
  write('AGENTS.md',old+'Updated\r\n');
  assert.throws(()=>apply({},p.token),{code:'STALE_PREVIEW'});
  assert.equal(fs.existsSync(abs('openspec/specdesk/config.yaml')),false);
  apply();
  assert.equal(read('AGENTS.md'), old+'Updated\r\n');
  assert.equal(fs.existsSync(abs('docs/adr')), false);
  assert.equal(read('docs/architecture/old.md'),'# Old');
  assert.deepEqual(fs.readdirSync(abs('openspec/specdesk')), ['config.yaml']);
});

test('自定义配置不改写，冲突段不覆盖，选装只新增目标工具文件',t=>{
  const {write,preview,apply,read,abs,op}=fixture(t);
  const config='docsDir: governance\narchitectureDir: governance/architecture\nadrDir: governance/adr\nstandardsDir: governance/standards\n';
  const malformed='# Rules\n<!-- specdesk:governance:start -->\n';
  write('openspec/specdesk/config.yaml',config);write('AGENTS.md',malformed);
  write('.claude/commands/opsx/propose.md','# User authored');
  assert.equal(op('project.init.status').rules,'review');
  const args={tools:['claude']};
  const plan=preview(args);
  assert.ok(plan.scope.notes.some(n=>n.includes('保留已存在')));
  const guide=plan.files.find(f=>f.path==='.claude/skills/openspec-propose/SKILL.md').content;
  assert.match(guide,/specdesk openspec list/);
  assert.match(guide,/specdesk openspec new change/);
  assert.match(guide,/specdesk op --list/);
  assert.doesNotMatch(guide,/specdesk change /);
  apply(args,plan.token);
  assert.equal(read('openspec/specdesk/config.yaml'),config);assert.equal(read('AGENTS.md'),malformed);
  assert.equal(read('.claude/commands/opsx/propose.md'),'# User authored');
  assert.equal(fs.existsSync(abs('.agents')),false);
  assert.equal(fs.existsSync(abs('governance')),false);
  assert.deepEqual(op('project.init.status').toolStatus,{agents:'missing',claude:'present',codex:'missing'});
  assert.deepEqual(preview(args).files,[]);
  const shared = preview({tools:['agents']});
  assert.ok(shared.files.every(file => file.path.startsWith('.agents/skills/')));
  assert.equal(shared.files.find(file => file.path.endsWith('/.openspec-target')).content.trim(), 'agents');
  assert.throws(() => preview({tools:['agents','codex']}), {code:'INVALID_INPUT'});
  const codex=preview({tools:['codex']});
  assert.ok(codex.files.some(f=>f.path==='.agents/skills/.openspec-target'));
  assert.ok(codex.files.every(f=>f.path.startsWith('.agents/')));
});

test('拒绝符号链接；仅有治理目录不代表初始化完成',t=>{
  const {abs,op,preview}=fixture(t), other=fixture(t);
  fs.mkdirSync(abs('openspec/specdesk'),{recursive:true});
  assert.equal(op('project.init.status').openSpecReady,false);
  assert.throws(()=>preview(),{code:'ALREADY_EXISTS'});
  fs.symlinkSync(other.abs('missing'),abs('AGENTS.md'));
  assert.throws(()=>preview(),{code:'INVALID_PATH'});
  assert.equal(fs.existsSync(other.abs('missing')),false);
});

test('CLI 可在 PATH 不含全局 OpenSpec 的环境预览与确认',t=>{
  const {root,abs}=fixture(t);
  const call=(...args)=>{
    const result=spawnSync(process.execPath,[cli,'--repo',root,'--json',...args],{encoding:'utf8',env:{...process.env,PATH:'/usr/bin:/bin'}});
    assert.equal(result.status,0,result.stdout+result.stderr);
    return JSON.parse(result.stdout).data;
  };
  const p=call('init','--skip-rules');
  assert.ok(p.files.some(x=>x.path==='openspec/config.yaml'));
  call('init','--skip-rules','--yes','--confirm',p.token);
  assert.equal(fs.existsSync(abs('AGENTS.md')),false);
  assert.equal(execute(root,'project.init.status').openSpecReady,true);
  const rules = call('init', '--rules');
  assert.deepEqual(rules.files.map(file => file.path), ['AGENTS.md']);
  call('init', '--rules', '--yes', '--confirm', rules.token);
  assert.equal(execute(root,'project.init.status').rules, 'installed');
});

const prompt='确认初始化？[y/N]';
const ptySupported=['darwin','linux'].includes(process.platform);
function terminalInit(t,root,...args){
  const {spawn}=createRequire(import.meta.url)('node-pty');
  const tty=spawn(process.execPath,[cli,'--repo',root,'init',...args],{cols:120,rows:24,cwd:root,env:process.env});
  let output='', done=false, notify;
  const choices = ['AGENTS.md 协作规则', '共享 Skill（.agents/skills/）', '专用命令和 Skill（.claude/）'];
  const answers = [];
  tty.onData(data => {
    output += data;
    if (choices.length && output.includes(choices[0] + '？[y/N]')) {
      choices.shift();
      tty.write((answers.shift() ?? '') + '\r');
    }
    if (output.includes(prompt)) notify?.();
  });
  const exited=new Promise(resolve=>tty.onExit(({exitCode,signal})=>{done=true;notify?.();resolve({exitCode,signal});}));
  t.after(()=>{if(!done)tty.kill();});
  return {
    output:()=>output, exited, answers,
    async answer(input,beforeAnswer){
      await new Promise(resolve=>{notify=resolve;if(done||output.includes(prompt))resolve();});
      assert.ok(output.includes(prompt),output);
      assert.match(output,/尚未写入文件/);
      beforeAnswer?.();
      tty.write(input);
      return exited;
    }
  };
}

test('交互初始化先展示预览，确认后写入；再次运行无需确认',{skip:!ptySupported,timeout:15000},async t=>{
  const {root,abs}=fixture(t);
  const first=terminalInit(t,root);
  const result=await first.answer(' YES \r',()=>assert.equal(fs.existsSync(abs('openspec')),false));
  assert.equal(result.exitCode,0,first.output());
  assert.match(first.output(),/初始化完成/);
  assert.equal(fs.existsSync(abs('openspec/config.yaml')),true);
  assert.deepEqual(fs.readdirSync(root).sort(), ['.git', 'openspec']);
  const second=terminalInit(t,root);
  assert.equal((await second.exited).exitCode,0,second.output());
  assert.match(second.output(),/没有待写入的文件/);
  assert.equal(second.output().includes(prompt),false);
});

test('交互选装规则和共享 Skill，跳过专用指令', {skip:!ptySupported,timeout:15000}, async t => {
  const {root,abs} = fixture(t);
  const terminal = terminalInit(t,root);
  terminal.answers.push('y', 'yes', 'n');
  const result = await terminal.answer('y\r', () => {
    assert.deepEqual(fs.readdirSync(root), ['.git']);
  });
  assert.equal(result.exitCode, 0, terminal.output());
  assert.ok(fs.existsSync(abs('AGENTS.md')));
  assert.ok(fs.existsSync(abs('.agents/skills/.openspec-target')));
  assert.equal(fs.existsSync(abs('.claude')), false);
});

test('init 补齐缺失治理目录，不修改已存在的文档',t=>{
  const {root,abs,apply,write,read}=fixture(t);
  apply();
  const adr='openspec/specdesk/adr';
  const architecture='openspec/specdesk/architecture/current.md';
  write(architecture,'# Existing architecture\n');
  fs.unlinkSync(abs(`${adr}/.gitkeep`));
  fs.rmdirSync(abs(adr));
  const call=(...args)=>spawnSync(process.execPath,[cli,'--repo',root,'init','--json',...args],{encoding:'utf8',timeout:10000});
  const preview=call('--dry-run');
  assert.equal(preview.status,0,preview.stderr);
  const plan=JSON.parse(preview.stdout).data;
  assert.deepEqual(plan.files.map(f=>f.path),[`${adr}/.gitkeep`]);
  assert.equal(fs.existsSync(abs(adr)),false);
  const confirmed=call('--yes','--confirm',plan.token);
  assert.equal(confirmed.status,0,confirmed.stderr);
  assert.equal(fs.existsSync(abs(`${adr}/.gitkeep`)),true);
  assert.equal(read(architecture),'# Existing architecture\n');
});

test('交互初始化的默认、否决、EOF 和 Ctrl+C 都不写入',{skip:!ptySupported,timeout:20000},async t=>{
  const {root,abs}=fixture(t);
  for(const input of ['\r','no\r','\x04','\x03']){
    const terminal=terminalInit(t,root);
    assert.equal((await terminal.answer(input)).exitCode,0,terminal.output());
    assert.match(terminal.output(),/已取消初始化/);
    assert.equal(fs.existsSync(abs('openspec')),false);
    assert.equal(fs.existsSync(abs('AGENTS.md')),false);
  }
});

test('交互批准仍以展示的预览令牌为准',{skip:!ptySupported,timeout:15000},async t=>{
  const {root,write,read,abs}=fixture(t);
  const terminal=terminalInit(t,root);
  const result=await terminal.answer('y\r',()=>write('AGENTS.md','# Added during confirmation\n'));
  assert.equal(result.exitCode,1,terminal.output());
  assert.match(terminal.output(),/STALE_PREVIEW/);
  assert.equal(read('AGENTS.md'),'# Added during confirmation\n');
  assert.equal(fs.existsSync(abs('openspec')),false);
});

test('终端内显式预览不询问',{skip:!ptySupported,timeout:15000},async t=>{
  const {root,abs}=fixture(t);
  for(const args of [['--dry-run'],['--json'],['--confirm','unused']]){
    const terminal=terminalInit(t,root,...args);
    assert.equal((await terminal.exited).exitCode,0,terminal.output());
    assert.equal(terminal.output().includes(prompt),false);
    if(args.includes('--json')) assert.ok(JSON.parse(terminal.output()).data.token);
    assert.equal(fs.existsSync(abs('openspec')),false);
  }
});

test('管道里的 yes 不会批准项目初始化，脚本仅传 --yes 仍被拒绝',t=>{
  const {root,abs}=fixture(t);
  const call=(...args)=>spawnSync(process.execPath,[cli,'--repo',root,'init',...args],{encoding:'utf8',input:'yes\n',timeout:10000});
  const preview=call();
  assert.equal(preview.status,0,preview.stderr);
  assert.match(preview.stdout,/仅预览，未写入文件/);
  assert.equal(preview.stdout.includes(prompt),false);
  const denied=call('--yes');
  assert.equal(denied.status,1,denied.stderr);
  assert.match(denied.stderr,/INVALID_INPUT.*--yes --confirm <token>/);
  assert.equal(fs.existsSync(abs('openspec')),false);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { execute } from '../src/core.mjs';
import { run } from '../src/repository.mjs';

const base='openspec/specdesk', config=`${base}/settings/skills.yaml`;
const source=(name='guide')=>`---\nname: ${name}\ndescription: Useful guide\n---\n\n# Guide\n`;
function fixture(t){
  const tmp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-skills-'))), root=path.join(tmp,'repo');fs.mkdirSync(root);
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));run(root,'git',['init','-q']);
  const abs=p=>path.join(root,p), write=(p,s)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s);};
  const op=(...a)=>execute(root,...a), apply=(key,args,token=op(key,args).token)=>op(key,args,'apply',token);
  return {tmp,root,abs,write,op,apply};
}

test('项目 Skill 直接读仓库，启停仅改配置，编辑拒绝过期正文',t=>{
  const {abs,write,op,apply}=fixture(t), id='guide', p=`${base}/skills/${id}/SKILL.md`;
  write(abs('AGENTS.md'),'# fixed guide');
  const args={id,description:'Useful guide'}, plan=op('skill.create',args);
  assert.equal(fs.existsSync(abs(p)),false);assert.equal(plan.bundle,undefined);
  apply('skill.create',args,plan.token);
  assert.equal(op('skill.list').skills[0].status,'disabled');
  assert.equal(fs.existsSync(abs(config)),false);
  assert.throws(()=>op('skill.configure',{id,enabled:true}),{code:'INVALID_INPUT'});
  apply('skill.configure',{id,enabled:true,when:'修改相关代码时'});
  const original=fs.readFileSync(abs(config),'utf8'), file=op('skill.file',{id}), edit={id,version:file.version,content:source()+'New text'};
  const preview=op('skill.edit',edit);write(abs(p),source()+'Externally changed');
  assert.throws(()=>apply('skill.edit',edit,preview.token),{code:'STALE_PREVIEW'});
  write(abs(`${base}/skills/second/SKILL.md`),source('second'));
  const records=op('skill.list').skills;
  assert.deepEqual(records.map(r=>r.status),['enabled','disabled']);
  assert.match(op('skill.file',{id}).content,/Externally changed/);
  assert.equal(fs.readFileSync(abs(config),'utf8'),original);
  assert.equal(op('doc.index').paths.includes(p),false);
  assert.throws(()=>op('skill.file',{id,file:'../outside.md'}),{code:'INVALID_PATH'});
  fs.unlinkSync(abs(p));assert.equal(op('skill.list').skills[0].status,'broken');
  apply('skill.configure',{id,enabled:false});assert.equal(fs.readFileSync(abs('AGENTS.md'),'utf8'),'# fixed guide');
});

test('通用提示词可单独定制，项目设置不保存来源路径和诊断', t => {
  const {tmp,abs,write,op,apply} = fixture(t);
  const directory = path.join(tmp,'source');
  write(path.join(directory,'SKILL.md'),source('example'));
  write(abs(base + '/skills/broken/SKILL.md'), '# Missing frontmatter');
  const get = scenario => op('prompt.get',{scenario});
  for (const scenario of ['startup','skillCreate','skillRepair','skillAdd','create','organize','repair','maintain']) {
    const {copyText,custom} = get(scenario);
    assert.equal(custom,false);
    assert.match(copyText,/无法读取仓库/);
    assert.match(copyText,/无法写入/);
    assert.ok(!copyText.includes(tmp));
  }
  assert.throws(()=>get('__proto__'),{code:'INVALID_INPUT'});
  const save = scenario => ({scenario,mode:'save',baseVersion:get(scenario).version,prompt:'项目约定 ' + scenario});
  const startup = save('startup');
  const preview = op('prompt.configure',startup);
  assert.equal(fs.existsSync(abs(get('startup').path)),false);
  apply('prompt.configure',save('skillAdd'));
  assert.throws(()=>apply('prompt.configure',startup,preview.token),{code:'STALE_PREVIEW'});
  apply('prompt.configure',save('startup'));
  assert.match(op('project.init.status').prompt,/项目约定 startup/);
  const added = op('skill.addPrompt',{directory,paths:['.']});
  assert.ok(added.prompt.includes(directory));
  assert.match(added.prompt,/项目约定 skillAdd/);
  apply('prompt.configure',save('skillRepair'));
  const repair = op('prompt.get',{scenario:'skillRepair',id:'broken'});
  assert.match(repair.copyText,/项目约定 skillRepair/);
  assert.ok(repair.copyText.includes('broken/SKILL.md'));
  const stored = fs.readFileSync(abs(repair.path),'utf8');
  assert.ok(!stored.includes(directory) && !stored.includes('broken/SKILL.md'));
  apply('prompt.configure',{scenario:'skillRepair',baseVersion:repair.version,mode:'reset'});
  assert.equal(get('skillRepair').custom,false);
  assert.equal(get('startup').custom,true);
  assert.equal(get('skillAdd').custom,true);
});

test('勾选候选生成添加提示词，只读且说明隐藏项、目标和冲突',t=>{
  const {tmp,abs,write,op,apply}=fixture(t), directory=path.join(tmp,'source');
  write(path.join(directory,'SKILL.md'),source('copied'));
  write(path.join(directory,'spec','rule.md'),'# Rule');
  write(path.join(directory,'.DS_Store'),Buffer.from([0,1]));
  write(path.join(directory,'.local-tool','config.local.json'),'{}');
  const args={directory,paths:['.']}, result=op('skill.addPrompt',args);
  assert.ok(result.prompt.includes(directory));
  assert.ok(result.prompt.includes(`${base}/skills/copied`));
  assert.ok(result.prompt.includes(`${base}/settings/skills.yaml`));
  assert.match(result.prompt,/\.DS_Store/);assert.match(result.prompt,/本机工具配置/);
  assert.ok(!result.prompt.includes('.local-tool'));
  assert.match(result.prompt,/不要覆盖/);assert.match(result.prompt,/刷新/);
  assert.equal(fs.existsSync(abs(`${base}/skills/copied`)),false);
  assert.equal(fs.existsSync(abs(config)),false);
  assert.equal(op('skill.list').skills.length,0);
  assert.throws(()=>op('skill.addPrompt',{directory,paths:[]}),{code:'INVALID_INPUT'});
  assert.throws(()=>op('skill.addPrompt',{directory,paths:['missing']}),{code:'NOT_FOUND'});
  assert.throws(()=>op('skill.import',{directory,id:'copied'}),{code:'INVALID_INPUT'});
  apply('skill.create',{id:'copied',description:'existing'});
  const before=fs.readFileSync(abs(`${base}/skills/copied/SKILL.md`),'utf8');
  const conflict=op('skill.addPrompt',args).prompt;
  assert.match(conflict,/建议 ID copied 已存在/);
  assert.match(conflict,/先向我确认/);
  assert.equal(fs.readFileSync(abs(`${base}/skills/copied/SKILL.md`),'utf8'),before);
});

test('扫描合集识别包根和重复 ID，不跟随符号链接，外部写入后列表可见',t=>{
  const {tmp,abs,write,op,apply}=fixture(t), directory=path.join(tmp,'collection');
  write(path.join(directory,'group','folder','SKILL.md'),source('named'));
  write(path.join(directory,'fallback','SKILL.md'),'# Repair');
  write(path.join(directory,'fallback','attachment.bin'),Buffer.from([0,255]));
  write(path.join(directory,'same','a','SKILL.md'),source('same'));
  write(path.join(directory,'same','b','SKILL.md'),source('same'));
  fs.symlinkSync(path.join(directory,'fallback'),path.join(directory,'alias'));
  apply('skill.create',{id:'named',description:'existing'});
  const result=op('skill.scan',{directory});
  assert.deepEqual(result.candidates.map(({path,id,conflict})=>[path,id,conflict]),[['fallback','fallback',false],['group/folder','named',true],['same/a','same',false],['same/b','same',false]]);
  assert.equal(op('skill.list').skills.length,1);
  assert.equal(op('skill.scan',{directory:path.join(directory,'fallback')}).candidates[0].path,'.');
  const prompt=op('skill.addPrompt',{directory,paths:['fallback','group/folder','same/a','same/b']}).prompt;
  assert.match(prompt,/建议 ID named 已存在/);
  assert.match(prompt,/建议 ID same 与其他所选包重复/);
  assert.equal(fs.existsSync(abs(`${base}/skills/fallback`)),false);
  fs.mkdirSync(abs(`${base}/skills/fallback`),{recursive:true});
  fs.copyFileSync(path.join(directory,'fallback','SKILL.md'),abs(`${base}/skills/fallback/SKILL.md`));
  fs.copyFileSync(path.join(directory,'fallback','attachment.bin'),abs(`${base}/skills/fallback/attachment.bin`));
  assert.deepEqual(fs.readFileSync(abs(`${base}/skills/fallback/attachment.bin`)),Buffer.from([0,255]));
  assert.equal(op('skill.list').skills.find(row=>row.id==='fallback').status,'repair');
  assert.equal(fs.readFileSync(path.join(directory,'fallback','SKILL.md'),'utf8'),'# Repair');
});

test('终端仅预览 Skill 操作，初始化不创建旧目录或安装预置指南',t=>{
  const {root,abs,op,apply}=fixture(t), request={op:'skill.create',args:{id:'guide',description:'Use it'}};
  const result=spawnSync(process.execPath,['bin/specdesk','--repo',root,'ui','--skill-plan'],{input:JSON.stringify(request),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).data.token,op(request.op,request.args).token);
  const plan=op('project.init');assert.ok(!plan.files.some(f=>f.path.includes('/standards/')||f.path.endsWith('/SKILL.md')));
  apply('project.init',{skipRules:false});assert.match(fs.readFileSync(abs('AGENTS.md'),'utf8'),/settings\/skills.yaml/);
  assert.equal(op('skill.list').skills.length,0);
});

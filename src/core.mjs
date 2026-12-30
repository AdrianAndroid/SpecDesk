import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createTwoFilesPatch } from 'diff';
import yaml from 'yaml';
import { architecturePrompt } from './architecture-prompt.mjs';
import { projectSkills, readSkillText, skillAddPrompt, skillFile, skillPlan, scanSkills, writeSkillBundle } from './project-skills.mjs';
import { architectureWorkspace, settingsDir, skillsDir, text } from './repository.mjs';
import { createPublication } from './publication.mjs';
import { initDisk, projectPlan, projectStatus } from './project-init.mjs';
import { runOpenSpec } from './openspec.mjs';
import { discussions, stageEvidence } from './discussions.mjs';
import { adrs, adrStatuses, allowed, architectureFiles, changeId, changes, checkDoc, defaultScanRoot, defaults, disk, document, documentIndex, fail, gitStatus, readDoc, run, scanDirectory, scanPath, standardFiles, validDocumentLimit, versions, walk, workspace } from './repository.mjs';

const hash = x => createHash('sha256').update(x).digest('hex');
const ensure = (test, code, message) => { if (!test) fail(code, message); };
const label = (value, field, max = 200) => {
  ensure(typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f]/.test(value), 'INVALID_INPUT', `${field} 必须为非空单行文本`);
  return value.trim();
};
const meta = (data, content) => `---\n${yaml.stringify(data)}---\n\n${content}`;
const known = (rows, id) => rows.find(c => c.id === id || c.directory === id) || fail('NOT_FOUND', `未找到 ${id}`);
export const actions = ['project.init','skill.create','skill.edit','skill.configure','doc.scan.configure','architecture.prompt.configure','change.new','change.archive','adr.new','adr.status','git.commit','git.push','standards.validate','skeleton.create','ai.apply'];
export const webOperations = [
  'overview','project.init.status','change.list','version','architecture.workspace','doc.index','git.status','git.diff','plugin.list','ai.sessions.list',
  'doc.show','change.evidence','doc.check','project.init','skeleton.create','change.new','change.archive','git.commit','git.push','standards.validate','ai.apply','change.validate','open','ai.summarize-diff',
  'skill.list','skill.file','skill.scan','skill.addPrompt','skill.edit','skill.configure','architecture.prompt','architecture.prompt.configure','doc.scan.configure'
];
const slots = ['overview.widget','change.detail.panel','adr.detail.panel','standards.detail.panel','architecture.detail.panel','command.palette.action'];
export const adapterContract = { protocol: 1, request: ['action','context','instruction'], response: ['files','validation','summary','sessionId'], transports: ['cli','http','mcp'], slots };
const lintEntries = w => Array.isArray(w.config.lint) ? w.config.lint : [];
function plugins(w) {
  return { contract: adapterContract, plugins: Object.entries(w.config.plugins || {}).filter(([, p]) => p && ['cli','http','mcp'].includes(p.kind)).map(([id, p]) => ({ id, name: p.name || id, version: p.version || null, kind: p.kind, enabled: p.enabled === true, capabilities: Array.isArray(p.capabilities) ? p.capabilities.filter(v => typeof v === 'string') : [], status: p.enabled === true ? 'configured' : 'disabled' })) };
}
function gitDiff(w, args = []) { return run(w.root, 'git', ['diff','--no-ext-diff','--no-textconv', ...args, '--']).stdout; }
function audit(w, op, result, code = null) {
  const gitPath = run(w.root, 'git', ['rev-parse','--path-format=absolute','--git-path','specdesk-audit.jsonl']).stdout;
  fs.appendFileSync(gitPath, `${JSON.stringify({ at: new Date().toISOString(), op, result, code })}\n`, { flag: fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_APPEND | fs.constants.O_NOFOLLOW, mode: 0o600 });
}
function filePreview(w, p, content, previous = null, resolve = disk) {
  const abs = resolve(w.root, p, { missing: true });
  if (previous === null && fs.lstatSync(abs,{throwIfNoEntry:false})) fail('ALREADY_EXISTS', `${p} 已存在`);
  return { path: p, previous, content, diff: createTwoFilesPatch(previous === null ? '/dev/null' : `a/${p}`, `b/${p}`, previous ?? '', content) };
}
function scanPlan(w, a) {
  const {directories,limit} = w.documentScan;
  const next = {directories:[...directories],limit};
  if (a.mode === 'limit') {
    ensure(validDocumentLimit(a.limit),'INVALID_INPUT','扫描文档上限必须是正整数');
    ensure(a.limit!==limit,'NO_CHANGES','扫描文档上限未改变');
    next.limit = a.limit;
  } else if (a.mode === 'add' || a.mode === 'remove') {
    const p = scanPath(a.path);
    ensure(p!==defaultScanRoot(w),'INVALID_INPUT','默认扫描目录不可添加或移除');
    if (a.mode === 'add') {
      ensure(!directories.includes(p),'ALREADY_EXISTS','目录已在扫描列表中');
      ensure(scanDirectory(w,p)==='available','INVALID_PATH','请选择仓库内存在的真实目录，且不属于专属栏目');
      next.directories.push(p);
    } else {
      ensure(directories.includes(p),'NOT_FOUND','目录不在自定义扫描列表中');
      next.directories = directories.filter(dir=>dir!==p);
    }
  } else fail('INVALID_INPUT','未知扫描设置操作');
  const filename = 'specdesk.config.yml';
  const file = disk(w.root,filename,{missing:true});
  const previous = fs.lstatSync(file,{throwIfNoEntry:false}) ? readDoc(w,filename) : null;
  const config = yaml.parseDocument(previous ?? '{}');
  if (config.contents == null || config.toJSON() == null) config.contents = config.createNode({});
  if (a.mode === 'limit') config.setIn(['documentScan','limit'],next.limit);
  else if (a.mode === 'add') {
    const list = config.getIn(['documentScan','directories'],true);
    if (yaml.isSeq(list)) list.add(next.directories.at(-1));
    else config.setIn(['documentScan','directories'],next.directories);
  } else config.deleteIn(['documentScan','directories',directories.indexOf(scanPath(a.path))]);
  const before = documentIndex(w,{legacy:false}), after = documentIndex({...w,documentScan:next},{legacy:false});
  const oldPaths = new Set(before.paths), newPaths = new Set(after.paths);
  const index = { oldLimit:limit, newLimit:next.limit, added:after.paths.filter(p=>!oldPaths.has(p)), removed:before.paths.filter(p=>!newPaths.has(p)), truncated:after.truncated, partial:before.partial||after.partial };
  return { index, files:[filePreview(w,filename,config.toString(),previous)], inputs:{before,after} };
}
function promptSettings(w) {
  const filename=`${settingsDir(w)}/prompts.yaml`;
  const file=disk(w.root,filename,{missing:true});
  const stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(stat && (!stat.isFile() || stat.size>65536)) fail('INVALID_CONFIG','提示词配置必须是 64 KiB 以内的普通 YAML 文件');
  const previous=stat?text(w.root,filename):null;
  const yamlDoc=yaml.parseDocument(previous??'{}');
  ensure(!yamlDoc.errors.length && (yamlDoc.contents==null || yaml.isMap(yamlDoc.contents)),'INVALID_CONFIG','提示词配置必须是 YAML 对象');
  const entry=yamlDoc.get('architecture',true);
  ensure(entry===undefined || (yaml.isScalar(entry) && typeof entry.value==='string' && entry.value.trim() && entry.value.length<=12000),'INVALID_CONFIG','architecture 提示词必须是 12000 字符以内的非空文本');
  return {filename,previous,yamlDoc,data:{path:filename,version:hash(JSON.stringify([filename,previous])),custom:entry!==undefined,prompt:entry?.value??architecturePrompt}};
}
function promptPlan(w,a){
  const {filename,previous,yamlDoc,data}=promptSettings(w);
  ensure(a.baseVersion===data.version,'STALE_PREVIEW','提示词配置已更改，请关闭后重新打开');
  if(a.mode==='reset'){
    ensure(data.custom,'NO_CHANGES','已使用默认提示词');
    yamlDoc.delete('architecture');
  }else if(a.mode==='save'){
    ensure(typeof a.prompt==='string' && a.prompt.trim() && a.prompt.length<=12000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(a.prompt),'INVALID_INPUT','提示词必须是 12000 字符以内的非空文本');
    if(!yamlDoc.contents) yamlDoc.contents=yamlDoc.createNode({});
    yamlDoc.set('architecture',a.prompt);
  }else fail('INVALID_INPUT','未知提示词设置操作');
  if(yamlDoc.contents) yamlDoc.contents.flow=false;
  const content=yamlDoc.toString();
  ensure(Buffer.byteLength(content)<=65536,'TOO_LARGE','提示词配置不能超过 64 KiB');
  return {files:[filePreview(w,filename,content,previous)]};
}
function makePlan(w, op, a) {
  const today = new Date().toISOString().slice(0,10);
  switch (op) {
    case 'project.init': return projectPlan(w,a,filePreview);
    case 'skill.create': case 'skill.edit': case 'skill.configure': return skillPlan(w,op,a,filePreview);
    case 'architecture.prompt.configure': return promptPlan(w,a);
    case 'doc.scan.configure': return scanPlan(w,a);
    case 'change.new': {
      const id = changeId(a.id), title = label(a.title,'标题'), base = `${w.config.openspecDir}/changes/${id}`;
      ensure(!fs.existsSync(disk(w.root,base,{ missing:true })), 'ALREADY_EXISTS', `${base} 已存在`);
      return { scope: base, files: [filePreview(w,`${base}/proposal.md`,meta({ title }, '# Why\n\n<!-- 描述背景和目标 -->\n\n## What Changes\n\n## Capabilities\n\n### New Capabilities\n\n### Modified Capabilities\n')),filePreview(w,`${base}/design.md`,'# Design\n\n<!-- 补充技术设计 -->\n'),filePreview(w,`${base}/tasks.md`,'## 1. Implementation\n\n- [ ] 1.1 补充实现任务\n')], scaffolding: { id, base, createdAt: '确认时记录实际创建时间' } };
    }
    case 'adr.new': {
      const id = changeId(a.id), title = label(a.title,'标题');
      return { files: [filePreview(w,`${w.config.adrDir}/${id}.md`,meta({ title, status:'proposed', date:today },`# ${title}\n\n## 背景\n\n## 决策\n\n## 后果\n`))] };
    }
    case 'adr.status': {
      const record = known(adrs(w),changeId(a.id));
      const allowedTransitions = { proposed:['accepted','deprecated'], accepted:['superseded','deprecated'], superseded:[], deprecated:[] };
      ensure(adrStatuses.includes(a.status) && allowedTransitions[record.status]?.includes(a.status), 'INVALID_INPUT', '不支持该 ADR 状态流转');
      const d = document(w,record.path);
      return { files:[filePreview(w,record.path,meta({ ...d.frontmatter, status:a.status },d.content),readDoc(w,record.path))] };
    }
    case 'skeleton.create': {
      ensure(Object.hasOwn(defaults,a.kind), 'INVALID_INPUT','未知目录类型');
      const p = `${w.config[a.kind]}/README.md`;
      ensure(!fs.existsSync(disk(w.root,w.config[a.kind],{ missing:true })), 'ALREADY_EXISTS','目录已存在');
      return { files:[filePreview(w,p,`# ${a.kind}\n`)] };
    }
    case 'change.archive': {
      const id = changeId(a.id);
      ensure(w.config.openspecDir === 'openspec','UNSUPPORTED','自定义 OpenSpec 根目录不支持通过内置命令归档');
      const c = known(changes(w).filter(c => c.state === 'active'),id);
      ensure(c.progress.total && c.progress.completed === c.progress.total,'VALIDATION_FAILED','归档前须完成所有任务');
      const validation = runOpenSpec(w.root,['validate',id,'--strict']);
      const specs = walk(w.root,'openspec/specs');
      const inputs = [...c.files,...specs].map(p => [p,hash(readDoc(w,p))]);
      return { command:['openspec','archive',id,'--yes','--json'], validation, scope:[c.directory,`openspec/changes/archive/${today}-${id}`, ...c.files.filter(p => p.startsWith(`${c.directory}/specs/`)).map(p => p.replace(`${c.directory}/`,'openspec/'))], inputs };
    }
    case 'standards.validate': {
      const entry = lintEntries(w).find(e => e?.name === a.name);
      ensure(entry,'NOT_FOUND','未找到 lint 配置');
      const argv = Array.isArray(entry.command) ? entry.command : typeof entry.command === 'string' ? entry.command.trim().split(/\s+/) : [];
      ensure(argv.length && argv.every(v => typeof v === 'string' && v && !/[\x00-\x1f]/.test(v)),'INVALID_CONFIG','lint command 必须是 argv 或无引号的空格分隔命令');
      return { command:argv, scope:'执行仓库声明的本地工具；仅在信任仓库与工具时确认' };
    }
    case 'git.commit': {
      const message = label(a.message,'提交信息',500), diff = gitDiff(w,['--cached','--binary']);
      ensure(diff,'NO_CHANGES','请先在 Git 中暂存要提交的文件');
      return { command:['git','commit','-m',message], diff, head:run(w.root,'git',['rev-parse','--verify','HEAD'],{ strict:false }).stdout };
    }
    case 'git.push': {
      const {branch,upstream,ahead,behind} = gitStatus(w);
      ensure(branch && upstream && !behind && ahead,'NO_CHANGES','当前分支必须已设置 upstream、未落后且有待推送提交');
      const remote = run(w.root,'git',['config','--get',`branch.${branch}.remote`]).stdout;
      const ref = run(w.root,'git',['config','--get',`branch.${branch}.merge`]).stdout;
      ensure(remote !== '.' && ref.startsWith('refs/heads/') && !ref.includes(':'),'INVALID_CONFIG','无有效推送目标');
      const target = run(w.root,'git',['remote','get-url','--push',remote]).stdout.replace(/^(https?:\/\/)[^/]*@/,'$1[redacted]@');
      const head = run(w.root,'git',['rev-parse','HEAD']).stdout;
      return { command:['git','push','--',remote,`${head}:${ref}`], target, ahead, upstream, commits:run(w.root,'git',['log','--oneline',`${upstream}..HEAD`]).stdout };
    }
    case 'ai.apply': {
      ensure(Array.isArray(a.files) && a.files.length > 0 && a.files.length <= 10,'INVALID_INPUT','需要 1–10 个变更文件');
      const seen = new Set();
      const files = a.files.map(entry => {
        const p = allowed(w,entry?.path);
        // OpenSpec changes require validation in an isolated workspace, not a direct overlay.
        const protectedDirs=[`${w.config.openspecDir}/specs`,`${w.config.openspecDir}/changes`,w.config.adrDir,w.config.architectureDir,settingsDir(w),skillsDir(w)];
        ensure(p.startsWith(`${w.config.docsDir}/`) && !protectedDirs.some(dir=>p.startsWith(`${dir}/`)) && /\.md$/i.test(p) && !seen.has(p),'INVALID_PATH','AI 写回仅支持普通 Markdown，不覆盖需求、规范、架构快照或 ADR');
        seen.add(p);
        const before = readDoc(w,p);
        ensure(hash(before) === entry.baseHash,'STALE_PREVIEW',`${p} 已改变`);
        ensure(typeof entry.content === 'string' && entry.content.length <= 150000 && entry.content !== before,'INVALID_INPUT','文档为空操作或超出限制');
        return filePreview(w,p,entry.content,before);
      });
      const temp = fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-validation-'));
      try {
        // Overlay reads changed files first, then the actual repository for unchanged links.
        const validationWorkspace = { ...w, root: temp };
        const paths = new Set(files.map(f => f.path));
        for (const f of files) {
          const dst = path.join(temp,f.path); fs.mkdirSync(path.dirname(dst),{recursive:true}); fs.writeFileSync(dst,f.content);
        }
        for (const f of files) {
          const d = document(validationWorkspace,f.path);
          for (const [p,asset] of [...d.links.filter(l => l.type === 'doc').map(l=>[l.target,false]),...d.assets.filter(a=>a.local).map(a=>[a.path,true])]) {
            if (paths.has(p)) continue;
            try { allowed(w,p,{asset}); const source=disk(w.root,p); if (!fs.statSync(source).isFile()) continue; const dst=path.join(temp,p); fs.mkdirSync(path.dirname(dst),{recursive:true}); if (asset) fs.closeSync(fs.openSync(dst,'a')); else fs.writeFileSync(dst,readDoc(w,p)); } catch { /* checkDoc reports the missing reference */ }
          }
        }
        const validation = files.map(f=>checkDoc(validationWorkspace,f.path));
        ensure(validation.every(r=>r.passed),'VALIDATION_FAILED',`草稿的文档校验未通过：${JSON.stringify(validation)}`);
        return { files, validation };
      } finally { fs.rmSync(temp,{recursive:true,force:true}); }
    }
    default: fail('INVALID_INPUT','未知操作');
  }
}
function writeFiles(w, files, resolve = disk, read = readDoc) {
  const completed = [];
  try {
    for (const {path:p,content,previous} of files) {
      const abs = resolve(w.root,p,{missing:true}); fs.mkdirSync(path.dirname(abs),{recursive:true});
      resolve(w.root,p,{missing:true});
      if (previous === null) fs.writeFileSync(abs,content,{ flag:'wx' });
      else {
        ensure(read(w,p) === previous,'STALE_PREVIEW',`${p} 已改变`);
        const temp = fs.mkdtempSync(path.join(path.dirname(abs),'.specdesk-'));
        try { const file=path.join(temp,'update'); fs.writeFileSync(file,content,{mode:fs.statSync(abs).mode & 0o777}); ensure(read(w,p) === previous,'STALE_PREVIEW',`${p} 已改变`); fs.renameSync(file,abs); }
        finally { fs.rmSync(temp,{recursive:true,force:true}); }
      }
      completed.push(p);
    }
  } catch (e) { if (!completed.length && resolve===disk) throw e; fail('PARTIAL_WRITE','操作未完整执行，请根据结果检查仓库',{ completed, remaining:files.slice(completed.length).map(f=>f.path), reason:e.message }); }
  return { written:completed, ...(completed.length?{next:'git status'}:{}) };
}
function perform(w, op, a, phase, confirmation) {
  const plan = makePlan(w,op,a), token = hash(JSON.stringify({ op, plan }));
  const publicPlan = { ...plan, files:plan.files?.map(({path,diff,content,previous})=>({path,diff,content,baseHash:previous===null?null:hash(previous)})), token, inputs:undefined,bundle:undefined };
  if (phase !== 'apply') return publicPlan;
  ensure(typeof confirmation === 'string' && confirmation === token,'STALE_PREVIEW','预览已过期，请重新预览并确认');
  const isGit = op.startsWith('git.');
  if (isGit) audit(w,op,'started');
  try {
    let output;
    if (plan.scaffolding) {
      // Use OpenSpec to create the canonical default-root metadata before our editable templates.
      if (w.config.openspecDir === 'openspec') runOpenSpec(w.root,['new','change',plan.scaffolding.id,'--json']);
      output = writeFiles(w,plan.files.map(f=>f.path===`${plan.scaffolding.base}/proposal.md`?{...f,content:f.content.replace(/^---\n/,`---\ncreatedAt: '${new Date().toISOString()}'\n`)}:f));
    } else if (plan.bundle) output = writeSkillBundle(w,plan);
    else if (op==='skill.edit'||op==='skill.configure') output = writeFiles(w,plan.files,disk,readSkillText);
    else if (op==='architecture.prompt.configure') output = writeFiles(w,plan.files,disk,(workspace,p)=>text(workspace.root,p));
    else if (plan.files) output = writeFiles(w,plan.files,op==='project.init'?initDisk:disk);
    else {
      const [command,...args] = plan.command;
      output = op==='change.archive'?runOpenSpec(w.root,args,{timeout:60000}):run(w.root,command,args,{strict:op!=='standards.validate',timeout:60000});
      if (op === 'standards.validate') {
        try { output.diagnostics = JSON.parse(output.stdout); } catch { output.diagnostics = null; }
        output.passed = output.exitCode === 0;
      }
    }
    if (isGit) {
      try { audit(w,op,'succeeded'); } catch (e) { output.auditWarning = e.message; }
    }
    return output;
  } catch (e) { if (isGit) { try { audit(w,op,'failed',e.code || 'INTERNAL'); } catch {} } throw e; }
}
function context(w, op, a) {
  const c = a.id ? known(changes(w),a.id) : null;
  const wanted = [...(c?.files || []),...walk(w.root,`${w.config.openspecDir}/specs`).filter(p=>Object.hasOwn(c?.metadata.versions || {},p.split('/').at(-2))),...adrs(w).filter(x=>c && (x.metadata.changeId === c.id || (Array.isArray(c.metadata.adrs) && c.metadata.adrs.includes(x.id)))).map(x=>x.path),...standardFiles(w).files.filter(p=>p.endsWith('.md')),...walk(w.root,w.config.architectureDir).filter(p=>c && Array.isArray(c.metadata.architecture) && c.metadata.architecture.includes(p))];
  let budget = 24000;
  const capture = raw => { const content = raw.slice(0,Math.min(6000,budget)); budget -= content.length; return { content, truncated:content.length<raw.length }; };
  const files = [...new Set(wanted)].slice(0,20).flatMap(p=> budget ? [{ path:p,...capture(readDoc(w,p)) }] : []);
  const git = gitStatus(w);
  return { protocol:1, action:op, status:'provider-not-configured', changeId:c?.id || null, topic:a.topic || null, instruction:String(a.instruction||'').slice(0,2000), files, git:{ branch:git.branch,recent:git.recent,diff:c ? capture(gitDiff(w,[])).content : capture(gitDiff(w)).content }, budget:{ maxCharacters:24000, estimatedTokens:6000 }, sessions:[] };
}
function githubRepository(root) {
  const remote = run(root,'git',['remote','get-url','origin'],{strict:false});
  if (remote.exitCode!==0) return null;
  const value = remote.stdout;
  const scp = /^(?:[\w.-]+@)?github\.com:(.+)$/i.exec(value);
  let pathname = scp?.[1];
  if (!scp) {
    try {
      const url = new URL(value);
      if (!['https:','ssh:'].includes(url.protocol)||url.hostname!=='github.com'||url.port) return null;
      pathname = url.pathname.slice(1);
    } catch { return null; }
  }
  const parts = /^([a-z0-9-]+)\/([a-z0-9_.-]+)\/?$/i.exec(pathname);
  if (!parts) return null;
  const repo = parts[2].replace(/\.git$/i,'');
  return repo && repo!=='.' && repo!=='..' ? `https://github.com/${parts[1]}/${repo}` : null;
}
export function execute(root, op, a = {}, phase, token) {
  ensure(a && typeof a === 'object' && !Array.isArray(a),'INVALID_INPUT','参数必须是对象');
  const w = workspace(root);
  if(op==='discussion.publish') return createPublication(w,a,phase,token);
  if(op==='discussion.edit') return discussions(w,{status:()=>null}).edit(a.id,{...a,phase,token});
  if (actions.includes(op)) return perform(w,op,a,phase,token);
  switch (op) {
    case 'overview': {
      const all = changes(w), dirs = Object.entries(defaults).map(([kind]) => { const p=w.config[kind]; return {kind,path:p,exists:fs.statSync(disk(w.root,p,{missing:true}),{throwIfNoEntry:false})?.isDirectory() || false}; });
      return { repository:path.basename(w.root), githubUrl:githubRepository(w.root), directories:dirs, versions:versions(w,all), activeChanges:all.filter(c=>c.state==='active'), adrCount:adrs(w).length, skillCount:(()=>{try{return projectSkills(w).skills.length;}catch{return null;}})(), git:gitStatus(w) };
    }
    case 'change.list': return changes(w);
    case 'change.show': return known(changes(w),a.id);
    case 'change.evidence': {
      const c=known(changes(w),a.id);
      const candidates=[...walk(w.root,`${w.config.openspecDir}/specs`),...walk(w.root,w.config.architectureDir),...walk(w.root,w.config.adrDir)];
      const capabilities=c.files.filter(p=>p.endsWith('/spec.md')&&p.includes('/specs/')).map(p=>p.split('/').at(-2));
      const related=candidates.filter(p=>capabilities.some(id=>p===`${w.config.openspecDir}/specs/${id}/spec.md`)||document(w,p).frontmatter.changeId===c.id);
      return {stages:stageEvidence(c),related};
    }
    case 'project.init.status': return projectStatus(w);
    case 'change.validate': return runOpenSpec(w.root,['validate',changeId(a.id),'--strict']);
    case 'version': return versions(w);
    case 'skill.list': return {...projectSkills(w),lint:standardFiles(w).lint};
    case 'skill.file': return skillFile(w,a);
    case 'skill.scan': return scanSkills(w,a);
    case 'skill.addPrompt': return skillAddPrompt(w,a);
    case 'adr.list': return adrs(w);
    case 'adr.show': return known(adrs(w),a.id);
    case 'architecture.list': return architectureFiles(w);
    case 'architecture.workspace': return architectureWorkspace(w);
    case 'architecture.prompt': return promptSettings(w).data;
    case 'doc.list': return documentIndex(w,{legacy:false}).paths;
    case 'doc.index': return documentIndex(w);
    case 'doc.show': return document(w,a.path);
    case 'doc.toc': return document(w,a.path).toc;
    case 'doc.check': return checkDoc(w,a.path);
    case 'git.status': return gitStatus(w);
    case 'git.diff': return { staged:gitDiff(w,['--cached']), working:gitDiff(w) };
    case 'plugin.list': return plugins(w);
    case 'ai.sessions.list': return { sessions:[], status:'provider-not-configured' };
    case 'ai.refine': case 'ai.review': case 'ai.draft-adr': case 'ai.summarize-diff': return context(w,op,a);
    case 'open': {
      const p = a.path === '.' ? w.root : disk(w.root, Object.values(defaults).some(k=>k===a.path) || Object.keys(defaults).some(k=>w.config[k]===a.path) ? a.path : allowed(w,a.path));
      if (process.platform === 'darwin') return run(w.root,'open',a.reveal && a.path!=='.' ? ['-R',p] : [p]);
      if (process.platform === 'linux') return run(w.root,'xdg-open',[a.reveal ? path.dirname(p) : p]);
      fail('UNSUPPORTED','当前平台请复制路径到文件管理器打开');
    }
    default: fail('INVALID_INPUT',`不支持命令 ${op}`);
  }
}

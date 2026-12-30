import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'yaml';
import { createHash } from 'node:crypto';
import { configFile, defaults, fail, run } from './repository.mjs';
import { openspecBin, openspecVersion, runOpenSpec } from './openspec.mjs';

const agents='AGENTS.md';
const begin='<!-- specdesk:governance:start -->', end='<!-- specdesk:governance:end -->';
const toolTargets = {
  agents: '共享 Skill（.agents/skills/）',
  claude: '专用命令和 Skill（.claude/）',
};
export const initTools = Object.keys(toolTargets);
const governance=['architectureDir','adrDir'];
const bundledPaths=['config.yaml','changes/archive/.gitkeep','specs/.gitkeep'];
const optionalPath=/^(?:\.claude\/commands\/opsx\/[a-z-]+\.md|\.(?:claude|agents)\/skills\/openspec-[a-z-]+\/SKILL\.md|\.agents\/skills\/\.openspec-target)$/;
const keepPath=/^(?:[^/]+\/)*\.gitkeep$/;
const workflows=['apply','archive','explore','propose','sync','update'];
function toolStatus(w,tool) {
  const skills=workflows.map(name=>`.${tool==='claude'?'claude':'agents'}/skills/openspec-${['apply','archive','update'].includes(name)?`${name}-change`:name==='sync'?'sync-specs':name}/SKILL.md`);
  const paths=tool==='claude'?[...skills,...workflows.map(name=>`.claude/commands/opsx/${name}.md`)]:[...skills,'.agents/skills/.openspec-target'];
  try {
    const count=paths.filter(p=>state(w,p).kind==='file').length;
    return count===paths.length?'present':count?'partial':'missing';
  } catch { return 'review'; }
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

// Dotfiles are allowed only for specific initializer artifacts, not user-selected paths.
export function initDisk(root,p) {
  if(!optionalPath.test(p)&&p.split('/').some(s=>s.startsWith('.')&&!(s==='.gitkeep'&&keepPath.test(p)&&p.endsWith('/.gitkeep')))) fail('INVALID_PATH','初始化文件路径不受支持');
  let abs=root;
  const parts=p.split('/');
  for(const [i,s] of parts.entries()){
    if(!s||s==='.'||s==='..'||/[\\:\x00-\x1f]/.test(s)) fail('INVALID_PATH','无效的初始化路径');
    abs=path.join(abs,s);
    const stat=fs.lstatSync(abs,{throwIfNoEntry:false});
    if(stat?.isSymbolicLink() || (stat&&i<parts.length-1&&!stat.isDirectory())) fail('INVALID_PATH',`初始化路径被占用或包含符号链接：${p}`);
  }
  return abs;
}
function state(w,p) {
  const file=initDisk(w.root,p), stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!stat)return {kind:'missing'};
  if(stat.isDirectory())return {kind:'directory'};
  if(!stat.isFile()||stat.size>2*1024*1024) return {kind:'blocked'};
  const bytes=fs.readFileSync(file), source=bytes.toString('utf8');
  return {kind:'file',source,hash:digest(bytes),lossless:bytes.equals(Buffer.from(source)),links:stat.nlink};
}
function containsOnlyPrompts(w, directory) {
  const settings = directory + '/settings';
  return state(w,settings).kind === 'directory'
    && state(w,settings + '/prompts.yaml').kind === 'file'
    && fs.readdirSync(initDisk(w.root,directory)).length === 1
    && fs.readdirSync(initDisk(w.root,settings)).length === 1;
}
function layout(w) {
  const existing=state(w,configFile);
  if(existing.kind!=='missing'&&existing.kind!=='file') fail('INVALID_PATH','SpecDesk 配置路径被占用');
  if(existing.kind==='file') return {config:w.config,layout:'configured'};
  if(governance.some(key=>state(w,defaults[key]).kind!=='missing'))return {config:w.config,layout:'legacy'};
  const docsDir='openspec/specdesk';
  const kind = state(w,docsDir).kind;
  if (kind !== 'missing' && !(kind === 'directory' && containsOnlyPrompts(w,docsDir))) {
    return {config:w.config,layout:'occupied'};
  }
  return {config:{...w.config,docsDir,architectureDir:`${docsDir}/architecture`,adrDir:`${docsDir}/adr`},layout:'default'};
}
function ruleBlock(config,nl) {
  return [begin,'## SpecDesk 项目治理','','- 若无法读取必要文件，先说明所需材料。若无法写入，提供可应用的补丁或完整文件内容，并注明尚未执行的步骤。',
    '- 重要变更先写 OpenSpec 提案、设计、规范与任务，再实现。',
    `- 需求变更写到 \`${config.openspecDir}/changes/\`，正式需求写到 \`${config.openspecDir}/specs/\`。`,
    `- 处理需求、规范、架构或开发任务前，若存在，查看 \`${config.openspecDir}/specdesk/settings/skills.yaml\`；只按仓库相对路径读取已启用且适用的 \`${config.openspecDir}/specdesk/skills/<skill-id>/SKILL.md\`，不按名称加载全局同名版本。`,
    `- 架构：\`${config.architectureDir}/\`；架构决策记录：\`${config.adrDir}/\`。`,
    '- 重要架构变化新增快照。除非用户明确授权，不修改、不删除、不重命名已有基线和历史快照。当前架构说明不是历史快照。',
    '- 正式版本按版本号留档，未发版的重要变化记录为里程碑，不虚构版本号。',
    '- 严格校验：`specdesk openspec validate <变更 ID> --strict`。', end].join(nl);
}
function ruleState(current,config) {
  if(current.kind==='missing')return 'missing';
  if(current.kind!=='file'||!current.lossless||current.links!==1)return 'review';
  const lines=current.source.split(/\r?\n/), start=lines.indexOf(begin), stop=lines.indexOf(end);
  if(start<0&&stop<0&&!/specdesk:governance:/.test(current.source)){
    // Known path disagreements are flagged; the preview must still be reviewed for semantic conflicts.
    const paths=new Set(current.source.toLowerCase().match(/[\w./-]+/g)?.map(p=>p.replace(/\/+$/,''))||[]);
    return governance.some(key=>[defaults[key],`openspec/docs/${defaults[key].split('/').at(-1)}`,`openspec/specdesk/${defaults[key].split('/').at(-1)}`].some(p=>p!==config[key].toLowerCase()&&paths.has(p)))?'review':'append';
  }
  return start>=0&&stop>start&&start===lines.lastIndexOf(begin)&&stop===lines.lastIndexOf(end)&&lines.slice(start,stop+1).join('\n')===ruleBlock(config,'\n')?'installed':'review';
}
export function projectStatus(w) {
  const {config,layout:mode}=layout(w), base=config.openspecDir;
  const git=run(w.root,'git',['rev-parse','--is-inside-work-tree'],{strict:false}).stdout==='true';
  let toolReady=false;
  try { toolReady=fs.statSync(openspecBin(),{throwIfNoEntry:false})?.isFile()===true; } catch { /* Show repair guidance without blocking reads. */ }
  return {root:w.root,git,layout:mode,paths:Object.fromEntries(Object.keys(defaults).map(k=>[k,config[k]])),
    openSpecReady:state(w,`${base}/config.yaml`).kind==='file'&&['specs','changes','changes/archive'].every(d=>state(w,`${base}/${d}`).kind==='directory'),
    toolReady,openSpecVersion:openspecVersion(),governanceReady:governance.every(key=>state(w,config[key]).kind==='directory'),
    rules:ruleState(state(w,agents),config),tools:initTools,toolTargets,toolStatus:Object.fromEntries([...initTools,'codex'].map(tool=>[tool,toolStatus(w,tool)])),
  };
}
function generated(tools) {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-init-'));
  try {
    runOpenSpec(temp,['init',temp,'--tools',tools.join(',')||'none','--profile','core','--no-copilot-cloud','--no-animation'],{env:{XDG_CONFIG_HOME:path.join(temp,'.config')}});
    const result=new Map();
    for(const relative of fs.readdirSync(temp,{recursive:true}).sort()) {
      const p=relative.split(path.sep).join('/');
      if(!bundledPaths.some(f=>p===`openspec/${f}`)&&!optionalPath.test(p))continue;
      // Keep the optional official workflows usable without a global OpenSpec binary.
      const source=fs.readFileSync(initDisk(temp,p),'utf8');
      const workflow=optionalPath.test(p)&&p.endsWith('.md');
      const guide='\n\n**SpecDesk 项目规则：** 遵循项目协作约定，按需阅读仓库根目录的 `AGENTS.md`（若存在）。无法执行命令时提供操作步骤并说明未执行的部分。创建变更用 `specdesk openspec new change <变更 ID>`，严格校验用 `specdesk openspec validate <变更 ID> --strict`。需要不开界面执行工作台操作时，用 `specdesk op --list` 查看操作，写入先预览并凭 token 确认。归档前须完成所有任务并经用户确认，可在 SpecDesk 工作台归档。历史架构快照只追加、不覆盖。\n';
      result.set(p,workflow?source.replace(/\bopenspec (?=(?:archive|context|instructions|list|new|schemas|show|status|update|validate)\b)/g,'specdesk openspec ')+guide:source);
    }
    if(bundledPaths.some(p=>!result.has(`openspec/${p}`)))fail('COMMAND_FAILED','OpenSpec 未生成预期项目文件');
    return result;
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
export function projectPlan(w,args,previewFile) {
  const status=projectStatus(w), {paths:config}=status;
  if(!status.git)fail('INVALID_INPUT','请先在目标目录初始化 Git 仓库');
  if(status.layout==='occupied')fail('ALREADY_EXISTS',`openspec/specdesk 已存在且未登记；请先在 ${configFile} 明确治理路径`);
  const {tools:requested=[],skipRules=true}=args;
  const supported = [...initTools, 'codex'];
  if(!Array.isArray(requested)||requested.some(t=>!supported.includes(t))||typeof skipRules!=='boolean')fail('INVALID_INPUT','无效的初始化选项');
  if (requested.includes('agents') && requested.includes('codex')) {
    fail('INVALID_INPUT', 'agents 和 codex 共用 .agents/skills/，请只选择一个目标');
  }
  const tools=supported.filter(t=>requested.includes(t)), files=[], notes=[], seen={}, dirs=[];
  const inspect=p=>{const item=state(w,p);seen[p]=item.hash||item.kind;return item;};
  function add(p,source,{optional=false}={}){
    const item=inspect(p);
    if(item.kind==='missing')files.push(previewFile(w,p,source,null,initDisk));
    else if(optional && item.source!==source)notes.push(`保留已存在的工具指令：${p}`);
    else if(item.kind!=='file')fail('INVALID_PATH',`目标不是普通文件：${p}`);
  }
  inspect(configFile);
  if (status.layout === 'default') {
    add(configFile, yaml.stringify({...config, architectureOverview: `${config.architectureDir}/overview.md`}));
  } else if (status.layout === 'legacy') add(configFile, yaml.stringify(config));
  if(status.layout==='legacy') notes.push('检测到旧治理目录，继续沿用原路径，不迁移。');
  for(const key of governance){
    const p=config[key], item=inspect(p);
    if (item.kind === 'missing' && !p.startsWith('openspec/')) {
      notes.push(`跳过 openspec/ 外的治理目录：${p}`);
      continue;
    }
    if(item.kind==='missing'){dirs.push(p);add(`${p}/.gitkeep`,'');}
    else if(item.kind!=='directory')fail('INVALID_PATH',`治理目录被占用：${p}`);
  }
  const current=inspect(agents);
  if(skipRules)notes.push('已跳过 AGENTS.md。');
  else if(status.rules==='review')notes.push('AGENTS.md 需要人工检查，已跳过，不覆盖。');
  else if(status.rules!=='installed'){
    const before=current.source??null, nl=before?.includes('\r\n')?'\r\n':'\n';
    const prefix=before?before+(before.endsWith(nl+nl)?'':before.endsWith(nl)?nl:nl+nl):'';
    files.push(previewFile(w,agents,`${prefix}${ruleBlock(config,nl)}${nl}`,before,initDisk));
    if(before)notes.push('仅追加独立规则区块；请检查现有规则是否冲突，可返回并跳过此项。');
  }
  if(!status.toolReady)notes.push('随附 OpenSpec 不可用，未初始化 OpenSpec 或安装指令；可先补齐其他内容。');
  else if(config.openspecDir!=='openspec')notes.push('保留自定义 OpenSpec 路径；官方初始化和工具指令仅支持默认路径，本次跳过。');
  else if(!status.openSpecReady||tools.length){
    for(const [p,source] of generated(tools)) {
      if(p.startsWith('openspec/')&&status.openSpecReady)continue;
      add(p,source,{optional:optionalPath.test(p)});
    }
  }
  return {scope:{repository:w.root,paths:config,tools,skipRules,dirs,notes},files,inputs:seen};
}

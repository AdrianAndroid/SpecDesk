import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import yaml from 'yaml';
import MarkdownIt from 'markdown-it';
import semver from 'semver';

export class DeskError extends Error {
  constructor(code, message, details) { super(message); this.code = code; this.details = details; }
}
export const fail = (code, message, details) => { throw new DeskError(code, message, details); };
export const success = data => ({ schemaVersion: 1, data });
export function failure(e) {
  return { schemaVersion: 1, error: { code: e instanceof DeskError ? e.code : 'INTERNAL', message: e instanceof DeskError ? e.message : 'SpecDesk 操作失败', ...(e.details ? { details: e.details } : {}) } };
}
export const defaults = { openspecDir: 'openspec', adrDir: 'docs/adr', architectureDir: 'docs/architecture', docsDir: 'docs' };
export function run(cwd, command, args, { strict = true, timeout = 20000, env = {} } = {}) {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, ...env, OPENSPEC_TELEMETRY: '0', GIT_TERMINAL_PROMPT: '0' } });
  const result = { command: [command, ...args], exitCode: r.status, stdout: (r.stdout || '').trimEnd(), stderr: (r.stderr || r.error?.message || '').trimEnd() };
  if (strict && (r.error || r.status !== 0)) fail(r.error?.code === 'ENOENT' ? 'TOOL_MISSING' : 'COMMAND_FAILED', `${command} 执行失败`, result);
  return result;
}
export function relative(input) {
  if (typeof input !== 'string' || !input || /[\\\x00-\x1f:]/u.test(input) || input.startsWith('/') || input.split('/').some(p => !p || p.startsWith('.'))) fail('INVALID_PATH', '仅允许仓库内的相对路径');
  return input;
}
export const inside = (p, dir) => p === dir || p.startsWith(`${dir}/`);
export function disk(root, rel, { missing = false } = {}) {
  const segments = relative(rel).split('/');
  let p = root;
  for (const segment of segments) {
    p = path.join(p, segment);
    try { if (fs.lstatSync(p).isSymbolicLink()) fail('INVALID_PATH', '不允许符号链接'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; if (!missing) fail('NOT_FOUND', `未找到 ${rel}`); }
  }
  return p;
}
export function text(root, rel) {
  const p = disk(root, rel);
  const s = fs.statSync(p);
  if (!s.isFile()) fail('INVALID_PATH', '不是普通文件');
  if (s.size > 2 * 1024 * 1024) fail('TOO_LARGE', '文件超过 2 MiB');
  return fs.readFileSync(p, 'utf8');
}
function configYaml(source) {
  try { return yaml.parse(source, { maxAliasCount: 0 }); } catch (e) { fail('INVALID_CONFIG', 'YAML 无法解析', e.message); }
}
export function workspace(directory) {
  let cwd;
  try { cwd = fs.realpathSync(directory); } catch { fail('NOT_FOUND', '仓库目录不存在'); }
  const root = run(cwd, 'git', ['rev-parse', '--show-toplevel'], { strict: false }).stdout || cwd;
  const filename = 'specdesk.config.yml';
  const custom = fs.existsSync(path.join(root, filename)) ? configYaml(text(root, filename)) : {};
  if (custom != null && (typeof custom !== 'object' || Array.isArray(custom))) fail('INVALID_CONFIG', '配置必须是 YAML 对象');
  const config = { ...defaults, lint: [], plugins: {}, ...custom };
  for (const key of Object.keys(defaults)) relative(config[key]);
  const scan = Object.hasOwn(config,'documentScan') ? config.documentScan : {};
  if (!scan || typeof scan !== 'object' || Array.isArray(scan)) fail('INVALID_CONFIG','documentScan 必须是 YAML 对象');
  const {directories = [], limit = 1000} = scan;
  if (!Array.isArray(directories) || !validDocumentLimit(limit)) fail('INVALID_CONFIG','扫描目录必须是列表，扫描上限必须是正整数');
  const roots = directories.map(scanPath);
  if (new Set([defaultScanRoot({root,config}),...roots]).size !== roots.length+1) fail('INVALID_CONFIG','扫描目录不能重复');
  return { root, config, documentScan:{directories:roots,limit} };
}
const reservedScanName = p => p === 'node_modules' || p === 'dist';
const canonical = (w,p) => path.relative(fs.realpathSync.native(w.root),fs.realpathSync.native(disk(w.root,p))).split(path.sep).join('/');
export const settingsDir = w => `${w.config.openspecDir}/specdesk/settings`;
export const skillsDir = w => `${w.config.openspecDir}/specdesk/skills`;
const scanExcluded = w => [...new Set([`${w.config.openspecDir}/changes`,settingsDir(w),w.config.adrDir,w.config.architectureDir,skillsDir(w)].flatMap(p=>{
  try { return [p,canonical(w,p)]; } catch { return [p]; }
}))];
export const validDocumentLimit = limit => Number.isSafeInteger(limit) && limit > 0;
export function scanPath(input) {
  if (typeof input !== 'string') fail('INVALID_PATH','请输入仓库相对目录');
  const p = relative(input.replace(/\/$/,''));
  if (p.split('/').some(reservedScanName)) fail('INVALID_PATH','不扫描 node_modules 或 dist');
  return p;
}
export function defaultScanRoot(w) {
  const p = w.config.openspecDir;
  try { return scanPath(canonical(w,p)); } catch { return p; }
}
export function scanDirectory(w, p, excluded = scanExcluded(w)) {
  if (excluded.some(dir=>inside(p,dir))) return 'excluded';
  try {
    const s = fs.lstatSync(disk(w.root,p));
    return s.isDirectory() && scanPath(canonical(w,p))===p ? 'available' : 'invalid';
  } catch (e) {
    if (e.code === 'NOT_FOUND' || e.code === 'ENOENT' || e.code === 'ENOTDIR') return 'missing';
    if (e.code === 'INVALID_PATH' || e.code === 'EACCES' || e.code === 'EPERM') return 'invalid';
    throw e;
  }
}
export function documentIndex(w, {legacy = true} = {}) {
  const {directories,limit} = w.documentScan;
  const excluded = scanExcluded(w);
  const sources = [defaultScanRoot(w),...directories].map((p,i)=>({path:p,default:i===0,status:scanDirectory(w,p,excluded)}));
  const entries = ['README.md','AGENTS.md'].filter(p=>fs.lstatSync(path.join(w.root,p),{throwIfNoEntry:false})?.isFile());
  const found = new Set(), visited = new Set();
  let remaining = 50000, partial = false, truncated = false;
  // Bound traversal independently of the user-selected result limit.
  function visit(dir, depth, accept, seen) {
    if (excluded.some(p=>inside(dir,p)) || seen.has(dir)) return false;
    if (depth > 20) { partial = true; return false; }
    let children;
    try { children = fs.readdirSync(disk(w.root,dir),{withFileTypes:true}); }
    catch (e) {
      if (['NOT_FOUND','ENOENT','ENOTDIR','INVALID_PATH','EACCES','EPERM'].includes(e.code)) { partial = true; return false; }
      throw e;
    }
    children.sort((a,b)=>a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const ent of children) {
      if (remaining-- <= 0) { partial = true; return true; }
      if (ent.name.startsWith('.') || reservedScanName(ent.name) || /[\\\x00-\x1f:]/u.test(ent.name)) continue;
      const p = `${dir}/${ent.name}`;
      if (excluded.some(d=>inside(p,d))) continue;
      if (ent.isDirectory()) { if (visit(p,depth+1,accept,seen)) return true; }
      else if (ent.isFile() && /\.md$/i.test(ent.name) && accept(p)) return true;
    }
    seen.add(dir);
    return false;
  }
  for (const s of sources) {
    if (s.status !== 'available') continue;
    if (visit(s.path,0,p=>{
      if (found.has(p)) return false;
      if (found.size === limit) { truncated = true; return true; }
      found.add(p);
      return false;
    },visited)) break;
  }
  let legacyDirectory = null;
  const covered = p => sources.some(s=>s.status==='available' && inside(p,s.path));
  if (legacy && !covered(w.config.docsDir) && scanDirectory(w,w.config.docsDir)==='available') {
    const indexPartial = partial;
    visit(w.config.docsDir,0,p=>{
      if (covered(p)) return false;
      legacyDirectory = w.config.docsDir;
      return true;
    },new Set(sources.filter(s=>s.status==='available').map(s=>s.path)));
    partial = indexPartial;
  }
  return { paths:[...entries,...found], sources, limit, count:found.size, truncated, partial, legacyDirectory };
}
export function walk(root, dir, extensions = /\.md$/i) {
  const files = [];
  function visit(rel, depth) {
    if (depth > 20 || files.length >= 3000) fail('TOO_LARGE', '扫描超过深度或文件数量上限');
    const abs = disk(root, rel, { missing: true });
    if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      if (ent.name.startsWith('.') || ent.name === 'node_modules' || ent.name === 'dist') continue;
      const item = `${rel}/${ent.name}`;
      if (ent.isDirectory()) visit(item, depth + 1);
      else if (ent.isFile() && extensions.test(ent.name)) files.push(item);
    }
  }
  visit(dir, 0);
  return files.sort();
}
const md = new MarkdownIt({ html: false });
export function splitDocument(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!m) return { content: raw, frontmatter: {} };
  const parsed = configYaml(m[1]);
  if (parsed != null && (typeof parsed !== 'object' || Array.isArray(parsed))) fail('INVALID_CONFIG', 'frontmatter 必须是 YAML 对象');
  return { content: raw.slice(m[0].length), frontmatter: parsed || {} };
}
export const assetTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };
const lintFiles = ['.eslintrc', '.eslintrc.json', '.eslintrc.yml', '.eslintrc.js', '.swiftlint.yml', '.ruff.toml', 'eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'pyproject.toml', 'ruff.toml', 'standards.lock.json'];
function inScanScope(w,p) {
  if (p.split('/').some(reservedScanName)) return false;
  const roots = [defaultScanRoot(w),...(w.documentScan?.directories||[])];
  if (!roots.some(dir=>inside(p,dir))) return false;
  const excluded = scanExcluded(w);
  if (excluded.some(dir=>inside(p,dir))) return false;
  // Use the same on-disk spelling and symlink checks for additional read roots.
  try { if (canonical(w,p)!==p) return false; }
  catch (e) { if (e.code!=='NOT_FOUND') throw e; }
  return roots.some(dir=>inside(p,dir) && scanDirectory(w,dir,excluded)==='available');
}
export function allowed(w, p, { asset = false } = {}) {
  const explicitlyListed = lintFiles.includes(p);
  // Lint configuration dotfiles are explicitly allowlisted at the root only.
  if (!explicitlyListed) relative(p);
  const inDocs = Object.keys(defaults).some(k => inside(p, w.config[k])) || (!explicitlyListed && inScanScope(w,p));
  if (asset ? !(inDocs && assetTypes[path.extname(p).toLowerCase()]) : !(explicitlyListed || ['AGENTS.md', 'README.md', 'specdesk.config.yml'].includes(p) || (inDocs && /\.md$/i.test(p)))) fail('INVALID_PATH', '路径不在允许的仓库文档范围内');
  return p;
}
export function readDoc(w, p) {
  allowed(w, p);
  if (lintFiles.includes(p) && p.startsWith('.')) {
    const abs = path.join(w.root, p);
    const s = fs.lstatSync(abs, { throwIfNoEntry: false });
    if (!s) fail('NOT_FOUND', `未找到 ${p}`);
    if (!s.isFile() || s.size > 2 * 1024 * 1024) fail('INVALID_PATH', '无效的 lint 配置文件');
    return fs.readFileSync(abs, 'utf8');
  }
  return text(w.root, p);
}
function reference(doc, href) {
  if (/^(https?:|mailto:)/i.test(href)) return { type: 'external', target: href };
  if (href.startsWith('#')) return { type: 'anchor', target: href };
  try {
    const [file, hash] = href.split('#', 2);
    const decoded = decodeURIComponent(file.split('?')[0]);
    if (/^[/\\]|^[\w+.-]+:/.test(decoded)) return { type: 'invalid', target: href };
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(doc), decoded));
    relative(target);
    return { type: 'doc', target, ...(hash ? { anchor: hash } : {}) };
  } catch { return { type: 'invalid', target: href }; }
}
export function document(w, p) {
  const raw = readDoc(w, p);
  if (!/\.md$/i.test(p)) return { path: p, title: path.basename(p), kind: 'text', content: raw, frontmatter: {}, toc: [], links: [], assets: [], diagrams: [] };
  const { content, frontmatter } = splitDocument(raw);
  const tokens = md.parse(content, {});
  const toc = [], links = [], assets = [], diagrams = [];
  const slugs = new Set();
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      const heading = tokens[i + 1];
      const label = (heading.children || []).filter(t => ['text','code_inline','image'].includes(t.type)).map(t => t.content).join('') || heading.content;
      const base = label.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'section';
      let anchor = base;
      for (let n = 2; slugs.has(anchor); n++) anchor = `${base}-${n}`;
      slugs.add(anchor);
      toc.push({ level: Number(token.tag[1]), text: label, anchor, line: token.map[0] + 1 });
    }
    for (const child of token.children || []) {
      if (child.type === 'link_open') links.push(reference(p, child.attrGet('href')));
      if (child.type === 'image') {
        const ref = reference(p, child.attrGet('src'));
        assets.push({ type: 'image', path: ref.target, local: ref.type === 'doc' });
      }
    }
    if (token.type === 'fence' && token.info.trim() === 'mermaid') diagrams.push({ line: token.map[0] + 1, source: token.content });
  }
  return { path: p, title: String(frontmatter.title || toc[0]?.text || path.basename(p)), kind: 'markdown', content, frontmatter, toc, links, assets, diagrams };
}
export function checkDoc(w, p) {
  const doc = document(w, p), issues = [];
  for (const [i, item] of doc.toc.entries()) if (i && item.level > doc.toc[i - 1].level + 1) issues.push({ code: 'HEADING_JUMP', ...item });
  const anchors = new Set(doc.toc.map(t => t.anchor));
  for (const l of doc.links) {
    try {
      if (l.type === 'invalid' || (l.type === 'anchor' && !anchors.has(decodeURIComponent(l.target.slice(1))))) throw Error();
      if (l.type === 'doc') {
        const target = document(w, l.target);
        if (l.anchor && !target.toc.some(t => t.anchor === decodeURIComponent(l.anchor))) throw Error();
      }
    } catch { issues.push({ code: 'BROKEN_LINK', target: l.target }); }
  }
  for (const a of doc.assets) {
    try { if (!a.local || !fs.statSync(disk(w.root, allowed(w, a.path, { asset: true }))).isFile()) throw Error(); }
    catch { issues.push({ code: 'MISSING_ASSET', target: a.path }); }
  }
  for (const d of doc.diagrams) if (!(/^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie)\b/m.test(d.source))) issues.push({ code: 'MERMAID_HEADER', line: d.line });
  return { path: p, passed: !issues.length, issues };
}
export const changeId = id => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 90 && id !== 'archive' ? id : fail('INVALID_INPUT', 'ID 必须是小写 kebab-case');
function changeDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return null;
  const day = Date.parse(value.slice(0,10));
  return Number.isFinite(day) && new Date(day).toISOString().slice(0,10) === value.slice(0,10) && Number.isFinite(Date.parse(value)) ? value : null;
}
function changeTime(value) { const time = Date.parse(value ?? ''); return Number.isFinite(time) ? time : -Infinity; }
export function changes(w) {
  const base = `${w.config.openspecDir}/changes`;
  function entries(dir, archived) {
    const abs = disk(w.root, dir, { missing: true });
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'archive').map(e => {
      const folder = `${dir}/${e.name}`;
      const files = walk(w.root, folder);
      const proposal = `${folder}/proposal.md`, tasks = `${folder}/tasks.md`;
      const doc = files.includes(proposal) ? document(w, proposal) : null;
      const ticks = files.includes(tasks) ? document(w, tasks).content.match(/^\s*[-*+]\s+\[[ xX]\]/gm) || [] : [];
      const archiveDate = archived ? e.name.match(/^\d{4}-\d{2}-\d{2}(?=-)/)?.[0] : null;
      const metadata = doc?.frontmatter || {};
      const manifest = path.join(w.root, folder, '.openspec.yaml');
      const info = fs.lstatSync(manifest, { throwIfNoEntry: false });
      const specification = info?.isFile() && info.size <= 65536 ? configYaml(fs.readFileSync(manifest, 'utf8')) : null;
      return { id: archiveDate ? e.name.slice(11) : e.name, directory: folder, title: metadata.title || (doc?.title === 'Why' ? e.name : doc?.title) || e.name, state: archived ? 'archived' : 'active', createdAt: changeDate(metadata.createdAt) ?? changeDate(specification?.created), archivedAt: changeDate(archiveDate), progress: { completed: ticks.filter(t => /\[[xX]\]/.test(t)).length, total: ticks.length }, files, metadata };
    });
  }
  return [...entries(base, false), ...entries(`${base}/archive`, true)].sort((a, b) => {
    const date = c => c.state === 'active' ? c.createdAt : c.archivedAt;
    return a.state.localeCompare(b.state) || changeTime(date(b)) - changeTime(date(a)) ||
      (date(b)?.length > 10) - (date(a)?.length > 10) || a.id.localeCompare(b.id) || a.directory.localeCompare(b.directory);
  });
}
export function versions(w, all = changes(w)) {
  const timeline = [], pending = [], capabilities = {};
  function row(capability, version, info) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(capability) || !semver.valid(version) || typeof version !== 'string') return;
    const record = { capability, version, bump: ['major','minor','patch'].includes(info.bump) ? info.bump : null, changeId: info.id || null, archivedAt: info.archivedAt || null, commit: info.commit || null, summary: info.summary || null };
    (info.state === 'active' ? pending : timeline).push(record);
  }
  for (const c of all) for (const [cap, entry] of Object.entries(c.metadata.versions || {})) {
    const data = typeof entry === 'string' ? { version: entry } : entry;
    if (data) row(cap, data.version, { ...c, ...c.metadata, ...data, state: c.state, id: c.id, archivedAt: c.archivedAt });
  }
  for (const file of walk(w.root, `${w.config.openspecDir}/specs`).filter(p => p.endsWith('/spec.md'))) {
    const m = document(w, file).frontmatter;
    row(file.split('/').at(-2), m.version, m);
  }
  for (const e of [...timeline].sort((a,b) => semver.rcompare(a.version,b.version))) {
    if (!Object.hasOwn(capabilities, e.capability)) Object.defineProperty(capabilities, e.capability, { value: { ...e, previousVersion: null }, enumerable: true });
    else if (e.version !== capabilities[e.capability].version && !capabilities[e.capability].previousVersion) capabilities[e.capability].previousVersion = e.version;
  }
  return { projectVersion: Object.values(capabilities).map(e => e.version).sort(semver.rcompare)[0] || null, capabilities: Object.values(capabilities), pending, timeline: timeline.sort((a,b) => (b.archivedAt || '').localeCompare(a.archivedAt || '')) };
}
function recordDay(value) { return changeDate(value)?.slice(0,10); }
function newestRecord(a, b) { return changeTime(b) - changeTime(a); }
function architectureRecords(w) {
  return walk(w.root, w.config.architectureDir).filter(p=>!inside(p,settingsDir(w))).map(p => {
    const filenameDay = recordDay(path.basename(p).match(/^\d{4}-\d{2}-\d{2}(?=-)/)?.[0]);
    let m;
    try { m = splitDocument(readDoc(w, p)).frontmatter; }
    catch (e) { if (!['INVALID_CONFIG','TOO_LARGE'].includes(e.code)) throw e; }
    const version = typeof m?.version === 'string' ? semver.valid(m.version) : null;
    const milestone=!version && (m?.status === 'milestone' || Boolean(filenameDay));
    const historical=Boolean(version || milestone || m?.status==='archived' || inside(p,`${w.config.architectureDir}/history`));
    return { path: p, day: recordDay(m?.date) ?? filenameDay, version, milestone, historical };
  }).sort((a, b) => newestRecord(a.day, b.day) ||
    Number(b.milestone) - Number(a.milestone) || Number(Boolean(b.version)) - Number(Boolean(a.version)) ||
    (a.version && b.version ? semver.rcompare(a.version,b.version) : 0) || a.path.localeCompare(b.path));
}
export const architectureFiles = w => architectureRecords(w).map(r=>r.path);
export function architectureWorkspace(w) {
  const records=architectureRecords(w);
  const current=records.filter(r=>!r.historical).map(r=>r.path);
  const configured=w.config.architectureOverview;
  const overview=current.includes(configured)?configured:null;
  return {overview,overviewStatus:overview?'ready':configured==null?'unset':'invalid',current:current.filter(p=>p!==overview),history:records.filter(r=>r.historical).map(r=>r.path)};
}
export const adrStatuses = ['proposed', 'accepted', 'superseded', 'deprecated'];
export function adrs(w) {
  return walk(w.root, w.config.adrDir).map(p => {
    const doc = document(w, p), m = doc.frontmatter;
    const status = String(m.status || doc.content.match(/^status:\s*(\w+)/im)?.[1] || '').toLowerCase();
    return { id: path.basename(p, '.md'), title: doc.title, status: adrStatuses.includes(status) ? status : null, date: m.date || null, path: p, metadata: m };
  }).sort((a, b) => newestRecord(recordDay(a.date), recordDay(b.date)) || a.path.localeCompare(b.path));
}
export function standardFiles(w) {
  const rootFiles = ['AGENTS.md', ...lintFiles].filter(p => fs.lstatSync(path.join(w.root, p), { throwIfNoEntry: false })?.isFile());
  return { files:rootFiles, lint: (Array.isArray(w.config.lint) ? w.config.lint : []).map(l => ({ name: l.name, command: l.command, status: 'not-run' })) };
}
export function gitStatus(w) {
  const porcelain = run(w.root, 'git', ['status', '--porcelain=v1', '-z', '--branch']);
  const lines = porcelain.stdout.split('\0'), header = lines.shift().slice(3), files = [];
  while (lines.length && lines[0]) {
    const entry = lines.shift(), status = entry.slice(0, 2), file = entry.slice(3);
    const previousPath = /[RC]/.test(status) ? lines.shift() : undefined;
    files.push({ status, path: file, ...(previousPath ? { previousPath } : {}) });
  }
  const branch = run(w.root, 'git', ['branch', '--show-current']).stdout || null;
  const log = run(w.root, 'git', ['log', '-8', '--format=%h%x09%s%x09%aI'], { strict: false });
  return { branch, upstream: header.includes('...') ? header.split('...').at(-1).split(' [')[0] : null, ahead: Number(header.match(/ahead (\d+)/)?.[1] || 0), behind: Number(header.match(/behind (\d+)/)?.[1] || 0), files, recent: log.exitCode === 0 ? log.stdout.split('\n').filter(Boolean).map(l => { const [commit, title, date] = l.split('\t'); return { commit, title, date }; }) : [] };
}

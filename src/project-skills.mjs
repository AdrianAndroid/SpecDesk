import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import yaml from 'yaml';
import { disk, fail, relative, settingsDir, skillsDir } from './repository.mjs';

const entry='SKILL.md', maxFiles=128, maxFile=2*1024*1024;
const stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const hash=v=>createHash('sha256').update(v).digest('hex');
const validId=id=>typeof id==='string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length<=64;
function rootFor(w,id){if(!validId(id))fail('INVALID_INPUT','Skill ID 须为 64 字符以内的小写字母、数字和连字符');return `${skillsDir(w)}/${id}`;}
function member(name){
  relative(name);
  if(name.length>512 || name.split('/').length>12 || name.split('/').some(p=>/[. ]$/.test(p)||/[*?"<>|]/.test(p)||/^(?:node_modules|dist)$/i.test(p))) fail('INVALID_PATH',`不支持的包内路径：${name}`);
  return name;
}
function bytes(w,p,limit=maxFile){
  const abs=disk(w.root,p), s=stat(abs);
  if(!s?.isFile() || s.nlink!==1) fail('INVALID_PATH',`不是独立的普通文件：${p}`);
  if(s.size>limit) fail('TOO_LARGE',`文件超过大小限制：${p}`);
  return fs.readFileSync(abs,{flag:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW});
}
function utf8(b){const s=b.toString('utf8');if(!Buffer.from(s).equals(b)||s.includes('\0')) fail('INVALID_INPUT','只支持 UTF-8 文本');return s;}
function header(source){
  try {
    const front=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
    const meta=front&&yaml.parse(front[1],{maxAliasCount:0});
    if(validId(meta?.name)&&typeof meta.description==='string'&&meta.description.trim()){
      const title=source.slice(front[0].length).match(/^# ([^\r\n]+)$/m)?.[1]?.trim();
      return {name:meta.name,description:meta.description,title:title||meta.name};
    }
  }catch{/* Repairable metadata. */}
  return null;
}
function settings(w){
  const filename=`${settingsDir(w)}/skills.yaml`, abs=disk(w.root,filename,{missing:true});
  const previous=stat(abs)?utf8(bytes(w,filename,65536)):null;
  try {
    const doc=yaml.parseDocument(previous??'{}'), data=doc.toJS({maxAliasCount:0})??{};
    const rows=Object.hasOwn(data,'skills')?data.skills:{};
    const map=x=>x&&typeof x==='object'&&!Array.isArray(x);
    if(doc.errors.length||!map(data)||!map(rows)||Object.entries(rows).some(([id,e])=>!validId(id)||!map(e)||typeof e.enabled!=='boolean'||(e.enabled&&e.scope!=='all'&&!(typeof e.when==='string'&&e.when.trim())))) throw Error();
    return {filename,previous,doc,rows};
  }catch{fail('INVALID_CONFIG','skills.yaml 格式不正确，请先修正配置');}
}
function members(w,base){
  const result=[];
  let remaining=512;
  function visit(dir,rel,depth){
    if(depth>12)fail('TOO_LARGE','包内目录太深');
    for(const item of fs.readdirSync(dir==='.'?w.root:disk(w.root,dir),{withFileTypes:true})){
      if(--remaining<0)fail('TOO_LARGE','包内项目太多');
      const name=rel+item.name;
      member(name);
      if(item.isDirectory()) visit(`${base==='.'?'':`${base}/`}${name}`,`${name}/`,depth+1);
      else if(item.isFile()){
        if(result.length>=maxFiles)fail('TOO_LARGE','包内文件太多');
        result.push(name);
      }else fail('INVALID_PATH','包内不允许符号链接或特殊文件');
    }
  }
  visit(base,'',0);return result.sort((a,b)=>a===entry?-1:b===entry?1:a.localeCompare(b));
}
function record(w,id,rows){
  const base=rootFor(w,id), config=Object.hasOwn(rows,id)?rows[id]:null;
  try {
    const files=members(w,base);
    const {meta=null,diagnostic}=files.includes(entry)?inspectEntry(bytes(w,`${base}/${entry}`)):{diagnostic:'缺少 SKILL.md 入口文件。'};
    const status=!files.includes(entry)?'broken':!meta?'repair':config?.enabled?'enabled':'disabled';
    return {id,base,files,status,meta,config,diagnostic};
  }catch(e){
    if(['INVALID_PATH','INVALID_INPUT','NOT_FOUND','TOO_LARGE','ENOTDIR'].includes(e.code))return {id,base,files:[],status:'broken',meta:null,config,diagnostic:e.message};
    throw e;
  }
}
export function projectSkills(w){
  const base=skillsDir(w), {rows,filename}=settings(w), abs=disk(w.root,base,{missing:true}), s=stat(abs);
  if(s&&!s.isDirectory())fail('INVALID_PATH','项目 Skill 目录被占用');
  const dirs=s?fs.readdirSync(abs,{withFileTypes:true}).filter(e=>e.isDirectory()&&validId(e.name)).map(e=>e.name):[];
  const ids=[...new Set([...dirs,...Object.keys(rows).filter(id=>rows[id].enabled)])].sort();
  return {base,configPath:filename,skills:ids.map(id=>record(w,id,rows))};
}
export function skillFile(w,{id,file=entry}){
  const base=rootFor(w,id), filename=`${base}/${member(file)}`, b=bytes(w,filename);
  let content=null;
  if(/\.md$/i.test(file))content=utf8(b);
  else if(!/\.(?:png|jpe?g|gif|webp|avif)$/i.test(file)){try{content=utf8(b);}catch{/* Binary attachments are listed but not rendered. */}}
  return {path:filename,file,content,editable:/\.md$/i.test(file),version:hash(b),size:b.length};
}
function sourceDirectory(value){
  if(typeof value!=='string'||!path.isAbsolute(value))fail('INVALID_INPUT','请输入本机目录的绝对路径');
  const source=path.resolve(value), root=path.parse(source).root;
  if(source===root)fail('INVALID_PATH','请选择具体的 Skill 目录');
  let ancestor=root;
  for(const part of path.relative(root,source).split(path.sep)){
    ancestor=path.join(ancestor,part);
    if(!stat(ancestor)?.isDirectory())fail('INVALID_PATH','来源路径不存在或含符号链接');
  }
  return source;
}
function inspectEntry(content){
  try{
    const source=utf8(content), front=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
    if(!front)return {diagnostic:'SKILL.md 缺少由 --- 包围的文件头。'};
    try{
      const value=yaml.parse(front[1],{maxAliasCount:0}), name=validId(value?.name)?value.name:null;
      const invalid=[!name&&'name',!(typeof value?.description==='string'&&value.description.trim())&&'description'].filter(Boolean);
      return {name,meta:invalid.length?null:header(source),diagnostic:invalid.length?`请补齐或修正 ${invalid.join('、')}。`:undefined};
    }catch{return {diagnostic:'SKILL.md 文件头不是有效的 YAML。'};}
  }catch{return {diagnostic:'SKILL.md 不是有效的 UTF-8 文本。'};}
}
export function scanSkills(w,{directory}){
  const source=sourceDirectory(directory), {rows}=settings(w), candidates=[];
  let remaining=5000, partial=false;
  function visit(dir,depth){
    if(depth>12||remaining<=0||candidates.length>=128){partial=true;return;}
    const marker=stat(path.join(dir,entry));
    if(marker){
      let info;
      try{info=inspectEntry(bytes({root:dir},entry));}catch(e){info={blocked:true,diagnostic:e.message};}
      const id=info.name||(validId(path.basename(dir))?path.basename(dir):null);
      const conflict=Boolean(id&&(Object.hasOwn(rows,id)||stat(disk(w.root,rootFor(w,id),{missing:true}))));
      candidates.push({path:path.relative(source,dir)||'.',title:info.meta?.title||id||path.basename(dir),id,conflict,blocked:info.blocked,diagnostic:info.diagnostic});
      return;
    }
    // Bound directory enumeration, including non-directory entries.
    const children=[];
    const handle=fs.opendirSync(dir);
    try{
      for(let item;(item=handle.readSync());){
        if(--remaining<0){partial=true;break;}
        if(item.isDirectory()&&!item.name.startsWith('.')&&!/^(?:node_modules|dist)$/i.test(item.name))children.push(item.name);
      }
    }finally{handle.closeSync();}
    for(const name of children.sort()){
      if(remaining<=0||candidates.length>=128){partial=true;break;}
      visit(path.join(dir,name),depth+1);
    }
  }
  visit(source,0);
  return {directory:source,candidates,partial};
}
export function skillAddPrompt(w,{directory,paths}){
  if(!Array.isArray(paths)||!paths.length||paths.length>128||paths.some(p=>typeof p!=='string')||new Set(paths).size!==paths.length)fail('INVALID_INPUT','请至少勾选一个扫描结果中的 Skill');
  const scan=scanSkills(w,{directory}), byPath=new Map(scan.candidates.map(c=>[c.path,c]));
  const selected=paths.map(p=>{
    const item=byPath.get(p);
    if(!item)fail('NOT_FOUND',`所选 Skill 不在当前扫描结果中：${p}`);
    if(item.blocked)fail('INVALID_PATH',`${p} 无法安全读取：${item.diagnostic||'请检查包内容'}`);
    return item;
  });
  const counts=selected.reduce((m,item)=>{if(item.id)m.set(item.id,(m.get(item.id)||0)+1);return m;},new Map());
  const targetBase=skillsDir(w), config=settings(w).filename;
  const rows=selected.flatMap((item,i)=>{
    const source=item.path==='.'?scan.directory:path.join(scan.directory,item.path);
    const duplicate=item.id&&counts.get(item.id)>1;
    const target=!item.id?'待确认（没有合法 ID）':item.conflict?`待确认（建议 ID ${item.id} 已存在，不要覆盖或自行改名）`:duplicate?`待确认（建议 ID ${item.id} 与其他所选包重复，不要覆盖或自行改名）`:`${targetBase}/${item.id}`;
    return [`${i+1}. ${item.title}（${item.path}）`,`   - 来源：${source}`,`   - 建议 ID：${item.id||'待确认'}`,`   - 目标：${target}`,...(item.diagnostic?[`   - 扫描提示：${item.diagnostic}`]:[])];
  });
  const prompt=[
    '请把下面勾选的本机 Skill 包添加为当前 SpecDesk 仓库的项目 Skill。','',
    `仓库根目录：${w.root}`,`项目 Skill 目录：${targetBase}/（仓库相对路径）`,`扫描来源：${scan.directory}`,'',
    '选中项：',...rows,'',
    '要求：',
    '1. 只处理上面选中的包，先检查包内文件，再复制到目标目录；保留包内相对路径和原文件内容，不修改、移动或删除来源，不影响未选中的包。',
    '2. 跳过 .DS_Store、._*、.git、.gitignore、.myflicker 等系统或本机隐藏项，并在结果中说明跳过了什么；其他隐藏项如果属于 Skill 内容，先向我说明。不要跟随或复制符号链接，不执行包内脚本。',
    '3. 目标目录已存在、ID 冲突或重名时，不要覆盖、合并或自行改名，先向我确认；SKILL.md 缺失、文件头异常或内容无法读取时先报告，不要凭空补写。',
    `4. 新 Skill 保持未启用，不要修改 ${config}；不安装到客户端，不提交或推送。复制前确认目标仓库共享范围允许保存这些内容。`,
    '5. 完成后列出实际写入路径、跳过项和仍存在的问题；我会回到 SpecDesk 点击「刷新」查看。'
  ].join('\n');
  return {prompt,selected:selected.map(item=>item.path)};
}
function bundle(w,a){
  const base=rootFor(w,a.id);
  if(stat(disk(w.root,base,{missing:true}))||Object.hasOwn(settings(w).rows,a.id))fail('ALREADY_EXISTS','该 Skill ID 已存在，请换一个 ID');
  if(typeof a.description!=='string'||!a.description.trim()||a.description.length>1024)fail('INVALID_INPUT','请填写 Skill 描述（最多 1024 字符）');
  const content=Buffer.from(`---\n${yaml.stringify({name:a.id,description:a.description.trim()})}---\n\n# ${a.id}\n`);
  member(entry);
  const {meta,diagnostic}=inspectEntry(content);
  return {scope:{repository:w.root,id:a.id,path:base,status:meta?'disabled':'repair',diagnostic},entries:[{path:entry,size:content.length,digest:hash(content)}],bundle:[{name:entry,content}]};
}
export function writeSkillBundle(w,plan){
  const p=plan.scope.path, dest=disk(w.root,p,{missing:true}), parent=path.dirname(dest);
  fs.mkdirSync(parent,{recursive:true});
  const stage=fs.mkdtempSync(path.join(parent,'.specdesk-'));
  try {
    for(const row of plan.bundle){const at=path.join(stage,row.name);fs.mkdirSync(path.dirname(at),{recursive:true});fs.writeFileSync(at,row.content,{flag:'wx'});}
    if(stat(disk(w.root,p,{missing:true})))fail('ALREADY_EXISTS','目标已存在，请重新预览');
    fs.renameSync(stage,dest);
    return {written:plan.entries.map(e=>`${p}/${e.path}`),next:'git status'};
  }finally{fs.rmSync(stage,{recursive:true,force:true});}
}
export function skillPlan(w,op,a,preview){
  if(op==='skill.create')return bundle(w,a);
  const base=rootFor(w,a.id);
  if(op==='skill.edit'){
    const file=skillFile(w,a);
    if(!file.editable||typeof a.content!=='string'||Buffer.byteLength(a.content)>maxFile||a.content.includes('\0'))fail('INVALID_INPUT','只允许编辑不超过 2 MiB 的 UTF-8 Markdown');
    if(a.version!==file.version)fail('STALE_PREVIEW','文件已更改，请重新打开');
    if(a.content===file.content)fail('NO_CHANGES','正文未改变');
    return {files:[preview(w,file.path,a.content,file.content)]};
  }
  const {filename,previous,doc,rows}=settings(w), skill=record(w,a.id,rows);
  if(typeof a.enabled!=='boolean')fail('INVALID_INPUT','请指定启用状态');
  if(!a.enabled&&!skill.config?.enabled)fail('NO_CHANGES','该 Skill 未启用');
  if(a.enabled&&!['enabled','disabled'].includes(skill.status))fail('VALIDATION_FAILED','请先修正 Skill 入口再启用');
  const when=typeof a.when==='string'?a.when.trim():'';
  if(a.enabled&&a.scope!=='all'&&(!when||when.length>300||/[\r\n\x00-\x1f]/.test(when)))fail('INVALID_INPUT','请填写一句适用场景（最多 300 字符）');
  if(!doc.contents)doc.contents=doc.createNode({});
  doc.contents.flow=false;
  doc.setIn(['skills',a.id],a.enabled?(a.scope==='all'?{enabled:true,scope:'all'}:{enabled:true,when}):{...skill.config,enabled:false});
  const content=doc.toString();if(Buffer.byteLength(content)>65536)fail('TOO_LARGE','配置超过 64 KiB');
  if(content===previous)fail('NO_CHANGES','配置未改变');
  return {files:[preview(w,filename,content,previous)],inputs:{base,entry:a.enabled?hash(bytes(w,`${base}/${entry}`)):null}};
}
export const readSkillText=(w,p)=>utf8(bytes(w,p));

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { run, fail } from './repository.mjs';
import { normalizeDraft } from './publication.mjs';

const idPattern=/^[0-9a-f-]{36}$/;
const delta=(a,b)=>Object.keys(b).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));
const now=()=>new Date().toISOString();
const labels={title:'标题',goal:'目标',scope:'范围',nonGoals:'非目标',acceptance:'验收',suggestions:'建议',openQuestions:'待确认',summary:'总结正文'};
const stamp=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const differences=(before,after)=>delta(before,after).map(key=>{
  const a=Array.isArray(before[key])?before[key]:[before[key]].filter(Boolean),b=Array.isArray(after[key])?after[key]:[after[key]].filter(Boolean);
  return {label:labels[key]||key,added:b.filter(v=>!a.includes(v)),removed:a.filter(v=>!b.includes(v))};
});

export function editDiscussion(w, id, args) {
  const storage=()=>path.join(run(w.root,'git',['rev-parse','--absolute-git-dir']).stdout,'specdesk-discussions');
  function folder(create=false) {
    const s=storage(); if(create)fs.mkdirSync(s,{mode:0o700,recursive:true});
    const info=fs.lstatSync(s,{throwIfNoEntry:false});
    if(info && !info.isDirectory()) fail('INVALID_PATH','会话目录不是普通目录');
    return s;
  }
  function read(id) {
    if(!idPattern.test(id)) fail('INVALID_INPUT','无效会话 ID');
    const file=path.join(folder(),`${id}.json`), s=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!s?.isFile()) fail('NOT_FOUND','找不到讨论');
    return JSON.parse(fs.readFileSync(file,'utf8'));
  }
  function save(x) {
    const dir=folder(true), stage=path.join(dir,`${randomUUID()}.tmp`);
    x.updatedAt=now();
    try {fs.writeFileSync(stage,JSON.stringify(x),{mode:0o600,flag:'wx'});fs.renameSync(stage,path.join(dir,`${x.id}.json`));}
    finally {fs.rmSync(stage,{force:true});}
  }
  const s=read(id);
  if(s.publication)fail('STALE_PREVIEW','已定稿，不能编辑此草稿');
  if(s.revision!==args.revision)fail('STALE_PREVIEW','草稿已更新，请刷新后重新编辑');
  if(!args.draft||typeof args.draft!=='object'||Array.isArray(args.draft))fail('INVALID_INPUT','需要草稿对象');
  const draft=normalizeDraft({...s.draft,...args.draft}),diff=differences(s.draft,draft);
  if(!diff.length)fail('NO_CHANGES','草稿没有变化');
  const token=stamp([s.id,s.revision,draft]);
  if(args.phase!=='apply')return {token,revision:s.revision,draft,diff};
  if(args.token!==token)fail('STALE_PREVIEW','草稿预览已变化，请重新预览');
  s.revision++;
  s.draft = draft;
  s.review = null;
  s.pendingSuggestion = null;
  s.lastDiff = diff;
  s.lastChanges = diff.map(item => item.label);
  s.history.push({
    revision: s.revision, actor: 'user', at: now(), changes: s.lastChanges,
    diff, draft, confirmed: s.confirmed,
  });

  save(s);
  return {
    ...s,
    modelRef: s.modelRef || 'env',
    sources: s.sources.map(({path,title}) => ({path,title})),
    provider: null,
    personalBlocked: false,
  };
}

export function stageEvidence(change) {
  const proposal=change.files.find(p=>p.endsWith('/proposal.md'));
  const tasks=change.files.find(p=>p.endsWith('/tasks.md'));
  const acceptance=change.files.find(p=>/\/(verification|acceptance)\.md$/.test(p));
  return [
    {stage:'讨论',summary:'未记录'},
    {stage:'定稿',summary:proposal?'仓库提案':'未记录',path:proposal},
    {stage:'开发',summary:tasks?`${change.progress.completed}/${change.progress.total} 项任务（以清单为准）`:'未记录',path:tasks,commit:/^[a-f0-9]{7,40}$/.test(change.metadata.commit)?change.metadata.commit:null},
    {stage:'验收',summary:acceptance?'有验收记录':'未记录',path:acceptance},
    {stage:'归档',summary:change.archivedAt||'尚未归档',path:change.state==='archived'?proposal:undefined},
  ];
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createTwoFilesPatch } from 'diff';
import yaml from 'yaml';
import { changeId, disk, fail, settingsDir, skillsDir } from './repository.mjs';
import { runOpenSpec } from './openspec.mjs';

const clean = (v, max=800) => typeof v==='string' ? v.trim().slice(0,max) : '';
const list = v => Array.isArray(v) ? v.slice(0,20).map(x=>clean(x)).filter(Boolean) : [];
export function normalizeDraft(value={}) {
  value=value || {};
  return {title:clean(value.title,100),goal:clean(value.goal),scope:list(value.scope),nonGoals:list(value.nonGoals),acceptance:list(value.acceptance),suggestions:list(value.suggestions),openQuestions:list(value.openQuestions),summary:clean(value.summary,12000)};
}
const bullets = rows => rows.length ? rows.map(x=>`- ${x.replace(/\n/g,'\n  ')}`).join('\n') : '- 无';
const single = s => s.replace(/[\r\n]/g,' ').replace(/[<>]/g,'');
const block = (s) => s.split('\n').map(x=>`> ${x}`).join('\n');
const stamp = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function createPublication(w,args,phase,confirm) {
  const {kind,id}=args;
  changeId(id);
  const draft=normalizeDraft(args.draft);
  if(!draft.title || !['requirement','summary'].includes(kind)) fail('INVALID_INPUT','需要明确的草稿类型和标题');
  const confirmed=list(args.confirmed), sources=list(args.sources);
  let files;
  const changeBase=`${w.config.openspecDir}/changes/${id}`;
  if(kind==='requirement') {
    if(w.config.openspecDir!=='openspec') fail('UNSUPPORTED','对话定稿目前只支持默认 OpenSpec 目录');
    if(!draft.goal || !draft.scope.length || !draft.acceptance.length || draft.openQuestions.length) fail('VALIDATION_FAILED','需要明确目标、范围、验收标准，且没有待确认项');
    const publishedAt=clean(args.publishedAt,35);
    const metadata=yaml.stringify({title:draft.title,...(publishedAt?{createdAt:publishedAt}:{})});
    const requirement=`## ADDED Requirements\n\n### Requirement: ${single(draft.title)}\n系统 SHALL 满足已定稿的目标与验收约定。\n\n${block(draft.goal)}\n\n${draft.acceptance.map((item,i)=>`#### Scenario: 验收 ${i+1}\n- **WHEN** 执行当前需求的对应验收场景\n- **THEN** ${single(item)}`).join('\n\n')}\n`;
    files={
      [`${changeBase}/.openspec.yaml`]:'schema: spec-driven\n',
      [`${changeBase}/proposal.md`]:`---\n${metadata}---\n\n# Why\n\n${block(draft.goal)}\n\n## What Changes\n\n${bullets(draft.scope)}\n\n## 非目标\n\n${bullets(draft.nonGoals)}\n\n## 决策记录\n\n${bullets(confirmed)}\n\n## 参考来源\n\n${bullets(sources)}\n\n## Capabilities\n\n### New Capabilities\n- \`${id}\`: ${single(draft.title)}\n\n### Modified Capabilities\n无。\n`,
      [`${changeBase}/design.md`]:`# Design\n\n## 已确认的范围\n\n${bullets(draft.scope)}\n\n## 设计决定与理由\n\n${bullets(confirmed)}\n\n具体实现尚未开始。\n`,
      [`${changeBase}/tasks.md`]:`## 1. 实现\n\n${draft.scope.map(s=>`- [ ] ${single(s)}`).join('\n')}\n\n## 2. 验收\n\n${draft.acceptance.map(s=>`- [ ] ${single(s)}`).join('\n')}\n`,
      [`${changeBase}/specs/${id}/spec.md`]:requirement,
    };
  } else {
    if(!draft.summary || draft.openQuestions.length) fail('VALIDATION_FAILED','需要已整理的总结正文，且没有待确认项');
    const summaryPath=`${w.config.docsDir}/summaries/${id}.md`;
    if([`${w.config.openspecDir}/specs`,`${w.config.openspecDir}/changes`,w.config.adrDir,w.config.architectureDir,settingsDir(w),skillsDir(w)].some(dir=>summaryPath.startsWith(`${dir}/`))) fail('UNSUPPORTED','总结目录与治理目录重叠');
    files={[summaryPath]:`# ${single(draft.title)}\n\n${draft.summary}\n\n## 参考来源\n\n${bullets(sources)}\n`};
  }
  const logical=Object.keys(files);
  const base=kind==='requirement'?changeBase:logical[0];
  const abs=disk(w.root,base,{missing:true});
  if(fs.existsSync(abs)) fail('ALREADY_EXISTS',`${base} 已存在`);
  if(kind==='requirement') {
    const existing=disk(w.root,`${w.config.openspecDir}/specs/${id}`,{missing:true});
    if(fs.existsSync(existing)) fail('ALREADY_EXISTS','已存在同名正式能力');
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-publication-'));
    try {
      for(const [p,content] of Object.entries(files)) { const dest=path.join(temp,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content); }
      runOpenSpec(temp,['validate',id,'--strict']);
    } finally { fs.rmSync(temp,{recursive:true,force:true}); }
  }
  const token=stamp({kind,id,files});
  if(phase!=='apply') return {kind,id,token,files:logical.map(p=>({path:p,diff:createTwoFilesPatch('/dev/null',`b/${p}`,'',files[p])}))};
  if(token!==confirm) fail('STALE_PREVIEW','草稿预览已变，请重新审阅');
  if(kind==='summary') {
    fs.mkdirSync(path.dirname(abs),{recursive:true});fs.writeFileSync(abs,files[base],{flag:'wx'});
  } else {
    fs.mkdirSync(path.dirname(abs),{recursive:true});
    const staged=fs.mkdtempSync(path.join(path.dirname(abs),'.discussion-'));
    try {
      for(const [p,content] of Object.entries(files)) {const dest=path.join(staged,p.slice(base.length+1));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content);}
      if(fs.existsSync(abs)) fail('ALREADY_EXISTS',`${base} 已存在`);
      fs.renameSync(staged,abs);
    } finally { fs.rmSync(staged,{recursive:true,force:true}); }
  }
  return {kind,id,written:logical};
}

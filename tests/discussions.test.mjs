import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { discussions } from '../src/discussions.mjs';
import { run, workspace } from '../src/repository.mjs';

const draft={title:'历史回看',goal:'让用户回看历史版本',scope:['展示归档条目'],nonGoals:[],acceptance:['可打开正式规范'],suggestions:[],openQuestions:[],summary:''};

test('讨论流、拒绝未经同意的发送和写入、恢复与独立开工',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-chat-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q','-b','main']);
  let calls=0;
  const provider={status:()=>({ready:true,model:'double/no-network'}),respond:async(i,{emit})=>{calls++;emit('收到');return {reply:'收到，已整理',draft:{...draft,scope:[...draft.scope,`第 ${calls} 轮`],summary:'这是整理好的总结。'},citations:['README.md','outside.md']};}};
  const store=discussions(workspace(root),provider);
  let s=store.create({});
  const chunks=[];
  async function turn(text,override={}) {
    chunks.length=0;
    s=await store.turn(s.id,{text,revision:s.revision,review:s.review?.plan.token,approvedModel:s.provider.model,...override},{signal:new AbortController().signal,emit:text=>chunks.push(text)});
  }
  await assert.rejects(turn('我想直观回看历史'),{code:'FORBIDDEN'});assert.equal(calls,0);
  await turn('允许发送');
  await turn('我想直观回看历史');assert.equal(chunks[0],'收到');
  assert.deepEqual(s.messages.at(-1).citations,[]);
  await turn('我确认：首版按版本组织');
  assert.equal(s.revision,2);assert.deepEqual(s.confirmed,['首版按版本组织']);
  await turn('看看完整草稿');assert.equal(s.showDraft,true);
  s=store.read(s.id);assert.equal(s.history.length,2);
  await turn('定稿');assert.ok(s.review);assert.ok(!fs.existsSync(path.join(root,'openspec')));
  const stale=s.review.plan.token;await turn('看起来不错');assert.equal(s.review,null);assert.equal(s.publication,null);
  await turn('就按这版定稿，先别开发',{review:stale});assert.ok(s.review);assert.equal(s.publication,null);
  await turn('就按这版定稿，先别开发');assert.equal(s.publication.kind,'requirement');assert.equal(s.startedAt,null);
  assert.match(fs.readFileSync(path.join(root,s.publication.written.find(p=>p.endsWith('/proposal.md'))),'utf8'),/首版按版本组织/);
  await turn('现在开始开发');assert.ok(s.startedAt);
  fs.writeFileSync(path.join(root,'README.md'),'# 历史摘要\n归档证据');
  s=store.create({paths:['README.md']});
  assert.equal(s.sources[0].content,undefined);
  await turn('允许发送');await turn('总结一下');assert.deepEqual(s.messages.at(-1).citations,['README.md']);
  await turn('把总结写成一份文档');assert.equal(s.review.plan.kind,'summary');
  await turn('确认写入');assert.match(s.publication.written[0],/^docs\/summaries\//);
});

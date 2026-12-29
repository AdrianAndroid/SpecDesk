import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {discussions} from '../src/discussions.mjs';
import {discussionEngines} from '../src/discussion-engines.mjs';
import {execute} from '../src/core.mjs';
import {run,workspace} from '../src/repository.mjs';

function repo(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-visual-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));run(root,'git',['init','-q','-b','main']);return workspace(root);}
const options={signal:new AbortController().signal,emit:()=>{}};
const turn=(d,s,text)=>d.turn(s.id,{text,revision:s.revision,approvedModel:s.provider.binding??s.provider.model},options);

test('MyFlicker 默认且无受控运行时拒绝派发，不回退到 Pi',async t=>{
  let calls=0;
  const pi={status:()=>({model:'Pi fixture',ready:true}),respond:async()=>{calls++;}};
  const d=discussions(repo(t),discussionEngines(pi,{onlyMyFlicker:true}));
  const s=d.create({});assert.equal(s.modelRef,'myflicker');assert.equal(s.provider.ready,false);assert.equal(s.personalBlocked,true);
  await assert.rejects(turn(d,s,'讨论标题搜索'),{code:'TOOL_MISSING'});
  assert.throws(()=>d.select(s.id,'env'),{code:'MODEL_BLOCKED'});assert.equal(calls,0);
});

test('切换保留草稿与修订，不发送旧聊天；手改拒绝过期预览，旧回复只留建议',async t=>{
  const w=repo(t);let release,begin;
  const entered=new Promise(r=>{begin=r;});
  const pi={status:()=>({model:'Pi fixture',ready:true}),respond:async input=>{
    assert.ok(!JSON.stringify(input.history).includes('上一引擎私有聊天'));
    begin();await new Promise(r=>{release=r;});
    return {reply:'建议扩大范围',draft:{...input.draft,scope:['助理迟到建议']}};
  }};
  const d=discussions(w,discussionEngines(pi,{myflicker:{identity:'fixture',respond:async(input,opts)=>{
    assert.equal(opts.root,undefined);assert.ok(opts.discussionId);
    return {reply:'本轮回复',draft:{...input.draft,scope:[input.text.includes('私有')?'搜标题':'搜标题和编号']}};
  }}}));
  let s=d.create({});s=await turn(d,s,'允许发送');s=await turn(d,s,'上一引擎私有聊天');s=await turn(d,s,'那也搜编号');
  assert.equal(s.revision,2);assert.deepEqual(s.lastDiff,[{label:'范围',added:['搜标题和编号'],removed:['搜标题']}]);
  s=d.select(s.id,'env');assert.equal(s.approvedModel,null);assert.equal(s.revision,2);
  await assert.rejects(turn(d,s,'先给点建议'),{code:'FORBIDDEN'});
  s=await turn(d,s,'允许发送');const inflight=turn(d,s,'给点建议');await entered;
  const args={id:s.id,revision:2,draft:{scope:['用户手动修改']}};
  const plan=execute(w.root,'discussion.edit',args);
  assert.throws(()=>d.edit(s.id,{...args,phase:'apply',token:'wrong'}),{code:'STALE_PREVIEW'});
  const updated=d.edit(s.id,{...args,phase:'apply',token:plan.token});assert.equal(updated.revision,3);
  assert.throws(()=>execute(w.root,'discussion.edit',args,'apply',plan.token),{code:'STALE_PREVIEW'});
  release();s=await inflight;assert.equal(s.revision,3);assert.deepEqual(s.draft.scope,['用户手动修改']);assert.equal(s.turnOutcome,'suggestion');assert.deepEqual(s.pendingSuggestion.draft.scope,['助理迟到建议']);
  assert.deepEqual(d.read(s.id),s);
});

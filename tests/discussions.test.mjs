import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { execute } from '../src/core.mjs';
import { run } from '../src/repository.mjs';

const draft={title:'历史回看',goal:'让用户回看历史版本',scope:['展示归档条目'],nonGoals:[],acceptance:['可打开正式规范'],suggestions:[],openQuestions:[],summary:''};

test('历史草稿可本地编辑，保留来源和历史并拒绝过期预览', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'specdesk-draft-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  run(root, 'git', ['init', '-q', '-b', 'main']);
  const directory = path.join(root, '.git', 'specdesk-discussions');
  fs.mkdirSync(directory);
  const id = '12345678-1234-1234-1234-123456789abc';
  const file = path.join(directory, id + '.json');
  const original = {
    id, draft, revision: 1, modelRef: 'legacy', history: [{revision: 1}],
    sources: [{path: 'README.md', title: '介绍', content: '原文'}],
  };
  fs.writeFileSync(file, JSON.stringify(original));
  const args = {id, revision: 1, draft: {title: '回看历史版本'}};
  const plan = execute(root, 'discussion.edit', args);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), original);
  const apply = () => execute(root, 'discussion.edit', args, 'apply', plan.token);
  const result = apply();
  assert.equal(result.revision, 2);
  assert.equal(result.sources[0].content, undefined);
  const saved = JSON.parse(fs.readFileSync(file));
  assert.equal(saved.draft.title, args.draft.title);
  assert.deepEqual(saved.sources, original.sources);
  assert.deepEqual(saved.history[0], original.history[0]);
  assert.equal(saved.history[1].actor, 'user');
  assert.throws(apply, {code: 'STALE_PREVIEW'});
  for (const kind of ['requirement', 'summary']) {
    const publication = {kind, id: 'add-history-view', draft: {...saved.draft, summary: '历史摘要'}};
    const preview = execute(root, 'discussion.publish', publication);
    const output = execute(root, 'discussion.publish', publication, 'apply', preview.token);
    assert.deepEqual(output.written, preview.files.map(file => file.path));
    for (const file of output.written) assert.ok(fs.existsSync(path.join(root, file)));
  }
});

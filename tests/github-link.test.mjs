import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {execute} from '../src/core.mjs';
import {run} from '../src/repository.mjs';

test('工作台 GitHub 链接来自当前 origin，不透传凭证或其他主机',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-github-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  run(root,'git',['init','-q','-b','main']);
  const link=()=>execute(root,'overview').githubUrl;
  assert.equal(link(),null);
  for(const remote of ['git@github.com:Owner/Repo.git','ssh://git@github.com/Owner/Repo.git','https://user:token@github.com/Owner/Repo.git?key=secret#fragment']){
    run(root,'git',['config','remote.origin.url',remote]);
    assert.equal(link(),'https://github.com/Owner/Repo');
  }
  for(const remote of ['https://github.com.example/Owner/Repo','ssh://git@elsewhere.test/Owner/Repo','https://github.com/Owner/Repo/extra','https://github.com@elsewhere.test/Owner/Repo']){
    run(root,'git',['config','remote.origin.url',remote]);
    assert.equal(link(),null);
  }
});

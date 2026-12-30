import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cli=fileURLToPath(new URL('../bin/specdesk',import.meta.url));
const built=existsSync(new URL('../dist/index.html',import.meta.url));
for(const [args,signal] of [[[],'SIGINT'],[['--idle','0'],'SIGTERM'],[['--idle','1'],null]]) {
  test(`UI shutdown: ${signal ?? 'idle'}`,{skip:built?false:'requires npm run build'},async t=>{
    const child=spawn(process.execPath,[cli,'ui','--no-open',...args],{timeout:10000,killSignal:'SIGKILL'});
    t.after(()=>{if(child.exitCode===null && !child.signalCode) child.kill('SIGKILL');});
    let output='',errors='';
    child.stderr.setEncoding('utf8').on('data',chunk=>errors+=chunk);
    child.stdout.setEncoding('utf8').on('data',chunk=>{
      output+=chunk;
      if(signal && output.includes('Ctrl+C') && !child.killed) child.kill(signal);
    });
    const [code]=await once(child,'close');
    assert.equal(code,0,errors);
    assert.ok(output.includes(signal?'空闲不自动退出':'空闲 1 秒后自动退出'));
    assert.ok(errors.includes('已停止 · '+(signal ?? '空闲超时')));
  });
}

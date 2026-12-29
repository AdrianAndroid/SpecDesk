import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {commandGroups} from '../web/src/cli-help.mjs';

const cli=fileURLToPath(new URL('../bin/specdesk',import.meta.url));
function commands(path=[]) {
  const help=execFileSync(process.execPath,[cli,...path,'--help'],{encoding:'utf8'});
  const children=[...(help.split('\nCommands:\n')[1]||'').matchAll(/^  ([a-z][a-z-]*)\b/gm)].map(match=>match[1]).filter(name=>name!=='help');
  return children.length?children.flatMap(name=>commands([...path,name])):[path.join(' ')];
}

test('网页命令帮助完整覆盖 CLI 叶子命令',()=>{
  const shown=commandGroups.flatMap(([,entries])=>entries.map(([name])=>name));
  assert.deepEqual(shown.sort(),commands().sort());
});

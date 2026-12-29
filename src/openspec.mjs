import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fail, run } from './repository.mjs';

const resolve = createRequire(import.meta.url);
export function openspecBin() {
  try { return fileURLToPath(new URL('../bin/openspec.js', import.meta.resolve('@fission-ai/openspec'))); }
  catch { fail('TOOL_MISSING','随附 OpenSpec 不可用，请重新安装 SpecDesk 或在源码目录运行 npm ci'); }
}
export const openspecVersion = () => resolve('../package.json').dependencies['@fission-ai/openspec'];
export const runOpenSpec = (root,args,options) => run(root,process.execPath,[openspecBin(),...args],options);

import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

// node-pty 1.1.0's macOS prebuilt spawn-helper is packed without an executable bit.
if(process.platform==='darwin'){
  const require=createRequire(import.meta.url);
  let entry;
  try{entry=require.resolve('node-pty');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
  if(entry){
    const helper=path.resolve(path.dirname(entry),'../prebuilds',`${process.platform}-${process.arch}`,'spawn-helper');
    const stat=fs.lstatSync(helper,{throwIfNoEntry:false});
    if(stat?.isFile()&&!(stat.mode&0o100))fs.chmodSync(helper,stat.mode|0o111);
  }
}

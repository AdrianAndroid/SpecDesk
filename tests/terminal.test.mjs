import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {test} from 'node:test';
import WebSocket from 'ws';
import {serve} from '../src/server.mjs';
import {run} from '../src/repository.mjs';

async function fixture(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-terminal-')));
  const ids=['add-one','add-two'];
  for(const dir of [...ids,'archive/2026-12-29-add-old']){
    const target=path.join(root,'openspec','changes',dir);
    fs.mkdirSync(target,{recursive:true});fs.writeFileSync(path.join(target,'proposal.md'),'# Test');
  }
  const staticDir=path.join(root,'static');fs.mkdirSync(staticDir);fs.writeFileSync(path.join(staticDir,'index.html'),'ok');
  const {origin,url,server}=await serve(root,{staticDir,idleSeconds:0});
  const stop=()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  t.after(async()=>{
    await stop();
    fs.rmSync(root,{recursive:true,force:true});
  });
  const response=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:new URL(url).hash.slice(1)})});
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const status=async(headers={Cookie:cookie})=>fetch(`${origin}/api/terminal/status`,{headers});
  const connect=(query='',headers={Origin:origin,Cookie:cookie})=>new WebSocket(`${origin.replace('http:','ws:')}/api/terminal${query}`,{headers,handshakeTimeout:3000});
  return {root,origin,cookie,status,connect,stop};
}

async function rejected(client){
  const [error]=await once(client,'error');
  assert.match(error.message,/403/);
}

async function terminal(t,connect){
  const client=connect(), messages=[];
  client.on('message',raw=>messages.push(JSON.parse(raw.toString())));
  client.on('error',()=>{});
  t.after(()=>client.terminate());
  await once(client,'open');
  const send=(type,fields={})=>client.send(JSON.stringify({type,...fields}));
  async function wait(check){
    const deadline=Date.now()+2500;
    while(!check(messages)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,20));
    assert.ok(check(messages),JSON.stringify(messages).slice(-1500));
  }
  send('open',{cols:80,rows:24});
  await wait(list=>list.some(m=>m.type==='ready'));
  return {send,wait,close:async()=>{const closed=once(client,'close');client.close();await closed;},output:pattern=>wait(list=>pattern.test(list.filter(m=>m.type==='output').map(m=>m.data).join('')))};
}

test('只允许已认证同源页面连接，客户端不能指定会话目标',async t=>{
  const {origin,cookie,status,connect}=await fixture(t);
  assert.equal((await status({})).status,403);
  await rejected(connect('',{Origin:origin}));
  await rejected(connect('',{Origin:'http://other.invalid',Cookie:cookie}));
  await rejected(connect('',{Origin:origin,Cookie:cookie,'Sec-Fetch-Site':'cross-site'}));
  for(const query of ['?change=add-one','?root=/tmp','?session=other'])await rejected(connect(query));
});

const supported=['darwin','linux'].includes(process.platform);

test('从仓库根启动共享 Shell，调整尺寸、断线重连和显式结束',{skip:!supported,timeout:15000},async t=>{
  const {root,status,connect}=await fixture(t);
  const oldPath=process.env.PATH,oldShell=process.env.SHELL;
  fs.symlinkSync(run(root,'which',['stty']).stdout,path.join(root,'stty'));
  process.env.PATH=root;process.env.SHELL='/bin/sh';
  t.after(()=>{
    if(oldPath===undefined)delete process.env.PATH;else process.env.PATH=oldPath;
    if(oldShell===undefined)delete process.env.SHELL;else process.env.SHELL=oldShell;
  });
  assert.deepEqual((await (await status()).json()).data,{ready:true,shell:'sh'});
  const first=await terminal(t,connect);
  first.send('input',{data:"export SPECDESK_MARK=one; printf '\\nROOT=%s\\n' \"$PWD\"\r"});
  await first.output(new RegExp(`ROOT=${root.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}`));
  first.send('resize',{cols:92,rows:29});
  first.send('input',{data:"printf '\\nSIZE='; stty size\r"});
  await first.output(/SIZE=29 92/);
  const viewer=await terminal(t,connect);
  await viewer.output(/SIZE=29 92/);
  await first.close();
  await viewer.close();
  const resumed=await terminal(t,connect);
  resumed.send('input',{data:"printf '\\nMARK=%s\\n' \"${SPECDESK_MARK:-none}\"\r"});
  await resumed.output(/MARK=one/);
  resumed.send('end');
  await resumed.wait(list=>list.some(m=>m.type==='ended'));
  const fresh=await terminal(t,connect);
  fresh.send('input',{data:"printf '\\nFRESH=%s\\n' \"${SPECDESK_MARK:-none}\"\r"});
  await fresh.output(/FRESH=none/);
  fresh.send('input',{data:'exit 7\r'});
  await fresh.wait(list=>list.some(m=>m.type==='exit'&&m.exitCode===7));
});

async function waitForExit(pid){
  const deadline=Date.now()+2500;
  while(Date.now()<deadline){
    try{process.kill(pid,0);}catch(e){if(e.code==='ESRCH')return;throw e;}
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  assert.fail(`Shell ${pid} is still running`);
}

test('归档不结束仓库 Shell，停止服务只结束该服务的 Shell',{skip:!supported,timeout:15000},async t=>{
  const {root,connect,stop,cookie}=await fixture(t);
  const other=await fixture(t);
  const oldShell=process.env.SHELL;
  process.env.SHELL='/bin/sh';
  t.after(()=>{if(oldShell===undefined)delete process.env.SHELL;else process.env.SHELL=oldShell;});
  async function disconnected(connect){
    const connection=await terminal(t,connect);
    connection.send('input',{data:"printf '\\nSHELL_PID=%s\\n' \"$$\"\r"});
    let pid;
    await connection.wait(list=>{
      pid=Number(list.filter(m=>m.type==='output').map(m=>m.data).join('').match(/SHELL_PID=(\d+)/)?.[1]);
      return Boolean(pid);
    });
    await connection.close();
    return pid;
  }
  const own=await disconnected(connect);
  const independent=await disconnected(other.connect);
  assert.notEqual(own,independent);
  await rejected(other.connect('',{Origin:other.origin,Cookie:cookie}));
  fs.renameSync(path.join(root,'openspec/changes/add-one'),path.join(root,'openspec/changes/archive/2026-12-29-add-one'));
  assert.equal(await disconnected(connect),own);
  await stop();
  await waitForExit(own);
  assert.equal(await disconnected(other.connect),independent);
});

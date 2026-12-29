import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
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
  t.after(async()=>{
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    if(process.getuid)for(const id of ids){
      const hash=createHash('sha256').update(`${root}\0${id}`).digest('hex').slice(0,24);
      const socket=path.join(os.tmpdir(),`specdesk-pty-${process.getuid()}`,hash);
      if(fs.existsSync(socket))run(root,'tmux',['-S',socket,'kill-server'],{strict:false,timeout:2000});
    }
    fs.rmSync(root,{recursive:true,force:true});
  });
  const response=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:new URL(url).hash.slice(1)})});
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const status=async(headers={Cookie:cookie})=>fetch(`${origin}/api/terminal/status`,{headers});
  const connect=(id,headers={Origin:origin,Cookie:cookie})=>new WebSocket(`${origin.replace('http:','ws:')}/api/terminal?${new URLSearchParams({change:id})}`,{headers,handshakeTimeout:3000});
  return {root,origin,cookie,status,connect};
}

async function rejected(client){
  const [error]=await once(client,'error');
  assert.match(error.message,/403/);
}

async function terminal(t,connect,id){
  const client=connect(id), messages=[];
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

test('终端只允许已认证同源页面访问未归档需求',async t=>{
  const {origin,cookie,status,connect}=await fixture(t);
  assert.equal((await status({})).status,403);
  await rejected(connect('add-one',{Origin:origin}));
  await rejected(connect('add-one',{Origin:'http://other.invalid',Cookie:cookie}));
  await rejected(connect('add-one',{Origin:origin,Cookie:cookie,'Sec-Fetch-Site':'cross-site'}));
  for(const id of ['add-old','archive/2026-12-29-add-old','missing'])await rejected(connect(id));
});

test('找不到 tmux 时返回可复制的指引', {skip:!['darwin','linux'].includes(process.platform)},async t=>{
  const {root,status,connect}=await fixture(t);
  const old=process.env.PATH;
  const git=run(root,'which',['git']).stdout;
  fs.symlinkSync(git,path.join(root,'git'));
  try{
    process.env.PATH=root;
    const {data}=await (await status()).json();
    assert.equal(data.ready,false);assert.match(data.command,/tmux -V/);
    await rejected(connect('add-one'));
  }finally{process.env.PATH=old;}
});

test('真实 tmux：工作目录、调整行列、断开重连、需求隔离及显式结束',{timeout:15000},async t=>{
  const {root,status,connect}=await fixture(t);
  const {data}=await (await status()).json();
  if(!data.ready){t.skip(data.message);return;}
  const previousShell=process.env.SHELL;
  process.env.SHELL='/bin/sh';
  t.after(()=>{if(previousShell===undefined)delete process.env.SHELL;else process.env.SHELL=previousShell;});
  const first=await terminal(t,connect,'add-one');
  first.send('input',{data:"export SPECDESK_MARK=one; printf '\\nROOT=%s\\n' \"$PWD\"\r"});
  await first.output(new RegExp(`ROOT=${root.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}`));
  first.send('resize',{cols:92,rows:29});
  first.send('input',{data:"printf '\\nSIZE='; stty size\r"});
  await first.output(/SIZE=28 92/); // tmux reserves one row for its status line.
  await first.close();
  const second=await terminal(t,connect,'add-two');
  second.send('input',{data:"printf '\\nMARK=%s\\n' \"${SPECDESK_MARK:-none}\"\r"});
  await second.output(/MARK=none/);
  const resumed=await terminal(t,connect,'add-one');
  resumed.send('input',{data:"printf '\\nMARK=%s\\n' \"${SPECDESK_MARK:-none}\"\r"});
  await resumed.output(/MARK=one/);
  resumed.send('end');
  await resumed.wait(list=>list.some(m=>m.type==='ended'));
  const fresh=await terminal(t,connect,'add-one');
  fresh.send('input',{data:"printf '\\nFRESH=%s\\n' \"${SPECDESK_MARK:-none}\"\r"});
  await fresh.output(/FRESH=none/);
  fresh.send('end');
  await fresh.wait(list=>list.some(m=>m.type==='ended'));
  second.send('input',{data:"printf '\\nOTHER=%s\\n' alive\r"});
  await second.output(/OTHER=alive/);
  second.send('end');
  await second.wait(list=>list.some(m=>m.type==='ended'));
});

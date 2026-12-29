import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {WebSocketServer} from 'ws';
import {execute} from './core.mjs';
import {fail,run} from './repository.mjs';

const require=createRequire(import.meta.url);
function target(root,id){
  const change=execute(root,'change.show',{id});
  if(change.state!=='active'||change.id!==id)fail('FORBIDDEN','只允许打开未归档需求的终端');
  const dir=path.join(os.tmpdir(),`specdesk-pty-${process.getuid()}`);
  try{fs.mkdirSync(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
  const st=fs.lstatSync(dir);
  if(!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o077))fail('FORBIDDEN','终端会话目录权限不安全');
  const socket=path.join(dir,createHash('sha256').update(`${root}\0${id}`).digest('hex').slice(0,24));
  const existing=fs.lstatSync(socket,{throwIfNoEntry:false});
  if(existing&&(!existing.isSocket()||existing.uid!==process.getuid()))fail('FORBIDDEN','终端套接字不属于当前用户');
  return ['-S',socket,'-f','/dev/null'];
}
export function terminalStatus(root){
  if(!['darwin','linux'].includes(process.platform))return {ready:false,message:'终端目前支持 macOS 和 Linux。'};
  if(run(root,'tmux',['-V'],{strict:false,timeout:2000}).exitCode!==0)return {ready:false,message:'没有找到 tmux。安装后重新打开终端。',command:process.platform==='darwin'?'brew install tmux\ntmux -V':'# Debian / Ubuntu\nsudo apt install tmux\ntmux -V'};
  try{require('node-pty');return {ready:true};}catch{return {ready:false,message:'PTY 组件不可用。请重新安装 SpecDesk 依赖后重试。'};}
}
export function serveTerminals(server,root,allowed){
  const ws=new WebSocketServer({noServer:true,maxPayload:65536});
  function send(client,message){if(client.readyState!==1)return;if(client.bufferedAmount>1024*1024){client.close(1013,'终端输出积压');return;}client.send(JSON.stringify(message));}
  server.on('upgrade',(req,socket,head)=>{
    const reject=()=>socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    try{
      if(!allowed(req)||ws.clients.size>=8)return reject();
      const url=new URL(req.url,'http://localhost');
      if(url.host!=='localhost'||url.pathname!=='/api/terminal')return reject();
      const id=url.searchParams.get('change');
      if(!id||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||id.length>90)return reject();
      const args=target(root,id);
      if(!terminalStatus(root).ready)return reject();
      ws.handleUpgrade(req,socket,head,client=>{
        let tty, ended=false, lastSize='';
        const size=(m)=>Number.isInteger(m.cols)&&m.cols>=2&&m.cols<=500&&Number.isInteger(m.rows)&&m.rows>=2&&m.rows<=200;
        const init=setTimeout(()=>client.close(1008,'没有收到终端尺寸'),5000).unref();
        const guard=setInterval(()=>{try{target(root,id);}catch{client.close(1008,'需求已不可用');}},5000).unref();
        client.on('error',()=>client.terminate());
        client.once('close',()=>{clearTimeout(init);clearInterval(guard);if(tty&&!ended)try{tty.kill();}catch{/* detached */}});
        client.on('message',(raw,binary)=>{
          try{
            if(binary)throw Error();
            const m=JSON.parse(raw.toString());
            if(!tty&&m.type==='open'&&size(m)){
              target(root,id);
              clearTimeout(init);
              const options={...process.env,TERM:'xterm-256color'};delete options.TMUX;delete options.TMUX_PANE;
              tty=require('node-pty').spawn('tmux',[...args,'new-session','-A','-s','requirement','-c',root],{name:'xterm-256color',cols:m.cols,rows:m.rows,cwd:root,env:options});
              tty.onData(data=>send(client,{type:'output',data}));
              tty.onExit(({exitCode})=>{ended=true;send(client,{type:'exit',exitCode});client.close();});
              send(client,{type:'ready'});
            } else if(tty&&!ended&&m.type==='input'&&typeof m.data==='string')tty.write(m.data);
            else if(tty&&!ended&&m.type==='resize'&&size(m)){
              const key=`${m.cols}:${m.rows}`;if(key!==lastSize){lastSize=key;tty.resize(m.cols,m.rows);}
            } else if(tty&&!ended&&m.type==='end'){
              target(root,id);
              run(root,'tmux',[...args,'kill-session','-t','=requirement']);
              send(client,{type:'ended'});client.close();
            } else throw Error();
          }catch{send(client,{type:'error',message:'终端操作失败，请重新打开。'});client.close(1008);}
        });
      });
    }catch{reject();}
  });
  // HTTP close does not close upgraded sockets; release only the attached clients.
  const close=server.close.bind(server);
  server.close=(...args)=>{for(const client of ws.clients)client.terminate();return close(...args);};
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {WebSocketServer} from 'ws';

const require=createRequire(import.meta.url);
const maxClients=8, historyLimit=128*1024;
function localShell(){
  for(const file of [process.env.SHELL,os.userInfo().shell,process.platform==='darwin'?'/bin/zsh':'/bin/bash','/bin/sh']){
    if(!file||!path.isAbsolute(file))continue;
    try{if(!fs.statSync(file).isFile())continue;fs.accessSync(file,fs.constants.X_OK);return file;}catch{/* try next shell */}
  }
  throw Error('没有找到可执行的本机 Shell。');
}
export function terminalStatus(){
  if(!['darwin','linux'].includes(process.platform))return {ready:false,message:'终端目前支持 macOS 和 Linux。'};
  try{require('node-pty');}catch{return {ready:false,message:'PTY 组件不可用。请重新安装 SpecDesk 依赖后重试。'};}
  try{return {ready:true,shell:path.basename(localShell())};}catch(e){return {ready:false,message:e.message};}
}
export function serveTerminal(server,root,allowed,touch){
  const ws=new WebSocketServer({noServer:true,maxPayload:65536});
  let current;
  function send(client,message){
    if(client.readyState!==1)return;
    if(client.bufferedAmount>1024*1024){client.terminate();return;}
    client.send(JSON.stringify(message));
  }
  function finish(session,message,kill=true){
    if(current!==session)return;
    current=undefined;
    for(const client of session.clients){send(client,message);client.close();}
    session.clients.clear();
    if(kill)try{session.tty.kill();}catch{/* process already exited */}
  }
  function attach(client,{cols,rows}){
    if(!current){
      const env={...process.env,TERM:'xterm-256color'};delete env.TMUX;delete env.TMUX_PANE;
      const tty=require('node-pty').spawn(localShell(),['-i'],{name:'xterm-256color',cols,rows,cwd:root,env});
      const session=current={tty,clients:new Set(),history:'',cols,rows};
      tty.onData(data=>{
        session.history=(session.history+data).slice(-historyLimit);
        for(const viewer of session.clients)send(viewer,{type:'output',data});
      });
      tty.onExit(({exitCode})=>finish(session,{type:'exit',exitCode},false));
    }
    const session=current;
    session.clients.add(client);
    if(session.history)send(client,{type:'output',data:session.history});
    send(client,{type:'ready'});
    resize(session,cols,rows);
    return session;
  }
  function resize(session,cols,rows){
    if(cols===session.cols&&rows===session.rows)return;
    session.tty.resize(cols,rows);session.cols=cols;session.rows=rows;
  }
  server.on('upgrade',(req,socket,head)=>{
    const reject=()=>socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    try{
      if(req.url!=='/api/terminal'||!allowed(req)||ws.clients.size>=maxClients||!terminalStatus().ready)return reject();
      ws.handleUpgrade(req,socket,head,client=>{
        let session;
        const size=m=>Number.isInteger(m.cols)&&m.cols>=2&&m.cols<=500&&Number.isInteger(m.rows)&&m.rows>=2&&m.rows<=200;
        const init=setTimeout(()=>client.close(1008,'没有收到终端尺寸'),5000).unref();
        client.on('error',()=>client.terminate());
        client.once('close',()=>{clearTimeout(init);session?.clients.delete(client);});
        client.on('message',(raw,binary)=>{
          try{
            if(binary)throw Error();
            const m=JSON.parse(raw.toString());
            if(!session&&m.type==='open'&&size(m)){
              clearTimeout(init);
              session=attach(client,m);
            }else if(session&&current===session){
              if(m.type==='input'&&typeof m.data==='string')session.tty.write(m.data);
              else if(m.type==='resize'&&size(m))resize(session,m.cols,m.rows);
              else if(m.type==='end')finish(session,{type:'ended'});
              else throw Error();
            }else throw Error();
            touch();
          }catch{send(client,{type:'error',message:session?'终端操作失败，请重新打开。':'无法启动终端，请检查默认 Shell 和 SpecDesk 的 PTY 安装。'});client.close(1008);}
        });
      });
    }catch{reject();}
  });
  const close=server.close.bind(server);
  server.close=(...args)=>{
    if(current)finish(current,{type:'ended'});
    for(const client of ws.clients)client.terminate();
    return close(...args);
  };
}

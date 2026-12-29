import React,{useEffect,useRef,useState} from 'react';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

export default function RequirementTerminal({id,active,onEnd}){
  const mount=useRef(null),socket=useRef(null);
  const [status,setStatus]=useState('正在连接终端…'),[ready,setReady]=useState(false),[attempt,retry]=useState(0),[hint,setHint]=useState('');
  useEffect(()=>{
    const host=mount.current, abort=new AbortController();
    let term,fit,resize,frame,ws,last='',opened=false,final=false;
    setReady(false);setHint('');setStatus('正在连接终端…');
    const stop=(text)=>{if(!abort.signal.aborted){final=true;setReady(false);setStatus(text);}};
    function adjust(){
      if(!term||!host.clientWidth||!host.clientHeight)return;
      fit.fit();
      const cols=Math.min(500,term.cols),rows=Math.min(200,term.rows),key=`${cols}:${rows}`;
      if(cols>=2&&rows>=2&&ws?.readyState===WebSocket.OPEN&&last!==key){ws.send(JSON.stringify({type:opened?'resize':'open',cols,rows}));opened=true;last=key;}
    }
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(adjust);}
    async function start(){
      try{
        const response=await fetch('/api/terminal/status',{signal:abort.signal});
        const {data}=await response.json();
        if(abort.signal.aborted)return;
        if(!response.ok)throw Error('无法读取本机终端状态');
        if(!data.ready){stop(data.message);setHint(data.command||'');return;}
        term=new Terminal({cursorBlink:true,fontSize:13,theme:{background:'#111827',foreground:'#f3f4f6'},scrollback:3000});
        fit=new FitAddon();term.loadAddon(fit);term.open(host);
        const url=new URL('/api/terminal',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';url.searchParams.set('change',id);
        ws=new WebSocket(url);socket.current=ws;
        resize=new ResizeObserver(schedule);resize.observe(host);
        ws.onopen=schedule;
        ws.onmessage=e=>{
          if(abort.signal.aborted)return;
          const m=JSON.parse(e.data);
          if(m.type==='output')term.write(m.data);
          if(m.type==='ready'){setReady(true);setStatus('已连接');if(host.getClientRects().length)term.focus();}
          if(m.type==='ended'){stop('会话已结束');onEnd();}
          if(m.type==='exit')stop(`终端连接已退出（${m.exitCode}）`);
          if(m.type==='error')stop(m.message);
        };
        ws.onclose=()=>{if(!final)stop('连接已断开，可以重新连接。');};
        term.onData(data=>{if(ws.readyState===WebSocket.OPEN&&opened)for(const chunk of data.match(/[\s\S]{1,4000}/gu)||[])ws.send(JSON.stringify({type:'input',data:chunk}));});
      }catch(e){stop(e.message||'终端无法连接');}
    }
    void start();
    return()=>{abort.abort();cancelAnimationFrame(frame);resize?.disconnect();if(ws){ws.onclose=null;ws.close();}term?.dispose();socket.current=null;};
  },[id,attempt,onEnd]);
  return <div className="terminal-body" hidden={!active}>
    <div className="terminal-status" role="status">{status}{!ready&&<button type="button" onClick={()=>retry(n=>n+1)}>重试连接</button>}{ready&&<button type="button" onClick={()=>{if(window.confirm('结束这个需求的 tmux 会话？正在运行的程序也会停止。')&&socket.current?.readyState===WebSocket.OPEN)socket.current.send(JSON.stringify({type:'end'}));}}>结束会话</button>}</div>
    {hint&&<div className="terminal-hint"><pre>{hint}</pre><button type="button" onClick={()=>navigator.clipboard.writeText(hint).catch(()=>{})}>复制命令</button></div>}
    <div className="terminal-screen" aria-label="xterm.js 终端" ref={mount}/>
  </div>;
}

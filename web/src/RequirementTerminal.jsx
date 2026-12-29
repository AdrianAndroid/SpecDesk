import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

export default function RequirementTerminal({toolbar,expanded}){
  const mount=useRef(null),socket=useRef(null);
  const [status,setStatus]=useState('正在启动终端…'),[ready,setReady]=useState(false),[attempt,retry]=useState(0),[hasScreen,setHasScreen]=useState(false);
  useEffect(()=>{
    const host=mount.current, abort=new AbortController();
    let term,fit,resize,frame,ws,last='',opened=false,final=false,acceptInput=false;
    setReady(false);setHasScreen(false);setStatus('正在启动终端…');
    const stop=text=>{acceptInput=false;if(!abort.signal.aborted){final=true;setReady(false);setStatus(text);}};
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
        if(!data.ready){stop(data.message);return;}
        term=new Terminal({cursorBlink:true,fontSize:13,theme:{background:'#171819',foreground:'#f3f4f6'},scrollback:3000,disableStdin:true});
        fit=new FitAddon();term.loadAddon(fit);term.open(host);setHasScreen(true);
        const url=new URL('/api/terminal',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
        ws=new WebSocket(url);socket.current=ws;
        resize=new ResizeObserver(schedule);resize.observe(host);
        ws.onopen=schedule;
        ws.onmessage=e=>{
          if(abort.signal.aborted)return;
          const m=JSON.parse(e.data);
          if(m.type==='output')term.write(m.data);
          if(m.type==='ready')term.write('',()=>{
            if(abort.signal.aborted||final||ws.readyState!==WebSocket.OPEN)return;
            acceptInput=true;term.options.disableStdin=false;setReady(true);setStatus(data.shell);
            if(host.getClientRects().length)term.focus();
          });
          if(m.type==='ended')stop('会话已结束');
          if(m.type==='exit')stop(`Shell 已退出（${m.exitCode}）`);
          if(m.type==='error')stop(m.message);
        };
        ws.onclose=()=>{if(!final)stop('连接已断开，可以重新连接。');};
        term.onData(data=>{if(acceptInput&&ws.readyState===WebSocket.OPEN)for(const chunk of data.match(/[\s\S]{1,4000}/gu)||[])ws.send(JSON.stringify({type:'input',data:chunk}));});
      }catch(e){stop(e.message||'终端无法连接');}
    }
    void start();
    return()=>{abort.abort();cancelAnimationFrame(frame);resize?.disconnect();if(ws){ws.onclose=null;ws.close();}term?.dispose();socket.current=null;};
  },[attempt]);
  return <div className="terminal-body">
    {toolbar&&expanded&&createPortal(<>
      <span className="terminal-status" role="status" title={status}>{status}</span>
      {!ready&&<button type="button" onClick={()=>retry(n=>n+1)}>重试连接</button>}
      {ready&&<button type="button" onClick={()=>{if(window.confirm('结束当前仓库的 Shell 会话？正在运行的前台程序会被中断。')&&socket.current?.readyState===WebSocket.OPEN)socket.current.send(JSON.stringify({type:'end'}));}}>结束会话</button>}
    </>,toolbar)}
    <div className="terminal-screen" aria-label="xterm.js 终端" hidden={!hasScreen} ref={mount}/>
  </div>;
}

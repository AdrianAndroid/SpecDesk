import React,{useEffect,useRef,useState} from 'react';

const fields=[['goal','目标'],['scope','范围'],['nonGoals','非目标'],['acceptance','验收标准'],['summary','总结正文']];
function Value({value}) {return Array.isArray(value)?<ul>{value.length?value.map((s,i)=><li key={i}>{s}</li>):<li>暂无</li>}</ul>:<p>{value||'暂无'}</p>;}
export function DiscussionResult({session}) {
  const {draft,history,review,publication,revision,confirmed,startedAt,sources}=session;
  return <><div className="eyebrow">DISCUSSION RESULT</div><h2>当前讨论结果</h2><p className="discussion-meta" role="status">{publication?'已定稿':'讨论中 · 尚未写入仓库'} · 草稿 v{revision}</p>
    {draft.title&&<h3 className="discussion-title">{draft.title}</h3>}
    {sources.length>0&&<div className="context-block"><h3>发送的引用范围</h3>{sources.map(s=><a key={s.path} href={`?doc=${encodeURIComponent(s.path)}`} target="_blank" rel="noopener noreferrer" title={s.path}>{s.title}</a>)}</div>}
    <div className="context-block discussion-list"><h3>本轮变化</h3><Value value={session.lastChanges||[]}/></div>
    <div className="context-block discussion-list"><h3>明确确认</h3><Value value={confirmed}/></div>
    <div className="context-block discussion-list"><h3>待确认</h3><Value value={draft.openQuestions}/></div>
    {!!draft.suggestions.length&&<div className="context-block discussion-list"><h3>助理建议</h3><Value value={draft.suggestions}/></div>}
    <details key={`draft:${review?.plan.token||''}:${session.showDraft||false}`} className="context-block discussion-list" open={!!review||session.showDraft===true}><summary>完整草稿</summary>{fields.map(([k,name])=><section key={k}><h3>{name}</h3><Value value={draft[k]}/></section>)}</details>
    {history.length>0&&<details className="context-block discussion-list"><summary>修订记录</summary>{history.slice().reverse().map(entry=><details key={entry.revision}><summary>v{entry.revision} · {entry.changes.join('、')}</summary>{fields.map(([k,name])=><section key={k}><h3>{name}</h3><Value value={entry.draft[k]}/></section>)}</details>)}</details>}
    {review&&<div className="context-block discussion-list"><h3>待审阅文件差异</h3>{review.plan.files.map(f=><details key={f.path}><summary>{f.path}</summary><pre>{f.diff}</pre></details>)}</div>}
    {publication&&<div className="context-block discussion-list"><h3>已写入</h3>{publication.written.filter(p=>p.endsWith('.md')).map(p=><a key={p} href={`?doc=${encodeURIComponent(p)}`} target="_blank" rel="noopener noreferrer">{p}</a>)}<small>{startedAt?'已记录开工指令（未执行开发）':'未开工'}</small></div>}
  </>;
}
export async function streamTurn(id,payload,signal,delta) {
  const response=await fetch(`/api/discussions/${id}/turn`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});
  if(!response.ok)throw Error((await response.json()).error?.message||'讨论服务不可用');
  let buf='';const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    while(true){const {done,value}=await reader.read();if(done)break;buf+=value;let end;while((end=buf.indexOf('\n'))>=0){const frame=JSON.parse(buf.slice(0,end));buf=buf.slice(end+1);if(frame.type==='delta')delta(frame.text);else if(frame.type==='done')return frame.data;else if(frame.type==='error')throw Error(frame.error.message);}}
    throw Error('讨论连接已断开；可以重新打开会话检查结果。');
  } finally {await reader.cancel().catch(()=>{});}
}
export function DiscussionChat({session,onUpdate,onSettings,models,onSelect}) {
  const [text,setText]=useState(''),[reply,setReply]=useState(''),[outgoing,setOutgoing]=useState(''),[error,setError]=useState(null);
  const job=useRef(null),end=useRef(null);
  useEffect(()=>()=>job.current?.abort(),[]);
  useEffect(()=>{if(session.messages.length||outgoing)end.current?.scrollIntoView({block:'nearest'});},[session.messages.length,outgoing,reply]);
  async function send(e){
    e.preventDefault();const value=text.trim();if(!value||job.current)return;
    const ctl=new AbortController();job.current=ctl;setError(null);setOutgoing(value);setText('');setReply('');
    try {onUpdate(await streamTurn(session.id,{text:value,revision:session.revision,review:session.review?.plan.token,approvedModel:session.provider.binding??session.provider.model},ctl.signal,fragment=>setReply(v=>v+fragment)));}
    catch(e){setText(value);setError(ctl.signal.aborted?'已停止本轮生成。':e.message);}
    finally {job.current=null;setOutgoing('');setReply('');}
  }
  const history=[...session.messages,...(outgoing?[{role:'user',text:outgoing},{role:'assistant',text:reply||'正在处理…'}]:[])];
  return <section className="chat-panel panel"><header><div><div className="eyebrow">GOVERNANCE ASSISTANT</div><h1>{session.draft.title||session.topic||'讨论新需求'}</h1><small>会话和逐轮草稿只保存在本机。</small></div></header>
    <div className="chat-callout" role="status">{session.provider.ready?<>模型：<strong>{session.provider.model}</strong>{session.provider.target&&<> · {session.provider.target}</>}{session.approvedModel!==(session.provider.binding??session.provider.model)&&<p>对话和右栏列出的文档摘录会发送给该模型。认可后请在聊天里说「允许发送」。</p>}</>:<p>Pi 未启用：{session.provider.reason}。模型配置可在设置中保存；Pi SDK 安装见 README。</p>}<div className="actions"><button type="button" onClick={onSettings} disabled={!!outgoing}>去设置</button>{!!models?.profiles.length&&<select aria-label="会话模型" value={session.modelRef} disabled={!!outgoing} onChange={e=>onSelect(e.target.value)}><option value="env">终端配置</option>{models.profiles.map(p=><option key={p.id} value={p.id}>{p.name} / {p.modelId}</option>)}</select>}</div></div>
    <div className="chat-history" aria-label="讨论消息">{!history.length&&<p className="empty">直接说你想做什么，或问这份文档的要点。草稿会在右栏随讨论更新。</p>}{history.map((m,i)=><div key={i} className={`chat-message ${m.role}`}><b>{m.role==='user'?'你':'治理助理'}</b><p>{m.text}</p>{m.citations?.map(p=><a key={p} href={`?doc=${encodeURIComponent(p)}`} target="_blank" rel="noopener noreferrer">↗ {p}</a>)}</div>)}<div ref={end}/></div>
    {error&&<div className="alert" role="alert">{error}</div>}
    <form className="chat-compose" onSubmit={send}><textarea aria-label="讨论输入" maxLength={8000} rows={2} placeholder="说说你的想法，或说「审阅草稿」…" value={text} onChange={e=>setText(e.target.value)}/>{outgoing?<button type="button" onClick={()=>job.current?.abort()}>停止</button>:<button className="primary" disabled={!text.trim()}>发送</button>}</form>
  </section>;
}

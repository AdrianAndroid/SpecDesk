import React,{useId,useRef,useState} from 'react';

export function ArchitecturePrompt({api}){
  const dialog=useRef(null), title=useId();
  const [settings,setSettings]=useState(null),[draft,setDraft]=useState(null),[review,setReview]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
  async function run(action){
    setBusy(true);setError('');setCopied(false);
    try {await action();} catch(e) {setError(e.message||'操作失败');} finally {setBusy(false);}
  }
  function open(){
    setSettings(null);setDraft(null);setReview(null);
    dialog.current.showModal();
    void run(async()=>setSettings(await api('architecture.prompt')));
  }
  function preview(mode){
    const args={mode,baseVersion:settings.version,...(mode==='save'?{prompt:draft}:{})};
    void run(async()=>setReview({args,plan:await api('architecture.prompt.configure',args)}));
  }
  function apply(){
    void run(async()=>{
      await api('architecture.prompt.configure',review.args,'apply',review.plan.token);
      setReview(null);setDraft(null);setSettings(null);
      setSettings(await api('architecture.prompt'));
    });
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={open}>AI 提示词</button>
    <dialog ref={dialog} aria-labelledby={title} onCancel={e=>{if(busy)e.preventDefault();}}>
      <div className="dialog-head"><h2 id={title}>架构维护提示词</h2><button type="button" aria-label="关闭提示词" disabled={busy} onClick={()=>dialog.current.close()}>×</button></div>
      <div className="dialog-body">
        {error&&<p className="alert" role="alert">{error}</p>}
        {!settings&&busy&&<p role="status">正在读取提示词…</p>}
        {settings&&<><p className="muted">当前使用：{settings.custom?'项目自定义':'默认提示词'}</p>
          {review?<><p>确认后将更新 <code>{settings.path}</code>。</p>{review.plan.files.map(f=><pre key={f.path}>{f.diff}</pre>)}</>:draft!==null?<textarea aria-label="编辑提示词" rows={14} maxLength={12000} value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy}/>:<pre style={{whiteSpace:'pre-wrap'}} tabIndex={0}>{settings.prompt}</pre>}
        </>}
      </div>
      <div className="dialog-footer">
        {review?<><button disabled={busy} onClick={()=>{setReview(null);setError('');}}>返回</button><button className="primary" disabled={busy} onClick={apply}>确认并保存</button></>:draft!==null?<><button disabled={busy} onClick={()=>{setDraft(null);setError('');}}>取消编辑</button><button className="primary" disabled={busy||!draft.trim()||draft===settings.prompt} onClick={()=>preview('save')}>保存</button></>:<>
          {settings&&<><button disabled={busy} onClick={()=>{setDraft(settings.prompt);setCopied(false);}}>编辑</button>{settings.custom&&<button disabled={busy} onClick={()=>preview('reset')}>恢复默认</button>}</>}
          <button disabled={busy} onClick={()=>dialog.current.close()}>关闭</button>
          {settings&&<button className="primary" disabled={busy} onClick={()=>run(async()=>{await navigator.clipboard.writeText(settings.prompt);setCopied(true);})}>{copied?'已复制':'复制提示词'}</button>}
        </>}
      </div>
    </dialog>
  </>;
}

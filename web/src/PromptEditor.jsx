import React,{useId,useRef,useState} from 'react';

const labels = {
  startup: '项目启动',
  skillCreate: '新建 Skill',
  skillRepair: '修复 Skill',
  skillAdd: '添加 Skill',
  create: '首次架构分析',
  organize: '架构整理',
  repair: '架构修复',
  maintain: '架构维护',
};

export function PromptEditor({api, scenario, clip, onError, initial = 'startup'}){
  const [selection,setSelection] = useState(initial);
  const automatic = Boolean(scenario);
  const operation = automatic ? 'architecture.prompt' : 'prompt.get';
  const configure = automatic ? 'architecture.prompt.configure' : 'prompt.configure';
  const dialog=useRef(null), title=useId();
  const [settings,setSettings]=useState(null),[draft,setDraft]=useState(null),[review,setReview]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
  async function run(action){
    setBusy(true);setError('');setCopied(false);
    try {await action();} catch(e) {setError(e.message||'操作失败');} finally {setBusy(false);}
  }
  function load(value){
    setSelection(value);
    setSettings(null);
    void run(async()=>setSettings(await api(operation, automatic ? {} : {scenario:value})));
  }
  function open(){
    setSettings(null);setDraft(null);setReview(null);
    dialog.current.showModal();
    load(initial);
  }
  function preview(mode){
    const args={mode,baseVersion:settings.version,...(automatic?{}:{scenario:selection}),...(mode==='save'?{prompt:draft}:{})};
    void run(async()=>setReview({args,plan:await api(configure,args)}));
  }
  function apply(){
    void run(async()=>{
      await api(configure,review.args,'apply',review.plan.token);
      setReview(null);setDraft(null);setSettings(null);
      setSettings(await api(operation, automatic ? {} : {scenario:selection}));
    });
  }
  return <>
    {scenario && <button type="button" className="primary" disabled={busy}
      onClick={() => api('architecture.prompt').then(data => clip(data.copyText), onError)}>
      复制{labels[scenario]}提示词
    </button>}
    <button type="button" aria-haspopup="dialog" onClick={open}>{automatic ? '查看与编辑' : '提示词设置'}</button>
    <dialog ref={dialog} aria-labelledby={title} onCancel={e=>{if(busy)e.preventDefault();}}>
      <div className="dialog-head"><h2 id={title}>{automatic ? labels[settings?.scenario || scenario] + '提示词' : '项目提示词设置'}</h2><button type="button" aria-label="关闭提示词" disabled={busy} onClick={()=>dialog.current.close()}>×</button></div>
      <div className="dialog-body">
        {!automatic && <label>任务类型
          <select value={selection} disabled={busy || draft!==null || Boolean(review)} onChange={e=>load(e.target.value)}>
            {Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>}
        {error&&<p className="alert" role="alert">{error}</p>}
        {!settings&&busy&&<p role="status">正在读取提示词…</p>}
        {settings&&<><p className="muted">{settings.custom?'项目自定义':'默认提示词'} · 编辑仅修改正文。使用时自动附带项目路径和当前任务信息。</p>
          {review?<><p>确认后将更新 <code>{settings.path}</code>。</p>{review.plan.files.map(f=><pre key={f.path}>{f.diff}</pre>)}</>:draft!==null?<textarea aria-label="编辑提示词" rows={14} maxLength={12000} value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy}/>:<pre style={{whiteSpace:'pre-wrap'}} tabIndex={0}>{settings.copyText}</pre>}
        </>}
      </div>
      <div className="dialog-footer">
        {review?<><button disabled={busy} onClick={()=>{setReview(null);setError('');}}>返回</button><button className="primary" disabled={busy} onClick={apply}>确认并保存</button></>:draft!==null?<><button disabled={busy} onClick={()=>{setDraft(null);setError('');}}>取消编辑</button><button className="primary" disabled={busy||!draft.trim()||draft===settings.prompt} onClick={()=>preview('save')}>保存</button></>:<>
          {settings&&<><button disabled={busy} onClick={()=>{setDraft(settings.prompt);setCopied(false);}}>编辑</button>{settings.custom&&<button disabled={busy} onClick={()=>preview('reset')}>恢复默认</button>}</>}
          <button disabled={busy} onClick={()=>dialog.current.close()}>关闭</button>
          {settings && !['skillAdd','skillRepair'].includes(settings.scenario) && <button className="primary" disabled={busy} onClick={()=>run(async()=>{await navigator.clipboard.writeText(settings.copyText);setCopied(true);})}>{copied?'已复制':'复制提示词'}</button>}
        </>}
      </div>
    </dialog>
  </>;
}

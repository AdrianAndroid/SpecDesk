import React,{useEffect,useRef,useState} from 'react';
import './model-settings.css';

const empty={name:'',baseUrl:'',modelId:'',apiKey:'',removeKey:false};
export function ModelSettings({data,onClose,onSave,onTest,onDefault}) {
  const dialog=useRef(null);
  const [form,setForm]=useState(null),[message,setMessage]=useState(null),[busy,setBusy]=useState(false);
  useEffect(()=>{dialog.current.showModal();},[]);
  const begin=profile=>{setForm({...empty,...profile});setMessage(null);};
  function update(k,v){setForm(f=>({...f,[k]:v}));setMessage(null);}
  async function act(fn,success){if(busy)return;setBusy(true);setMessage(null);try{await fn();setMessage({text:success});}catch(e){setMessage({text:e.message,error:true});}finally{setBusy(false);}}
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)onClose();}} aria-labelledby="models-title">
    <div className="dialog-head"><div><div className="eyebrow">LOCAL SETTINGS</div><h2 id="models-title">设置 / 模型供应商</h2></div><button aria-label="关闭设置" disabled={busy} onClick={onClose}>×</button></div>
    <div className="dialog-body">
      <p className="muted">本机保存 · 所有仓库共用。更换默认项只影响新会话。</p>
      <div className="model-list">{data.profiles.length===0&&<p>暂无模型配置</p>}{data.profiles.map(p=><div className="model-row" key={p.id}><div><strong>{p.name}</strong><small>{p.modelId} · {p.hasKey?'已保存 API Key':'无 API Key'}</small></div><div className="actions">{data.defaultId===p.id?<span className="badge">默认</span>:<button disabled={busy} onClick={()=>act(()=>onDefault(p.id),'已设为默认')}>设为默认</button>}<button disabled={busy} onClick={()=>begin(p)}>编辑</button></div></div>)}</div>
      {!form&&<button className="primary" disabled={busy} onClick={()=>begin()}>＋ 添加 OpenAI 兼容供应商</button>}
      {form&&<form id="model-profile" className="model-form" onSubmit={e=>{e.preventDefault();void act(async()=>{await onSave(form);setForm(null);},'已保存在本机');}}>
        <label>显示名称<input required maxLength={100} value={form.name} disabled={busy} onChange={e=>update('name',e.target.value)}/></label>
        <label>Base URL<input required type="url" value={form.baseUrl} disabled={busy} placeholder="https://api.example.com/v1" onChange={e=>update('baseUrl',e.target.value)}/></label>
        <label>模型 ID<input required maxLength={180} value={form.modelId} disabled={busy} onChange={e=>update('modelId',e.target.value)}/></label>
        <label>API Key<input type="password" autoComplete="off" disabled={busy||form.removeKey} value={form.apiKey} placeholder={form.hasKey?'已配置，留空保留原 Key':'服务不需要 Key 时可留空'} onChange={e=>update('apiKey',e.target.value)}/></label>
        {form.hasKey&&<><label className="remove-key"><input type="checkbox" disabled={busy} checked={form.removeKey} onChange={e=>{update('removeKey',e.target.checked);update('apiKey','');}}/> 移除已保存的 API Key</label><p className="muted">更换 Base URL 时，请重新填写 Key，或明确移除旧 Key。</p></>}
        <p className="muted">测试仅发送固定测试消息，不发送对话或仓库内容。</p>
      </form>}
      {message&&<div className={message.error?'alert':'notice'} role={message.error?'alert':'status'}>{message.text}</div>}
    </div>
    {form&&<div className="dialog-footer"><button disabled={busy} onClick={()=>act(()=>onTest(form),'流式连接测试成功')}>测试连接</button><button disabled={busy} onClick={()=>{setForm(null);setMessage(null);}}>取消</button><button className="primary" form="model-profile" disabled={busy}>保存</button></div>}
  </dialog>;
}

import React, {useEffect,useRef,useState} from 'react';
import './document-index.css';

const all = '';
const directoryStatus = {missing:'目录不存在',invalid:'目录不可读取',excluded:'属于专属栏目'};
const directoryLabel = source => `${source.path}/${source.default?'（默认）':''}`;

export function DocumentIndex({index,api,listPaths,onUpdate}) {
  const [selected,setSelected] = useState(all);
  const [form,setForm] = useState(null);
  const [pending,setPending] = useState(false);
  const [notice,setNotice] = useState('');
  const dialog = useRef(null);
  const open = form !== null;
  useEffect(()=>{
    const el=dialog.current;
    if(open&&!el.open)el.showModal();
    if(!open&&el.open)el.close();
  },[open]);
  const active = index.sources.find(source=>source.path===selected);
  const paths = active ? index.paths.filter(p=>p.startsWith(`${active.path}/`)) : index.paths;
  const choose = (mode,value='') => setForm({mode,value,plan:null,error:null});
  const revise = value => setForm(f=>({...f,value,plan:null,error:null}));
  async function submit(e) {
    e.preventDefault();
    if(!form.mode||pending)return;
    const {mode,value,plan}=form;
    const args=mode==='limit'?{mode,limit:/^\d+$/.test(value)?Number(value):null}:{mode,path:value};
    setPending(true);
    try {
      if(!plan) {
        const preview=await api('doc.scan.configure',args);
        setForm(f=>({...f,plan:preview,error:null}));
      } else {
        await api('doc.scan.configure',args,'apply',plan.token);
        setForm(null);
        setNotice('扫描设置已保存');
        onUpdate(await api('doc.index'));
        if(mode==='add')setSelected(value.replace(/\/$/,''));
        else if(mode==='remove')setSelected(p=>p===value?all:p);
      }
    } catch(error) {
      if(!dialog.current?.open) setNotice(error.message);
      else setForm(f=>f&&({...f,plan:null,error:error.message}));
    } finally {setPending(false);}
  }
  return <>
    {notice&&<p role="status" className="scan-message">{notice}</p>}
    {index.truncated&&<p className="scan-message">已收录 {index.limit.toLocaleString('zh-CN')} 篇扫描文档，列表已截断。可在「管理扫描目录」中调整上限。</p>}
    {index.partial&&<p className="scan-message">已触及遍历保护或目录无法读取，索引可能不完整。</p>}
    {index.legacyDirectory&&<p className="scan-message">旧目录 <code>{index.legacyDirectory}/</code> 中还有未纳入扫描的文档。文件没有移动，可手动添加该目录。</p>}
    <div className="scan-grid">
      <section className="scan-folders" aria-label="目录筛选">
        <div className="scan-heading"><h3>目录</h3><button onClick={()=>choose(null)}>管理扫描目录</button></div>
        <button aria-pressed={!active} onClick={()=>setSelected(all)}>全部文档</button>
        {index.sources.map(source=><button key={source.path} aria-pressed={active?.path===source.path} onClick={()=>setSelected(source.path)}>
          {directoryLabel(source)}{directoryStatus[source.status]&&<small>{directoryStatus[source.status]}</small>}
        </button>)}
      </section>
      <section className="scan-results" aria-label="文档列表">
        <div className="scan-heading"><h3>文档列表{active?` / ${active.path}/`:''}</h3><small>{paths.length} 篇</small></div>
        {paths.length?listPaths(paths):<p className="empty">该范围内没有已收录的文档</p>}
      </section>
    </div>
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!pending)setForm(null);}}>{form&&<form onSubmit={submit}>
      <div className="dialog-head"><div><div className="eyebrow">DOCUMENT INDEX</div><h2>管理扫描目录</h2></div><button type="button" aria-label="关闭扫描目录管理" onClick={()=>setForm(null)} disabled={pending}>×</button></div>
      <div className="dialog-body">
        {!form.mode?<>
          <div className="scan-settings">{index.sources.map(source=><div key={source.path}><span>{directoryLabel(source)} {directoryStatus[source.status]}</span>{!source.default&&<button type="button" aria-label={`移除 ${source.path}/`} onClick={()=>choose('remove',source.path)}>移除</button>}</div>)}</div>
          <div className="actions"><button type="button" onClick={()=>choose('add',index.legacyDirectory||'')}>添加目录</button><button type="button" onClick={()=>choose('limit',String(index.limit))}>修改扫描文档上限（当前 {index.limit.toLocaleString('zh-CN')}）</button></div>
        </>:<>
          {form.mode==='add'&&<label>仓库相对路径<input value={form.value} onChange={e=>revise(e.target.value)} placeholder="如 docs/" disabled={pending} readOnly={!!form.plan} aria-invalid={!!form.error}/></label>}
          {form.mode==='remove'&&<p>从扫描列表移除 <code>{form.value}/</code>，不会删除文件。</p>}
          {form.mode==='limit'&&<label>扫描文档上限<input inputMode="numeric" value={form.value} onChange={e=>revise(e.target.value)} disabled={pending} readOnly={!!form.plan} aria-invalid={!!form.error}/></label>}
          {form.error&&<p className="alert" role="alert">{form.error}</p>}
          {form.plan&&<div aria-label="索引变化预览">
            <p>扫描上限：{form.plan.index.oldLimit} → {form.plan.index.newLimit}</p>
            <p>新增 {form.plan.index.added.length} 篇，移出 {form.plan.index.removed.length} 篇。确认前不会写入配置。</p>
            {form.plan.index.truncated&&<p>新索引仍超过收录上限。</p>}
            {form.plan.index.partial&&<p>已触及遍历保护或目录无法读取，预览可能不完整。</p>}
            {(form.plan.index.added.length>0||form.plan.index.removed.length>0)&&<pre>{[...form.plan.index.added.map(p=>`+ ${p}`),...form.plan.index.removed.map(p=>`- ${p}`)].join('\n')}</pre>}
          </div>}
        </>}
      </div>
      <div className="dialog-footer"><button type="button" disabled={pending} onClick={()=>setForm(null)}>{form.mode?'取消':'关闭'}</button>{form.mode&&<><button type="button" disabled={pending} onClick={()=>form.plan?revise(form.value):choose(null)}>{form.plan?'返回修改':'返回管理'}</button><button className="primary" disabled={pending}>{pending?'处理中…':form.plan?'确认保存':'预览'}</button></>}</div>
    </form>}</dialog>
  </>;
}

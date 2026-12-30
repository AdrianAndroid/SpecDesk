import React, {useEffect,useRef,useState} from 'react';
import MarkdownIt from 'markdown-it';
import './project-skills.css';

const labels={enabled:'已启用',disabled:'未启用',repair:'待修正',broken:'引用异常'};
const markdown=new MarkdownIt({html:false});
markdown.renderer.rules.image=(tokens,i)=>markdown.utils.escapeHtml(tokens[i].content);
const titleOf=skill=>skill?.meta?.title||skill?.id;
const entry='SKILL.md';

export function ProjectSkills({api,refresh}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,reload]=useState(0);
  const [form,setForm]=useState(null),[pending,setPending]=useState(false);
  const [file,setFile]=useState(entry),[shown,setShown]=useState(null),[fileError,setFileError]=useState('');
  const dialog=useRef(null), opener=useRef(null), promptSeq=useRef(0);
  const [copied,setCopied]=useState(false),[promptPending,setPromptPending]=useState(false);
  const fields=form?.fields, kind=form?.kind, plan=form?.plan;
  const skill=data?.skills.find(row=>row.id===fields?.id);
  const reader=kind==='read'||kind==='edit', reading=kind==='read', disabling=kind==='configure'&&!fields.enabled;
  const visible=Boolean(form);
  useEffect(()=>{
    let live=true;setError('');api('skill.list').then(r=>{if(live)setData(r);},e=>{if(live)setError(e.message);});return()=>{live=false;};
  },[api,refresh,revision]);
  useEffect(()=>{
    if(!reading)return;
    setShown(null);setFileError('');if(!skill?.files.includes(file))return;
    let live=true;api('skill.file',{id:skill.id,file}).then(r=>{if(live)setShown(r);},e=>{if(live)setFileError(e.message);});return()=>{live=false;};
  },[api,reading,file,skill,refresh,revision]);
  useEffect(()=>{
    if(visible&&!dialog.current.open)dialog.current.showModal();
    else if(!visible&&dialog.current.open){dialog.current.close();opener.current?.focus({preventScroll:true});}
  },[visible]);
  useEffect(()=>{dialog.current?.querySelector('.skill-dialog-body')?.scrollTo(0,0);},[kind,plan,file]);
  function open(kind,fields={}){
    promptSeq.current++;opener.current=document.activeElement;setCopied(false);setPromptPending(false);setForm({kind,fields});
    if(kind==='read'){setFile(skillEntry(fields));setShown(null);setFileError('');}
  }
  function skillEntry(fields){const files=data?.skills.find(row=>row.id===fields.id)?.files;return files?.includes(entry)?entry:files?.[0]||entry;}
  const patch=next=>{if(!pending)setForm(f=>({...f,fields:{...f.fields,...next},plan:null,error:''}));};
  const read=(id,name=entry)=>{setFile(name);setShown(null);setFileError('');setForm({kind:'read',fields:{id}});};
  async function preview(kind,fields){
    setPending(true);
    try{
      const result=await api(`skill.${kind}`,fields);
      setForm(f=>({...f,plan:result,op:`skill.${kind}`,args:fields,error:''}));
    }catch(e){setForm(f=>({...f,error:e.message}));}finally{setPending(false);}
  }
  async function scan(){
    if(pending)return;
    promptSeq.current++;setPending(true);setCopied(false);setPromptPending(false);
    try{const result=await api('skill.scan',{directory:fields.directory.trim()});setForm(f=>({...f,fields:{...f.fields,scan:result,selected:[],prompt:'',promptError:''},error:''}));}
    catch(e){setForm(f=>({...f,error:e.message}));}finally{setPending(false);}
  }
  function changeDirectory(directory){
    if(pending)return;
    promptSeq.current++;setCopied(false);setPromptPending(false);
    setForm(f=>({...f,fields:{...f.fields,directory,scan:null,selected:[],prompt:'',promptError:''},error:''}));
  }
  function toggleCandidate(path,checked){
    if(pending||promptPending)return;
    const selected=checked?[...fields.selected,path]:fields.selected.filter(p=>p!==path),seq=++promptSeq.current;
    setCopied(false);setForm(f=>({...f,fields:{...f.fields,selected,prompt:'',promptError:''},error:''}));
    if(!selected.length){setPromptPending(false);return;}
    setPromptPending(true);
    api('skill.addPrompt',{directory:fields.scan.directory,paths:selected}).then(
      result=>{if(seq===promptSeq.current)setForm(f=>f?.kind==='scan'?{...f,fields:{...f.fields,prompt:result.prompt,promptError:''}}:f);},
      e=>{if(seq===promptSeq.current)setForm(f=>f?.kind==='scan'?{...f,fields:{...f.fields,promptError:e.message}}:f);}
    ).finally(()=>{if(seq===promptSeq.current)setPromptPending(false);});
  }
  async function copyAddPrompt(){
    if(!fields?.prompt||promptPending)return;
    try{await navigator.clipboard.writeText(fields.prompt);setCopied(true);}
    catch{setForm(f=>f?.kind==='scan'?{...f,error:'无法访问剪贴板，请手动选中文字复制。'}:f);}
  }
  const prompt=kind==='createPrompt'||kind==='repairPrompt';
  const [template,setTemplate] = useState('');
  const [promptSettings,setPromptSettings]=useState(null),[promptDraft,setPromptDraft]=useState(null),[promptReview,setPromptReview]=useState(null);
  useEffect(() => {
    if (!prompt) return;
    let live = true;
    const scenario = kind === 'createPrompt' ? 'skillCreate' : 'skillRepair';
    setTemplate('');setPromptSettings(null);setPromptDraft(null);setPromptReview(null);
    api('prompt.get', {scenario, id:fields.id}).then(
      result => { if (live) {setTemplate(result.copyText);setPromptSettings(result);} },
      error => { if (live) setForm(current => current && {...current,error:error.message}); }
    );
    return () => { live = false; };
  }, [api, prompt, kind, fields?.id]);
  async function copyPrompt(){
    try{await navigator.clipboard.writeText(template);setCopied(true);}
    catch{setForm(f=>({...f,error:'无法访问剪贴板，请手动选中文字复制。'}));}
  }
  const scenario=kind==='createPrompt'?'skillCreate':'skillRepair';
  async function previewPrompt(mode){
    setPending(true);
    try{
      const args={scenario,mode,baseVersion:promptSettings.version,...(mode==='save'?{prompt:promptDraft}:{})};
      const plan=await api('prompt.configure',args);
      setPromptReview({args,plan});
    }catch(e){setForm(f=>({...f,error:e.message}));}finally{setPending(false);}
  }
  async function applyPrompt(){
    setPending(true);
    try{
      await api('prompt.configure',promptReview.args,'apply',promptReview.plan.token);
      setPromptReview(null);setPromptDraft(null);setPromptSettings(null);setTemplate('');
      const result=await api('prompt.get',{scenario,id:fields.id});
      setTemplate(result.copyText);setPromptSettings(result);
      setNotice('已保存提示词');
    }catch(e){setForm(f=>({...f,error:e.message}));}finally{setPending(false);}
  }
  function configure(row){
    const values={id:row.id,enabled:!row.config?.enabled,scope:row.config?.scope||'when',when:row.config?.when||''};
    open('configure',values);if(!values.enabled)void preview('configure',values);
  }
  async function submit(e){
    e.preventDefault();if(pending||reading)return;
    if(kind==='scan'){if(!fields.scan)await scan();return;}
    if(!plan){if(!disabling&&!prompt)await preview(kind,fields);return;}
    setPending(true);
    try{
      await api(form.op,form.args,'apply',plan.token);
      if(kind==='edit')read(fields.id,fields.file);else setForm(null);
      setNotice({edit:'已保存正文',configure:fields.enabled?'已启用 Skill':'已禁用 Skill'}[kind]);
      reload(n=>n+1);
    }catch(e){setForm(f=>({...f,plan:null,error:e.message}));}finally{setPending(false);}
  }
  function navigateLink(e){
    const a=e.target.closest('a');if(!a)return;e.preventDefault();
    const href=a.getAttribute('href');if(!href||/^(?:[a-z]+:|\/|#)/i.test(href))return;
    try{
      const base=new URL(file,'https://skill.invalid/'),next=new URL(href,base);
      const name=decodeURIComponent(next.pathname.slice(1));if(next.hostname==='skill.invalid'&&skill.files.includes(name))setFile(name);
    }catch{/* Unavailable links never leave the package. */}
  }
  const title=({read:titleOf(skill)||fields?.id,createPrompt:'新建 Skill 提示词',repairPrompt:'修复 Skill 提示词',scan:'扫描并添加 Skill',edit:'编辑 Markdown',configure:`${fields?.enabled?'启用':'禁用'}「${titleOf(skill)||fields?.id}」`})[kind];
  const action=plan?({edit:'确认保存',configure:fields.enabled?'确认启用':'确认禁用'})[kind]:({edit:'预览差异',configure:'预览变更'})[kind];
  const current=shown?.file===file?shown:null;
  return <>
    <section className="panel project-skills">
      <header><h2>项目 Skill <small>{data?.skills.length}</small></h2><div className="actions"><button onClick={()=>open('scan',{directory:''})}>扫描并添加</button><button className="primary" disabled={!data} onClick={()=>open('createPrompt')}>新建提示词</button></div></header>
      {notice&&<p className="skill-notice" role="status">{notice}</p>}
      {error&&<div className="alert" role="alert">{error}</div>}
      {!data&&!error&&<p className="empty" role="status">正在读取项目 Skill…</p>}
      {data?.skills.length===0&&<p className="empty">还没有项目 Skill。可扫描并生成添加提示词，也可使用新建提示词创建项目规则。</p>}
      <div className="rows">{data?.skills.map(row=><div className="skill-row" key={row.id}>
        <strong title={titleOf(row)}>{titleOf(row)}</strong>
        <span className={`badge ${row.status==='enabled'?'complete':''}`}>{labels[row.status]}</span>
        <div className="actions"><button disabled={!row.files.length} onClick={()=>open('read',{id:row.id})}>预览</button>{['repair','broken'].includes(row.status)&&<button onClick={()=>open('repairPrompt',{id:row.id})}>修复提示词</button>}<button disabled={!row.config?.enabled&&row.status!=='disabled'} onClick={()=>configure(row)}>{row.config?.enabled?'禁用':'启用'}</button></div>
      </div>)}</div>
    </section>
    <dialog aria-labelledby="skill-dialog-title" className={`project-skills-dialog ${reader||kind==='scan'?'skill-dialog-wide':kind==='configure'?'skill-dialog-small':''}`} ref={dialog} onCancel={e=>{e.preventDefault();if(!pending)setForm(null);}}>
      {form&&<form onSubmit={submit}>
        <header className="skill-dialog-head"><div><h2 id="skill-dialog-title">{title}</h2>{reading&&skill&&<span className={`badge ${skill.status==='enabled'?'complete':''}`}>{labels[skill.status]}</span>}</div><button type="button" disabled={pending} aria-label="关闭弹窗" onClick={()=>setForm(null)}>×</button></header>
        <div className="skill-dialog-body">
          {form.error&&<p className="alert" role="alert">{form.error}</p>}
          {prompt?(promptReview?<>
            <p>确认后将更新 <code>{promptSettings.path}</code>。</p>
            {promptReview.plan.files.map(f=><pre key={f.path} className="skill-code">{f.diff}</pre>)}
          </>:promptDraft!==null?
            <textarea aria-label="编辑提示词" className="skill-editor" rows={14} maxLength={12000} value={promptDraft} onChange={e=>setPromptDraft(e.target.value)} disabled={pending}/>
          :<pre className="skill-code">{template}</pre>):reading?<>
            {skill&&(skill.config?.enabled||skill.meta?.description)&&<p className="skill-hint">{skill.config?.enabled?`适用：${skill.config.scope==='all'?'全仓库适用':skill.config.when}`:skill.meta.description}</p>}
            {skill?.files.length>1&&<label>包内文件<select value={file} onChange={e=>setFile(e.target.value)}>{skill.files.map(name=><option key={name}>{name}</option>)}</select></label>}
            {fileError?<p className="alert" role="alert">{fileError}</p>:!current?<p className="muted" role="status">正在读取文件…</p>:current.content===null?<p className="muted">只读附件 · {current.size} 字节</p>:current.editable&&!(file===entry&&skill?.status==='repair')?<article className="markdown skill-prose" onClick={navigateLink} dangerouslySetInnerHTML={{__html:markdown.render(file===entry?current.content.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,''):current.content)}}/>:<pre className="skill-code">{current.content}</pre>}
          </>:disabling?<>
            <p>禁用后，项目配置会将这条规则标记为停用。文件仍保留，可以预览和编辑。</p>
            {pending&&!plan&&<p className="muted" role="status">正在读取配置差异…</p>}
            {plan&&<details className="skill-fold"><summary>查看配置差异</summary>{plan.files?.map(f=><pre key={f.path} className="skill-code">{f.diff}</pre>)}</details>}
          </>:plan?<>
            {plan.files?.map(f=><pre key={f.path} className="skill-code">{f.diff}</pre>)}
          </>:kind==='scan'?<>
            <label>本机目录绝对路径<input required value={fields.directory} onChange={e=>changeDirectory(e.target.value)} placeholder="/path/to/skills"/></label>
            {fields.scan&&<>
              <p>找到 {fields.scan.candidates.length} 个 Skill{fields.scan.partial?'（已达扫描上限，可指定更小的目录）':''}{fields.selected.length?`，已选 ${fields.selected.length} 项`:''}</p>
              {fields.scan.candidates.length?<div className="skill-candidates">{fields.scan.candidates.map(row=><label key={row.path} className={row.blocked?'skill-candidate blocked':'skill-candidate'}>
                <input type="checkbox" disabled={row.blocked||pending||promptPending} checked={fields.selected.includes(row.path)} onChange={e=>toggleCandidate(row.path,e.target.checked)}/>
                <span><strong>{row.title}</strong><small>{row.path}{row.conflict?' · ID 冲突，需先确认':''}{row.diagnostic?` · ${row.diagnostic}`:''}</small></span>
              </label>)}</div>:<p className="muted">这个目录中没有找到含 SKILL.md 的 Skill。</p>}
              <div className="skill-prompt" aria-live="polite">
                {promptPending?<p className="muted" role="status">正在生成添加提示词…</p>:fields.promptError?<p className="alert" role="alert">{fields.promptError}</p>:fields.prompt?<>
                  <p className="skill-hint">将提示词交给所用的 Agent，核对目标后确认添加。完成后回到本页点击「刷新」查看；新增 Skill 默认未启用。</p>
                  <pre className="skill-code skill-prompt-text" tabIndex="0">{fields.prompt}</pre>
                </>:<p className="skill-hint">勾选要添加的 Skill，这里会生成可复制的提示词。</p>}
              </div>
            </>}
            <p className="skill-hint">扫描和生成提示词都不写入仓库。</p>
          </>:<>
            {kind==='edit'&&<label>{fields.file}<textarea className="skill-editor" value={fields.content} onChange={e=>patch({content:e.target.value})}/></label>}
            {kind==='configure'&&<>
              <label>适用范围<select value={fields.scope} onChange={e=>patch({scope:e.target.value})}><option value="when">按场景阅读</option><option value="all">全仓库适用</option></select></label>
              {fields.scope!=='all'&&<label>什么时候读<input required maxLength={300} value={fields.when} onChange={e=>patch({when:e.target.value})}/></label>}
            </>}
            {kind==='edit'&&fields.file!==entry&&<p className="skill-hint">只保存当前包内的 Markdown，不改原包。</p>}
          </>}
        </div>
        <footer className="skill-dialog-foot">
          {prompt?(promptReview?<><button type="button" disabled={pending} onClick={()=>{setPromptReview(null);setForm(f=>({...f,error:''}));}}>返回</button><button type="button" className="primary" disabled={pending} onClick={applyPrompt}>{pending?'保存中…':'确认并保存'}</button></>:promptDraft!==null?<><button type="button" disabled={pending} onClick={()=>{setPromptDraft(null);setForm(f=>({...f,error:''}));}}>取消编辑</button><button type="button" className="primary" disabled={pending||!promptDraft.trim()||promptDraft===promptSettings.prompt} onClick={()=>previewPrompt('save')}>保存</button></>:<><button type="button" onClick={()=>fields.back?read(fields.id,file):setForm(null)}>{fields.back?'返回正文':'关闭'}</button><button type="button" disabled={pending} onClick={()=>{setPromptDraft(promptSettings.prompt);setCopied(false);}}>编辑</button><button type="button" className="primary" disabled={!template} onClick={copyPrompt}>{copied?'已复制':'复制提示词'}</button></>):reading?<><button type="button" onClick={()=>{setCopied(false);setForm({kind:'repairPrompt',fields:{id:fields.id,back:true}});}}>修复提示词</button><button type="button" onClick={()=>setForm(null)}>关闭</button><button type="button" className="primary" disabled={!current?.editable} onClick={()=>setForm({kind:'edit',fields:{id:fields.id,file,version:current.version,content:current.content}})}>编辑 Markdown</button></>:kind==='scan'?<>
            <button type="button" onClick={()=>{promptSeq.current++;setPromptPending(false);setForm(null);}}>关闭</button>
            {!fields.scan?<button className="primary" disabled={pending}>{pending?'扫描中…':'扫描'}</button>:<>
              <button type="button" disabled={pending} onClick={scan}>{pending?'扫描中…':'重新扫描'}</button>
              <button type="button" className="primary" disabled={pending||promptPending||!fields.prompt} onClick={copyAddPrompt}>{promptPending?'生成中…':copied?'已复制':'复制提示词'}</button>
            </>}
          </>:<>
            <button type="button" disabled={pending} onClick={()=>kind==='edit'?read(fields.id,fields.file):setForm(null)}>{kind==='edit'?'返回正文':'取消'}</button>
            {plan&&!disabling&&<button type="button" disabled={pending} onClick={()=>setForm(f=>({...f,plan:null,error:''}))}>返回编辑</button>}
            {disabling&&!plan&&form.error?<button type="button" onClick={()=>preview(kind,fields)}>重新预览</button>:<button className="primary" disabled={pending||(disabling&&!plan)}>{pending?'处理中…':action||'确认禁用'}</button>}
          </>}
        </footer>
      </form>}
    </dialog>
  </>;
}

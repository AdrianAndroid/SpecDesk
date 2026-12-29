import React, {useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js/lib/common';
import './style.css';
import './discussion.css';
import { ModelSettings } from './ModelSettings.jsx';
import { DiscussionChat, DiscussionResult } from './Discussion.jsx';

const navigation=[['overview','◫','总览','overview'],['changes','◈','需求演进','change list'],['standards','☷','代码规范','standards list'],['architecture','◇','架构与 ADR','architecture list'],['docs','▤','文档','doc list'],['git','⌘','Git','git status'],['plugins','⬡','插件与 AI','plugin list']];
const operations={overview:['overview'],changes:['change.list','version'],standards:['standards.list'],architecture:['architecture.list','adr.list'],docs:['doc.list'],git:['git.status','git.diff'],plugins:['plugin.list','ai.sessions.list']};
const statusName={active:'进行中',archived:'已归档',proposed:'提议',accepted:'已采纳',superseded:'已替代',deprecated:'已弃用',major:'Major',minor:'Minor',patch:'Patch'};
const assetURL=p=>`/api/files/asset?path=${encodeURIComponent(p)}`;
const rawURL=p=>`/api/files/raw?path=${encodeURIComponent(p)}`;
const formatDate=v=>v||'—';
const cls=(...x)=>x.filter(Boolean).join(' ');
async function request(route, options) {
  let response;
  try { response=await fetch(route,options); } catch { throw Object.assign(Error('本地连接已关闭。请重新执行 specdesk ui。'),{code:'DISCONNECTED'}); }
  const result=await response.json();
  if(!response.ok) throw Object.assign(Error(result.error?.message || '请求失败'),result.error);
  return result.data;
}
const post=(route,data)=>request(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
const api=(op,args={},phase,token)=>post('/api/op',{op,args,phase,token});
const markdown=new MarkdownIt({html:false,highlight:(code,lang)=>hljs.getLanguage(lang)?hljs.highlight(code,{language:lang,ignoreIllegals:true}).value:''}).use(taskLists,{enabled:false});
const esc=markdown.utils.escapeHtml;
markdown.renderer.rules.heading_open=(tokens,i,opts,env,self)=>{const h=env.toc[env.heading++];if(h)tokens[i].attrSet('id',h.anchor);return self.renderToken(tokens,i,opts);};
markdown.renderer.rules.link_open=(tokens,i,opts,env,self)=>{
  const t=tokens[i], r=env.links[env.link++];
  if(r?.type==='doc') {t.attrSet('href',`?doc=${encodeURIComponent(r.target)}${r.anchor?'#'+encodeURIComponent(safeDecode(r.anchor)):''}`);}
  else if(r?.type==='external'){t.attrSet('target','_blank');t.attrSet('rel','noopener noreferrer');}
  else if(r?.type!=='anchor')t.attrSet('href','#');
  return self.renderToken(tokens,i,opts);
};
const originalImage=markdown.renderer.rules.image;
markdown.renderer.rules.image=(tokens,i,opts,env,self)=>{
  const a=env.assets[env.asset++];
  if(!a?.local)return `<span class="invalid-image">[外部或无效图片：${esc(a?.path || '')}]</span>`;
  tokens[i].attrSet('src',assetURL(a.path));tokens[i].attrSet('loading','lazy');return originalImage(tokens,i,opts,env,self);
};
const fence=markdown.renderer.rules.fence;
markdown.renderer.rules.fence=(tokens,i,opts,env,self)=>tokens[i].info.trim()==='mermaid'?`<div class="diagram" data-diagram="${env.diagram++}"></div>`:fence(tokens,i,opts,env,self);
function safeDecode(s){try{return decodeURIComponent(s);}catch{return s;}}
let renderQueue=Promise.resolve(), diagramId=0;
function renderDiagram(source,theme){
  const job=renderQueue.then(async()=>{const {default:m}=await import('mermaid');m.initialize({startOnLoad:false,securityLevel:'strict',theme:theme==='dark'?'dark':'neutral',suppressErrorRendering:true,flowchart:{htmlLabels:false}});return (await m.render(`specdesk-diagram-${++diagramId}`,source)).svg;});
  renderQueue=job.catch(()=>{});return job;
}
function Diagram({source,file,theme}){
  const [state,setState]=useState({});
  useEffect(()=>{let live=true;setState({});renderDiagram(source,theme).then(svg=>{if(live)setState({svg});},e=>{if(live)setState({error:e.message||String(e)});});return()=>{live=false;};},[source,theme]);
  if(state.svg)return <div role="img" aria-label="Mermaid 架构图" dangerouslySetInnerHTML={{__html:state.svg}}/>;
  if(!state.error)return <span className="muted">渲染 Mermaid…</span>;
  return <div><strong>Mermaid 无法渲染</strong><pre>{state.error}</pre><pre>{source}</pre><div className="actions"><button onClick={()=>navigator.clipboard.writeText(source)}>复制 Mermaid</button><a href={rawURL(file)} target="_blank" rel="noopener noreferrer">打开源文件 ↗</a></div></div>;
}
function Document({doc,theme,open}){
  const element=useRef(null);
  const html=useMemo(()=>doc.kind==='markdown'?markdown.render(doc.content,{...doc,heading:0,link:0,asset:0,diagram:0}):'', [doc]);
  useEffect(()=>{
    if(!element.current)return;
    const roots=[...element.current.querySelectorAll('[data-diagram]')].map((node,i)=>{const root=createRoot(node);root.render(<Diagram source={doc.diagrams[i]?.source||''} file={doc.path} theme={theme}/>);return root;});
    return()=>{queueMicrotask(()=>roots.forEach(r=>r.unmount()));};
  },[doc,theme,html]);
  if(doc.kind!=='markdown')return <pre className="raw">{doc.content}</pre>;
  return <article key={`${doc.path}:${theme}`} className="markdown" ref={element} dangerouslySetInnerHTML={{__html:html}} onClick={e=>{const a=e.target.closest('a');if(!a||!a.getAttribute('href')?.startsWith('?doc=')||e.metaKey||e.ctrlKey)return;e.preventDefault();const u=new URL(a.href);open(u.searchParams.get('doc'),safeDecode(u.hash.slice(1)));}}/>;
}
function Status({value}){return <span className={cls('badge',value)}>{statusName[value]||value||'未标注'}</span>;}
function Empty({children}){return <div className="empty">{children||'还没有记录'}</div>;}
function Panel({title,detail,action,children}){return <section className="panel"><header><div><h2>{title}</h2>{detail&&<small>{detail}</small>}</div>{action}</header>{children}</section>;}
function Rows({children}){return children?.length?<div className="rows">{children}</div>:<Empty/>;}
function Row({title,sub,end,onClick}){return onClick?<button className="row" onClick={onClick}><span><strong>{title}</strong>{sub&&<small>{sub}</small>}</span><span className="row-end">{end} <b>›</b></span></button>:<div className="row"><span><strong>{title}</strong>{sub&&<small>{sub}</small>}</span><span className="row-end">{end}</span></div>;}
const schemas={
  'change.new':['新建 OpenSpec 变更',[['id','变更 ID','add-your-change'],['title','变更标题','描述新能力']]],
  'change.archive':['归档 OpenSpec 变更',[['id','变更 ID','']]],
  'adr.new':['新建 ADR',[['id','ADR ID','0002-local-design'],['title','标题','架构决策']]],
  'adr.status':['流转 ADR 状态',[['id','ADR ID',''],['status','目标状态',['accepted','superseded','deprecated']]]],
  'git.commit':['提交暂存内容',[['message','提交信息','feat: ...']]],
  'git.push':['推送到 upstream',[]],
  'standards.validate':['运行 lint',[['name','命令名称','']]],
  'skeleton.create':['创建目录骨架',[['kind','目录类型','']]],
  'ai.apply':['导入并审批离线草稿',[['draft','草稿 JSON','json']]],
};
function App(){
  const [theme,setTheme]=useState(localStorage.getItem('specdesk-theme')||'light');
  const [section,setSection]=useState(new URLSearchParams(location.search).has('doc')?'docs':'overview');
  const [connection,setConnection]=useState('connecting'),[issue,setIssue]=useState(null),[notice,setNotice]=useState('');
  const [summary,setSummary]=useState(null),[payload,setPayload]=useState([]),[busy,setBusy]=useState(true),[refresh,setRefresh]=useState(0);
  const [target,setTarget]=useState(()=>({path:new URLSearchParams(location.search).get('doc'),anchor:safeDecode(location.hash.slice(1))}));
  const [doc,setDoc]=useState(null),[selection,setSelection]=useState(null),[validation,setValidation]=useState(null),[agent,setAgent]=useState(null),[filter,setFilter]=useState('all');
  const [dialog,setDialog]=useState(null),[pending,setPending]=useState(false);
  const [discussion,setDiscussion]=useState(null),[discussions,setDiscussions]=useState([]),[evidence,setEvidence]=useState(null);
  const [models,setModels]=useState({profiles:[],defaultId:null}),[showModels,setShowModels]=useState(false);
  const initialDiscussion=useRef(new URLSearchParams(location.search).get('discussion'));
  const discussionId=useRef(null);
  const dialogRef=useRef(null);
  const boot=useRef(false);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('specdesk-theme',theme);},[theme]);
  useEffect(()=>{if(boot.current)return;boot.current=true;const token=location.hash.slice(1);
    const bootstrap=/^[A-Za-z0-9_-]{43}$/.test(token)&&!new URLSearchParams(location.search).has('doc');
    if(bootstrap)history.replaceState(null,'',location.pathname+location.search);
    (bootstrap?post('/api/session',{token}):request('/api/health')).then(()=>setConnection('connected'),e=>{setConnection('closed');setIssue(e);});
  },[]);
  useEffect(()=>{if(connection!=='connected')return;let live=true;const ping=setInterval(()=>request('/api/health').catch(e=>{if(live){setIssue(e);setConnection('closed');}}),15000);return()=>{live=false;clearInterval(ping);};},[connection]);
  useEffect(()=>{if(connection!=='connected')return;let live=true;setBusy(true);setIssue(null);
    api('overview').then(s=>{if(live)setSummary(s);}).catch(e=>{if(live)setIssue(e);});
    Promise.all(operations[section].map(x=>api(x))).then(v=>{if(live)setPayload(v);},e=>{if(live)setIssue(e);}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};
  },[connection,section,refresh]);
  useEffect(()=>{if(connection!=='connected'||!target.path){setDoc(null);return;}let live=true;setDoc(null);setValidation(null);
    api('doc.show',{path:target.path}).then(d=>{if(live)setDoc(d);},e=>{if(live)setIssue(e);});return()=>{live=false;};
  },[connection,target.path,refresh]);
  useEffect(()=>{if(doc&&target.anchor)document.getElementById(target.anchor)?.scrollIntoView();},[doc,target.anchor]);
  useEffect(()=>{const el=dialogRef.current;if(dialog&&!el.open)el.showModal();else if(!dialog&&el?.open)el.close();},[dialog]);
  function openDoc(path,anchor='') {discussionId.current=null;setDiscussion(null);setIssue(null);setTarget({path,anchor});history.replaceState(null,'',`?doc=${encodeURIComponent(path)}${anchor?`#${encodeURIComponent(anchor)}`:''}`);}
  function setPage(key){discussionId.current=null;setDiscussion(null);setEvidence(null);setSection(key);setDoc(null);setTarget({path:null});setSelection(null);setAgent(null);setIssue(null);setPayload([]);setBusy(true);setFilter('all');history.replaceState(null,'',location.pathname);if(key===section)setRefresh(v=>v+1);}
  function handle(e){setIssue(e);if(e.code==='DISCONNECTED'||e.code==='FORBIDDEN')setConnection('closed');}
  const perform=(op,args)=>api(op,args).then(r=>{setNotice('操作结果已更新');setValidation(r);},handle);
  const clip=(s)=>navigator.clipboard.writeText(s).then(()=>setNotice('已复制'),handle);
  const launch=(op,args={})=>{setNotice('');setDialog({op,fields:args,plan:null,error:null});};
  const revise=(k,v)=>setDialog(d=>({...d,fields:{...d.fields,[k]:v}}));
  async function modalSubmit(e){e.preventDefault();setPending(true);try{
    const args=dialog.op==='ai.apply'?JSON.parse(dialog.fields.draft):dialog.fields;
    if(!dialog.plan){const plan=await api(dialog.op,args);setDialog(d=>({...d,plan,error:null}));}
    else {const r=await api(dialog.op,args,'apply',dialog.plan.token);setDialog(null);setNotice('操作已执行');setValidation(r);setRefresh(v=>v+1);}
  }catch(e){setDialog(d=>({...d,error:e}));}finally{setPending(false);}}
  const quickCommand=`specdesk ${navigation.find(i=>i[0]===section)[3]}`;
  const [one,two]=payload;
  const listPaths=(items)=> <Rows>{items.map(p=><Row key={p} title={p.split('/').at(-1)} sub={p} onClick={()=>openDoc(p)}/>)}</Rows>;
  const refreshDiscussions=()=>request('/api/discussions').then(r=>setDiscussions(r.sessions));
  function showDiscussion(value){discussionId.current=value.id;setDiscussion(value);setIssue(null);history.replaceState(null,'',`?discussion=${value.id}`);}
  const resumeDiscussion=id=>request(`/api/discussions/${id}`).then(showDiscussion,handle);
  async function newDiscussion(paths=[],topic='') {
    try {showDiscussion(await post('/api/discussions',{paths,topic}));await refreshDiscussions();}catch(e){handle(e);}
  }
  const refreshModels=()=>request('/api/models').then(setModels);
  const openModels=()=>{void refreshModels().then(()=>setShowModels(true),handle);};
  async function saveModel(args){
    const data=await post('/api/models',args);setModels(data);
    const id=discussionId.current;if(!id)return;
    try {
      let current=await request(`/api/discussions/${id}`);
      if(!args.id&&current.modelRef==='env'&&!current.provider.ready&&!current.messages.length&&data.profiles.length===1)
        current=await post(`/api/discussions/${id}/model`,{ref:data.defaultId});
      if(discussionId.current===id)setDiscussion(current);
    }catch(e){handle(e);}
  }
  const chooseModel=ref=>{const id=discussionId.current;if(id)void post(`/api/discussions/${id}/model`,{ref}).then(value=>{if(discussionId.current===id)setDiscussion(value);},handle);};
  useEffect(()=>{if(connection!=='connected')return;void refreshModels().catch(handle);void refreshDiscussions().catch(handle);if(initialDiscussion.current){void resumeDiscussion(initialDiscussion.current);initialDiscussion.current=null;}},[connection]);
  const updateDiscussion=value=>{if(discussionId.current===value.id)setDiscussion(value);void refreshDiscussions().catch(handle);if(value.publication)setRefresh(v=>v+1);};
  const chooseChange=c=>{setSelection(c);setEvidence(null);setAgent(null);if(c.files.length)openDoc(c.files.find(p=>p.endsWith('/proposal.md'))||c.files[0]);api('change.evidence',{id:c.directory}).then(data=>setEvidence({...data,id:c.directory}),handle);};
  const chooseAdr=a=>{setSelection(a);openDoc(a.path);};
  const printVersions=v=><><div className="version-current"><strong>{v.projectVersion||'尚未发布'}</strong><span>当前项目版本</span></div><Rows>{v.capabilities.map(c=><Row key={c.capability} title={c.capability} sub={c.previousVersion?`上一版本 ${c.previousVersion}`:null} end={c.version}/>)}</Rows>{v.pending.length>0&&<p className="muted">待发布：{v.pending.map(c=>`${c.capability} ${c.version}`).join('、')}</p>}</>;
  return <div className="layout">
    <header className="appbar"><div className="brand"><span className="logo">S</span><b>SpecDesk</b><span className="divider"/><span className="repo">{summary?.repository||'Repository workspace'}</span></div><div className="bar-actions"><span className="local-tag"><i/>本地工作台</span><span className="branch">⌘ {summary?.git.branch||'—'}</span><button disabled={connection!=='connected'} onClick={openModels}>设置</button><button aria-label="切换主题" title="切换主题" onClick={()=>setTheme(t=>t==='dark'?'light':'dark')}>{theme==='dark'?'☀':'◐'}</button></div></header>
    <nav className="sidebar" aria-label="工作区导航"><div className="eyebrow">WORKSPACE</div>{navigation.map(([key,icon,title])=><button className={cls('nav-item',key===section&&'active')} key={key} onClick={()=>setPage(key)}><span>{icon}</span>{title}</button>)}{connection==='connected'&&<div className="discussion-nav"><button className="nav-item" onClick={()=>newDiscussion()}>＋ 讨论新需求</button>{discussions.length>0&&<><div className="eyebrow">讨论记录</div>{discussions.slice(0,12).map(s=><button title={s.title} className={cls('nav-item',discussion?.id===s.id&&'active')} key={s.id} onClick={()=>resumeDiscussion(s.id)}>{s.title}</button>)}</>}</div>}<div className="sidebar-bottom"><i/> Git 仓库 · 唯一事实源 <small>本地回环 / v0.1</small></div></nav>
    <main id="main" className="main">
      <div className="breadcrumb">工作区 <span>/</span> {navigation.find(i=>i[0]===section)[2]}{doc&&<><span>/</span>{doc.path.split('/').at(-1)}</>}</div>
      {connection==='connecting'&&<Empty>正在连接本地服务…</Empty>}
      {connection==='closed'&&<div role="alert" className="alert">本地服务已关闭或访问凭证未连接。请重新执行 <code>specdesk ui</code>。{issue&&<p>{issue.message}</p>}</div>}
      {connection==='connected'&&<>
        {issue&&<div role="alert" className="alert">{issue.code}: {issue.message}{issue.details&&<pre>{JSON.stringify(issue.details,null,2)}</pre>}<button onClick={()=>setIssue(null)}>关闭</button></div>}
        {notice&&<div role="status" className="notice">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
        {discussion?<DiscussionChat key={discussion.id} session={discussion} onUpdate={updateDiscussion} onSettings={openModels} models={models} onSelect={chooseModel}/>:<>
        {busy&&<p className="muted" role="status">正在读取仓库…</p>}
        <div className="page-title"><div><div className="eyebrow">REPOSITORY GOVERNANCE</div><h1>{doc?.title||navigation.find(i=>i[0]===section)[2]}</h1><p>{doc?.path||({overview:'从仓库文件查看需求、规范、架构和交付状态。',changes:'OpenSpec 变更、任务进度与能力版本。',standards:'规范正文、配置与显式执行的校验工具。',architecture:'阅读架构演进与决策记录。',docs:'浏览仓库 Markdown、结构图和资源。',git:'检查工作区与暂存区，再确认提交或推送。',plugins:'查看适配器契约与供应商无关的离线草稿。'})[section]}</p></div><button onClick={()=>{setValidation(null);setRefresh(v=>v+1);}}>↻ 刷新</button></div>
        {doc&&<Panel title="文档正文" action={<div className="actions"><button onClick={()=>perform('doc.check',{path:doc.path})}>检查链接</button><a className="button" href={rawURL(doc.path)} target="_blank" rel="noopener noreferrer">原文 ↗</a><button onClick={()=>{setDoc(null);setTarget({path:null});history.replaceState(null,'',location.pathname);}}>关闭文档</button></div>}><Document doc={doc} theme={theme} open={openDoc}/></Panel>}
        {!busy&&section==='overview'&&one&&<>
          <div className="metrics">{[['正式版本',one.versions.projectVersion||'未发布','changes'],['进行中变更',one.activeChanges.length,'changes'],['ADR 记录',one.adrCount,'architecture'],['规范文件',one.standards.files.length,'standards'],['工作区改动',one.git.files.length,'git']].map(([n,v,k])=><button key={n} onClick={()=>setPage(k)}><small>{n}</small><strong>{v}</strong><span>查看详情 ↗</span></button>)}</div>
          <Panel title="进行中的 OpenSpec 变更" action={<button className="primary" onClick={()=>newDiscussion()}>＋ 讨论新需求</button>}><Rows>{one.activeChanges.map(c=><Row key={c.id} title={c.title} sub={c.id} end={`${c.progress.completed}/${c.progress.total} 任务`} onClick={()=>{setPage('changes');chooseChange(c);}}/>)}</Rows></Panel>
          <Panel title="最近活动"><Rows>{one.git.recent.map(c=><Row key={c.commit} title={c.title} sub={c.date} end={c.commit}/>)}</Rows></Panel>
          {one.directories.some(d=>!d.exists)&&<Panel title="缺失目录"><Rows>{one.directories.filter(d=>!d.exists).map(d=><Row key={d.kind} title={d.path} sub="未找到该目录" end="创建骨架" onClick={()=>launch('skeleton.create',{kind:d.kind})}/>)}</Rows></Panel>}
        </>}
        {!busy&&section==='changes'&&one&&<>
          {selection?.progress&&<Panel title={selection.title} detail={`${selection.progress.completed}/${selection.progress.total} 任务 · ${selection.metadata.branch||'未关联分支'}`} action={<div className="actions">{selection.state==='active'&&<><button onClick={()=>perform('change.validate',{id:selection.id})}>OpenSpec 校验</button><button onClick={()=>launch('change.archive',{id:selection.id})}>预览归档</button></>}</div>}>{listPaths(selection.files)}<div className="actions panel-actions"><button onClick={()=>api('git.diff').then(setValidation,handle)}>工作区 diff</button></div></Panel>}
          {selection?.progress&&evidence?.id===selection.directory&&<Panel title="阶段与参考证据" action={<button onClick={()=>newDiscussion([...new Set([...evidence.related,...selection.files])].slice(0,10),selection.title)}>回顾与讨论</button>}><Rows>{evidence.stages.map(s=><Row key={s.stage} title={s.stage} sub={s.summary} end={s.commit} onClick={s.path?()=>openDoc(s.path):undefined}/>)}</Rows>{evidence.related.length>0&&listPaths(evidence.related)}</Panel>}
          <Panel title="变更列表" action={<button className="primary" onClick={()=>newDiscussion()}>＋ 讨论新需求</button>}><Rows>{one.map(c=><Row key={c.directory} title={c.title} sub={`${c.id} · ${formatDate(c.archivedAt||c.createdAt)}`} end={<Status value={c.state}/>} onClick={()=>chooseChange(c)}/>)}</Rows></Panel>
          <Panel title="能力版本">{printVersions(two)}</Panel>
          <Panel title="版本时间线" action={<select aria-label="筛选时间线" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','active','archived','major','minor','patch',...two.capabilities.map(c=>`cap:${c.capability}`)].map(k=><option key={k} value={k}>{k==='all'?'全部':statusName[k]||k.replace('cap:','')}</option>)}</select>}><Rows>{[...two.pending.map(c=>({...c,state:'active'})),...two.timeline.map(c=>({...c,state:'archived'}))].filter(c=>filter==='all'||[c.state,c.bump,`cap:${c.capability}`].includes(filter)).map((c,i)=><Row key={i} title={`${c.capability} · ${c.version}`} sub={[c.changeId,c.archivedAt,c.commit,c.summary].filter(Boolean).join(' · ')} end={<Status value={c.bump||c.state}/>}/>)}</Rows></Panel>
        </>}
        {!busy&&section==='standards'&&one&&<><Panel title="规范与配置" detail={one.directory}>{listPaths(one.files)}</Panel><Panel title="Lint 校验" detail="仅在信任该仓库与工具时执行。"><Rows>{one.lint.map(x=><Row key={x.name} title={x.name} sub={Array.isArray(x.command)?x.command.join(' '):x.command} end="预览命令" onClick={()=>launch('standards.validate',{name:x.name})}/>)}</Rows></Panel></>}
        {!busy&&section==='architecture'&&one&&<><Panel title="架构文档">{listPaths(one)}</Panel><Panel title="架构决策记录" action={<button className="primary" onClick={()=>launch('adr.new')}>＋ 新建 ADR</button>}><Rows>{two.map(a=><Row key={a.path} title={a.title} sub={`${a.id} · ${formatDate(a.date)}`} end={<Status value={a.status}/>} onClick={()=>chooseAdr(a)}/>)}</Rows>{selection?.status&&<div className="actions panel-actions"><button onClick={()=>launch('adr.status',{id:selection.id})}>流转 {selection.id} 的状态</button></div>}</Panel></>}
        {!busy&&section==='docs'&&one&&<Panel title="仓库文档">{listPaths(one)}</Panel>}
        {!busy&&section==='git'&&one&&<><Panel title="工作区" detail={`${one.branch||'detached'} · ↑ ${one.ahead} / ↓ ${one.behind}`} action={<div className="actions"><button onClick={()=>launch('git.commit')}>预览提交</button><button onClick={()=>launch('git.push')}>预览推送</button></div>}><Rows>{one.files.map(f=><Row key={f.path} title={f.path} sub={f.previousPath} end={<Status value={f.status}/>}/>)}</Rows></Panel><Panel title="Git diff"><details open><summary>已暂存</summary><pre>{two.staged||'没有已暂存差异'}</pre></details><details><summary>未暂存</summary><pre>{two.working||'没有未暂存差异'}</pre></details></Panel><Panel title="最近提交"><Rows>{one.recent.map(c=><Row key={c.commit} title={c.title} sub={c.date} end={c.commit}/>)}</Rows></Panel></>}
        {!busy&&section==='plugins'&&one&&<><Panel title="适配器" detail="仅发现配置，不启动未经批准的插件。"><Rows>{one.plugins.map(p=><Row key={p.id} title={p.name} sub={`${p.kind} · ${p.capabilities.join(' / ')}`} end={<Status value={p.status}/>}/>)}</Rows></Panel><Panel title="离线 AI 草稿" detail="本地上下文不会上传给模型。" action={<button className="primary" onClick={()=>launch('ai.apply')}>导入草稿</button>}><div className="actions panel-actions"><button onClick={()=>api('ai.summarize-diff').then(setAgent,handle)}>组装 Git diff 上下文</button><button onClick={()=>api('ai.draft-adr').then(setAgent,handle)}>组装 ADR 上下文</button><button onClick={()=>setAgent(two)}>会话状态</button></div></Panel></>}
        {agent&&<Panel title="离线上下文" action={<button onClick={()=>clip(JSON.stringify(agent,null,2))}>复制 JSON</button>}><pre>{JSON.stringify(agent,null,2)}</pre></Panel>}
        {validation&&<Panel title="最近操作结果" action={<button onClick={()=>setValidation(null)}>关闭</button>}><pre>{JSON.stringify(validation,null,2)}</pre></Panel>}
        </>}
      </>}
    </main>
    <aside className="context">{discussion?<DiscussionResult session={discussion}/>:<><div className="eyebrow">CONTEXT</div><h2>当前上下文</h2><div className="context-block"><label>仓库</label><strong>{summary?.repository||'—'}</strong><label>分支</label><code>{summary?.git.branch||'—'}</code><label>正式版本</label><strong>{summary?.versions.projectVersion||'尚未发布'}</strong></div>
      <div className="context-block"><h3>快捷操作</h3><button onClick={()=>perform('open',{path:'.'})}>↗ 打开仓库</button><button onClick={()=>clip(quickCommand)}>⧉ 复制 CLI 命令</button><button onClick={()=>clip(`${quickCommand} --help`)}>⧉ 复制 CLI 帮助命令</button>{doc&&<><button onClick={()=>perform('open',{path:doc.path})}>↗ 打开当前文件</button><button onClick={()=>perform('open',{path:doc.path,reveal:true})}>↗ 在文件管理器中显示</button><button onClick={()=>clip(doc.path)}>⧉ 复制文件路径</button><button onClick={()=>clip(`[${doc.title}](${doc.path})`)}>⧉ 复制 Markdown 链接</button></>}</div>
      {doc?.toc.length>0&&<div className="context-block"><h3>页内目录</h3>{doc.toc.map(t=><a key={t.anchor} style={{paddingInlineStart:Math.max(0,t.level-1)*10+8}} href={`#${encodeURIComponent(t.anchor)}`}>{t.text}</a>)}</div>}
      {doc?.kind==='markdown'&&!selection?.progress&&<div className="context-block"><h3>治理助理</h3><button onClick={()=>newDiscussion([doc.path],doc.title)}>讨论这份文档</button></div>}</>}
    </aside>
    {showModels&&<ModelSettings data={models} onClose={()=>setShowModels(false)} onSave={saveModel} onTest={args=>post('/api/models/test',args)} onDefault={async id=>setModels(await post('/api/models',{action:'default',id}))}/>}
    <dialog ref={dialogRef} onCancel={e=>{e.preventDefault();if(!pending)setDialog(null);}}>{dialog&&<form onSubmit={modalSubmit}><div className="dialog-head"><div><div className="eyebrow">REVIEW REQUIRED</div><h2>{schemas[dialog.op][0]}</h2></div><button type="button" disabled={pending} onClick={()=>setDialog(null)} aria-label="关闭弹窗">×</button></div><div className="dialog-body">{dialog.error&&<div role="alert" className="alert">{dialog.error.message}{dialog.error.details&&<pre>{JSON.stringify(dialog.error.details,null,2)}</pre>}</div>}{!dialog.plan?schemas[dialog.op][1].map(([k,title,placeholder])=><label key={k}>{title}{Array.isArray(placeholder)?<select required value={dialog.fields[k]||''} onChange={e=>revise(k,e.target.value)}><option value="">选择状态</option>{placeholder.map(s=><option key={s} value={s}>{statusName[s]}</option>)}</select>:placeholder==='json'?<textarea required rows={9} value={dialog.fields[k]||''} onChange={e=>revise(k,e.target.value)} placeholder='{"files":[…]}'/>:<input required value={dialog.fields[k]||''} onChange={e=>revise(k,e.target.value)} placeholder={placeholder}/>}</label>):<><p>下面是拟执行内容，仓库尚未被此操作修改。</p>{dialog.plan.scope&&<pre>{JSON.stringify(dialog.plan.scope,null,2)}</pre>}{dialog.plan.command&&<pre>{dialog.plan.command.join(' ')}</pre>}{dialog.plan.target&&<p>目标：{dialog.plan.target}</p>}{dialog.plan.commits&&<pre>{dialog.plan.commits}</pre>}{dialog.plan.validation&&<pre>{JSON.stringify(dialog.plan.validation,null,2)}</pre>}{dialog.plan.diff&&<pre>{dialog.plan.diff}</pre>}{dialog.plan.files?.map(f=><pre key={f.path}>{f.diff}</pre>)}</>}</div><div className="dialog-footer"><button type="button" disabled={pending} onClick={()=>dialog.plan?setDialog(d=>({...d,plan:null,error:null})):setDialog(null)}>{dialog.plan?'返回修改':'取消'}</button><button className="primary" disabled={pending}>{pending?'处理中…':dialog.plan?'确认并执行':'检查并预览'}</button></div></form>}</dialog>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);

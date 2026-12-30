import React, {useEffect,useMemo,useRef,useState} from 'react';
import {railWidth,useWorkspaceLayout} from './workspace-layout.js';
import {DocumentIndex} from './DocumentIndex.jsx';
import {CliHelp} from './CliHelp.jsx';
import {ProjectSkills} from './ProjectSkills.jsx';
import {PromptEditor} from './PromptEditor.jsx';
import './workspace-layout.css';
const RequirementTerminal=React.lazy(()=>import('./RequirementTerminal.jsx'));
import {createRoot} from 'react-dom/client';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js/lib/common';
import './style.css';
import './requirement-reader.css';
const navigation=[['overview','◫','总览','specdesk ui'],['changes','◈','需求演进','specdesk openspec list'],['standards','☷','代码规范','specdesk ui'],['architecture','◇','架构','specdesk ui'],['docs','▤','文档','specdesk ui'],['git','⌘','Git','git status'],['plugins','⬡','插件与协作','specdesk ui']];
const operations={overview:['overview','project.init.status'],changes:['change.list','version'],standards:[],architecture:['architecture.workspace'],docs:['doc.index'],git:['git.status','git.diff'],plugins:['plugin.list']};
const statusName={active:'进行中',complete:'已完成 · 待归档',archived:'已归档',proposed:'提议',accepted:'已采纳',superseded:'已替代',deprecated:'已弃用',major:'Major',minor:'Minor',patch:'Patch'};
const assetURL=p=>`/api/files/asset?path=${encodeURIComponent(p)}`;
const rawURL=p=>`/api/files/raw?path=${encodeURIComponent(p)}`;
const formatDate=v=>v||'—';
const formatChangeDate=v=>v?.includes('T')?new Date(v).toLocaleString('zh-CN',{hour12:false}):formatDate(v);
const changeStatus=c=>c.state==='active'&&c.progress.total>0&&c.progress.completed===c.progress.total?'complete':c.state;
const fileKinds={'proposal.md':'提案','design.md':'设计','spec.md':'规范','tasks.md':'任务'};
const fileName=p=>p.split('/').at(-1);
const fileRank=p=>({'proposal.md':0,'design.md':1,'spec.md':2,'tasks.md':3})[fileName(p)]??4;
const fileLabel=(p,files)=>fileName(p)==='spec.md'&&files.filter(f=>fileName(f)==='spec.md').length>1?`规范 · ${p.split('/').at(-2)}`:fileKinds[fileName(p)]||fileName(p);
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
function PathTip({paths,children}){
  const id=React.useId();
  return <span className="path-tip">{React.cloneElement(children,{'aria-describedby':id})}<span className="path-tip-text" id={id} role="tooltip">{paths.join('\n')}</span></span>;
}
function Status({value}){return <span className={cls('badge',value)}>{statusName[value]||value||'未标注'}</span>;}
function Empty({children}){return <div className="empty">{children||'还没有记录'}</div>;}
function Panel({title,detail,action,children}){return <section className="panel"><header><div><h2>{title}</h2>{detail&&<small>{detail}</small>}</div>{action}</header>{children}</section>;}
function Rows({children}){return children?.length?<div className="rows">{children}</div>:<Empty/>;}
function Row({title,sub,end,onClick}){return onClick?<button className="row" onClick={onClick}><span><strong>{title}</strong>{sub&&<small>{sub}</small>}</span><span className="row-end">{end} <b>›</b></span></button>:<div className="row"><span><strong>{title}</strong>{sub&&<small>{sub}</small>}</span><span className="row-end">{end}</span></div>;}
const schemas={
  'change.new':['新建 OpenSpec 变更',[['id','变更 ID','add-your-change'],['title','变更标题','描述新能力']]],
  'change.archive':['归档 OpenSpec 变更',[['id','变更 ID','']]],
  'git.commit':['提交暂存内容',[['message','提交信息','feat: ...']]],
  'git.push':['推送到 upstream',[]],
  'project.init':['初始化 SpecDesk',[]],
  'skeleton.create':['创建目录骨架',[['kind','目录类型','']]],
  'ai.apply':['导入并审批离线草稿',[['draft','草稿 JSON','json']]],
};
function WorkspaceButton({label,icon,...props}){
  const shapes={left:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></>,right:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></>,up:<path d="m6 15 6-6 6 6"/>,down:<path d="m6 9 6 6 6-6"/>,max:<rect x="5" y="5" width="14" height="14" rx="2"/>,restore:<><path d="M9 5V3h12v12h-2"/><rect x="3" y="9" width="12" height="12" rx="2"/></>};
  return <button type="button" className="workspace-icon" title={label} aria-label={label} {...props}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[icon]}</svg></button>;
}
function App(){
  const [theme,setTheme]=useState(localStorage.getItem('specdesk-theme')||'light');
  const [section,setSection]=useState(()=>{const p=new URLSearchParams(location.search);return p.has('change')?'changes':p.has('doc')?'docs':'overview';});
  const [changeKey,setChangeKey]=useState(()=>new URLSearchParams(location.search).get('change'));
  const [syncError,setSyncError]=useState('');
  const [connection,setConnection]=useState('connecting'),[issue,setIssue]=useState(null),[notice,setNotice]=useState('');
  const [summary,setSummary]=useState(null),[payload,setPayload]=useState([]),[busy,setBusy]=useState(true),[refresh,setRefresh]=useState(0);
  const [target,setTarget]=useState(()=>({path:new URLSearchParams(location.search).get('doc'),anchor:safeDecode(location.hash.slice(1))}));
  const [doc,setDoc]=useState(null),[validation,setValidation]=useState(null),[agent,setAgent]=useState(null),[filter,setFilter]=useState('all');
  const [dialog,setDialog]=useState(null),[pending,setPending]=useState(false);
  const [evidence,setEvidence]=useState(null),[terminalOpen,setTerminalOpen]=useState(false),[terminalStarted,setTerminalStarted]=useState(false),[maxTerminal,setMaxTerminal]=useState(false);
  const layout=useWorkspaceLayout();
  const [terminalToolbar,setTerminalToolbar]=useState(null);
  const rightTitle=changeKey?'需求状态':'当前上下文';
  const toggleSide=(side,open)=>layout.setOpen(side,!open);
  function toggleTerminal(){if(terminalOpen)setMaxTerminal(false);else setTerminalStarted(true);setTerminalOpen(!terminalOpen);}
  const dialogRef=useRef(null);
  const boot=useRef(false);
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('specdesk-theme',theme);},[theme]);
  useEffect(()=>{if(boot.current)return;boot.current=true;const token=location.hash.slice(1);
    const bootstrap=/^[A-Za-z0-9_-]{43}$/.test(token)&&!new URLSearchParams(location.search).has('doc');
    if(bootstrap)history.replaceState(null,'',location.pathname+location.search);
    (bootstrap?post('/api/session',{token}):request('/api/health')).then(()=>setConnection('connected'),e=>{setConnection('closed');setIssue(e);});
  },[]);
  useEffect(()=>{if(connection!=='connected'||(changeKey&&target.path))return;let live=true;const ping=setInterval(()=>request('/api/health').catch(e=>{if(live){setIssue(e);setConnection('closed');}}),15000);return()=>{live=false;clearInterval(ping);};},[connection,changeKey,target.path]);
  useEffect(()=>{if(connection!=='connected')return;let live=true;setBusy(true);setIssue(null);
    api('overview').then(s=>{if(live)setSummary(s);}).catch(e=>{if(live)setIssue(e);});
    Promise.all(operations[section].map(x=>api(x).catch(e=>{if(x!=='project.init.status')throw e;if(live)setIssue(e);return null;}))).then(v=>{if(live)setPayload(v);},e=>{if(live)setIssue(e);}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};
  },[connection,section,refresh]);
  useEffect(()=>{
    if(connection!=='connected'||!target.path)return;
    let live=true,timer,version='';
    const controller=new AbortController();
    async function load(){
      try {
        const result=changeKey?await request(`/api/docs/live?${new URLSearchParams({path:target.path,version})}`,{signal:controller.signal}):{doc:await api('doc.show',{path:target.path})};
        if(!live)return;
        if(result.doc){setDoc(result.doc);version=result.version||'';}
        setSyncError('');
      }catch(e){if(live){if(changeKey)setSyncError(e.code==='NOT_FOUND'?'文件已移动或不存在':e.code==='DISCONNECTED'?'连接中断，无法读取文件':'无法读取文件');else setIssue(e);}}
      finally{if(live&&changeKey)timer=setTimeout(load,2000);}
    }
    void load();return()=>{live=false;clearTimeout(timer);controller.abort();};
  },[connection,target.path,changeKey,refresh]);
  const renderedPath=doc?.path;
  useEffect(()=>{if(renderedPath===target.path&&target.anchor)document.getElementById(target.anchor)?.scrollIntoView();},[renderedPath,target.path,target.anchor]);
  useEffect(()=>{if(!changeKey||connection!=='connected')return;let live=true;setEvidence(null);api('change.evidence',{id:changeKey}).then(v=>{if(live)setEvidence(v);},()=>{});return()=>{live=false;};},[connection,changeKey,refresh]);
  useEffect(()=>{const el=dialogRef.current;if(dialog&&!el.open)el.showModal();else if(!dialog&&el?.open)el.close();},[dialog]);
  function openDoc(path,anchor='',key=changeKey) {setDoc(d=>d?.path===path?d:null);setSyncError('');setIssue(null);setTarget({path,anchor});history.replaceState(null,'',`?${new URLSearchParams({doc:path,...(key?{change:key}:{})})}${anchor?`#${encodeURIComponent(anchor)}`:''}`);}
  function setPage(key){setChangeKey(null);setEvidence(null);setSection(key);setDoc(null);setTarget({path:null});setAgent(null);setIssue(null);setPayload([]);setBusy(true);setFilter('all');history.replaceState(null,'',location.pathname);if(key===section)setRefresh(v=>v+1);}
  function handle(e){setIssue(e);if(e.code==='DISCONNECTED'||e.code==='FORBIDDEN')setConnection('closed');}
  const perform=(op,args)=>api(op,args).then(r=>{setNotice('操作结果已更新');setValidation(r);},handle);
  const clip=(s)=>navigator.clipboard.writeText(s).then(()=>setNotice('已复制'),handle);
  const launch=(op,args={})=>{setNotice('');setDialog({op,fields:args,plan:null,error:null});};
  const revise=(k,v)=>setDialog(d=>({...d,fields:{...d.fields,[k]:v}}));
  async function modalSubmit(e){e.preventDefault();setPending(true);try{
    const args=dialog.op==='ai.apply'?JSON.parse(dialog.fields.draft):dialog.fields;
    if(!dialog.plan){const plan=await api(dialog.op,args);setDialog(d=>({...d,plan,error:null}));}
    else {const r=await api(dialog.op,args,'apply',dialog.plan.token);setDialog(null);setNotice(dialog.op==='project.init'&&!r.written.length?'没有需要写入的文件':'操作已执行');setValidation(r);setRefresh(v=>v+1);}
  }catch(e){setDialog(d=>({...d,error:e}));}finally{setPending(false);}}
  const sectionTitle=navigation.find(([key])=>key===section)[2];
  const quickCommand=navigation.find(i=>i[0]===section)[3];
  const [one,two]=payload;
  const listPaths=(items)=> <Rows>{items.map(p=><Row key={p} title={p.split('/').at(-1)} sub={p} onClick={()=>openDoc(p)}/>)}</Rows>;
  const selectedChange=section==='changes'&&changeKey&&Array.isArray(one)?one.find(c=>c.directory===changeKey):null;
  const detailCrumb=target.path?fileName(target.path):changeKey?selectedChange?.title||fileName(changeKey):null;
  const changeFiles=(selectedChange?.files||[]).filter(p=>p.endsWith('.md')).sort((a,b)=>fileRank(a)-fileRank(b)||a.localeCompare(b));
  const specFiles=changeFiles.filter(p=>fileName(p)==='spec.md');
  const taskFile=changeFiles.find(p=>fileName(p)==='tasks.md');
  function chooseChange(c){setSection('changes');setChangeKey(c.directory);setValidation(null);setAgent(null);const file=c.files.find(p=>p.endsWith('/proposal.md'))||c.files.find(p=>p.endsWith('.md'));if(file)openDoc(file,'',c.directory);else{setDoc(null);setTarget({path:null});history.replaceState(null,'',`?${new URLSearchParams({change:c.directory})}`);}}
  const printVersions=v=><><div className="version-current"><strong>{v.projectVersion||'尚未发布'}</strong><span>当前项目版本</span></div><Rows>{v.capabilities.map(c=><Row key={c.capability} title={c.capability} sub={c.previousVersion?`上一版本 ${c.previousVersion}`:null} end={c.version}/>)}</Rows>{v.pending.length>0&&<p className="muted">待发布：{v.pending.map(c=>`${c.capability} ${c.version}`).join('、')}</p>}</>;
  const wideTerminal=terminalOpen&&maxTerminal;
  const sideButton=(side,open)=> <WorkspaceButton icon={side} label={`${open?'收起':'展开'}${side==='left'?'左栏':'右栏'}`} aria-expanded={open} aria-controls={`workspace-${side}`} onClick={()=>toggleSide(side,open)}/>;
  return <div className={cls('layout','adjustable-layout',layout.compact&&'compact-layout',wideTerminal&&'max-terminal')} style={{'--workspace-left':`${layout.leftSize}px`,'--workspace-right':`${layout.rightSize}px`,'--rail-width':`${railWidth}px`,'--terminal-height':terminalOpen?`${layout.terminalHeight}px`:'29px'}}>
    <header className="appbar"><div className="brand"><span className="logo">S</span><b>SpecDesk</b><span className="divider"/><span className="repo">{summary?.repository||'Repository workspace'}</span></div><div className="bar-actions"><span className="local-tag"><i/>本地工作台</span><span className="branch">⌘ {summary?.git.branch||'—'}</span>{summary?.githubUrl&&<a className="button github-link" href={summary.githubUrl} target="_blank" rel="noopener noreferrer" title="在 GitHub 打开仓库" aria-label="在 GitHub 打开仓库"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.49c-2.23.48-2.7-.95-2.7-.95-.37-.93-.89-1.18-.89-1.18-.73-.49.06-.48.06-.48.8.06 1.23.82 1.23.82.71 1.22 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.96 0-.87.31-1.59.82-2.15-.08-.2-.35-1.01.08-2.11 0 0 .67-.21 2.2.82a7.66 7.66 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.43 1.1.16 1.91.08 2.11.51.56.82 1.28.82 2.15 0 3.08-1.87 3.75-3.65 3.96.29.25.54.73.54 1.48v2.21c0 .21.15.46.55.38A8 8 0 0 0 8 0Z"/></svg></a>}<button aria-label="切换主题" title="切换主题" onClick={()=>setTheme(t=>t==='dark'?'light':'dark')}>{theme==='dark'?'☀':'◐'}</button><CliHelp/></div></header>
    <aside className={cls('sidebar','workspace-left',!layout.leftOpen&&'workspace-rail')}>
      <header className="workspace-side-head">{sideButton('left',layout.leftOpen)}{layout.leftOpen&&<span className="eyebrow">工作区</span>}</header>
      <nav id="workspace-left" hidden={!layout.leftOpen} aria-label="工作区导航">{navigation.map(([key,icon,title])=><button className={cls('nav-item',key===section&&'active')} key={key} onClick={()=>{setPage(key);if(layout.compact)layout.setOpen('left',false);}}><span>{icon}</span>{title}</button>)}<div className="sidebar-bottom"><i/> Git 仓库 · 唯一事实源 <small>本地回环 / v0.1</small></div></nav>
    </aside>
    {layout.leftOpen&&!layout.compact&&<div className="workspace-gutter workspace-gutter-left" {...layout.gutter('left')}/>}
    <main id="main" className="main" hidden={wideTerminal}>
      <nav className="breadcrumb" aria-label="面包屑导航">
        {section==='overview'&&!detailCrumb?<span aria-current="page">工作区 / {sectionTitle}</span>:<>
          <button type="button" onClick={()=>setPage('overview')}>工作区</button><span className="breadcrumb-separator" aria-hidden="true">/</span>
          {detailCrumb?<><button type="button" onClick={()=>setPage(section)}>{sectionTitle}</button><span className="breadcrumb-separator" aria-hidden="true">/</span><span aria-current="page">{detailCrumb}</span></>:<span aria-current="page">{sectionTitle}</span>}
        </>}
      </nav>
      {connection==='connecting'&&<Empty>正在连接本地服务…</Empty>}
      {connection==='closed'&&<div role="alert" className="alert">本地服务已关闭或访问凭证未连接。请重新执行 <code>specdesk ui</code>。{issue&&<p>{issue.message}</p>}</div>}
      {connection==='connected'&&<>
        {issue&&<div role="alert" className="alert">{issue.code}: {issue.message}{issue.details&&<pre>{JSON.stringify(issue.details,null,2)}</pre>}<button onClick={()=>setIssue(null)}>关闭</button></div>}
        {notice&&<div role="status" className="notice">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
        {busy&&<p className="muted" role="status">正在读取仓库…</p>}
        {!changeKey&&<div className="page-title"><div><div className="eyebrow">REPOSITORY GOVERNANCE</div><h1>{doc?.title||navigation.find(i=>i[0]===section)[2]}</h1><p>{doc?.path||({overview:'从仓库文件查看需求、规范、架构和交付状态。',changes:'OpenSpec 变更、任务进度与能力版本。',standards:'管理项目 Skill。',architecture:'查看当前架构与重要历史版本。',docs:'浏览仓库 Markdown、结构图和资源。',git:'检查工作区与暂存区，再确认提交或推送。',plugins:'查看已配置的工具，复制变更上下文或导入草稿。'})[section]}</p></div><div className="actions">{section==='architecture'&&one?.scenario&&<PromptEditor api={api} scenario={one?.scenario} clip={clip} onError={handle}/>}<button onClick={()=>{setValidation(null);setRefresh(v=>v+1);}}>↻ 刷新</button></div></div>}
        {!changeKey&&doc&&<Panel title="文档正文" action={<div className="actions"><button onClick={()=>perform('doc.check',{path:doc.path})}>检查链接</button><a className="button" href={rawURL(doc.path)} target="_blank" rel="noopener noreferrer">原文 ↗</a><button onClick={()=>{setDoc(null);setTarget({path:null});history.replaceState(null,'',location.pathname);}}>关闭文档</button></div>}><Document doc={doc} theme={theme} open={openDoc}/></Panel>}
        {!busy&&section==='overview'&&one&&<>
          <div className="metrics">{[['正式版本',one.versions.projectVersion||'未发布','changes'],['进行中变更',one.activeChanges.length,'changes'],['项目 Skill',one.skillCount??'—','standards'],['工作区改动',one.git.files.length,'git']].map(([n,v,k])=><button key={n} onClick={()=>setPage(k)}><small>{n}</small><strong>{v}</strong><span>查看详情 ↗</span></button>)}</div>
          {two&&<Panel title="项目接入" detail={two.root} action={<button className="primary" disabled={!two.git||two.layout==='occupied'} onClick={()=>launch('project.init')}>初始化 SpecDesk</button>}>
            <Rows>{[
              <Row key="tool" title="随附 OpenSpec CLI" end={two.toolReady?two.openSpecVersion:'需要修复 SpecDesk 安装'}/>,
              <Row key="spec" title="OpenSpec 项目" sub={two.paths.openspecDir} end={two.openSpecReady?'已就绪':'待初始化'}/>,
              <Row key="docs" title="治理文档" sub={two.paths.docsDir} end={two.layout==='occupied'?'路径待确认':two.governanceReady?'已就绪':'待补齐'}/>,
              <Row key="rules" title="项目协作规则" sub="AGENTS.md" end={({installed:'已安装',review:'需要人工检查',missing:'未安装（可选）',append:'可追加'})[two.rules]}/>,
              <Row key="optional" title="工具指令（可选）" end={two.tools.map(t=>`${two.toolTargets[t]}：${({present:'文件齐全',partial:'部分文件',missing:'未选装',review:'需要检查'})[two.toolStatus[t]]}`).join(' · ')}/>,
            ]}</Rows>
            <div className="actions panel-actions"><button onClick={()=>api('prompt.get',{scenario:'startup'}).then(data=>clip(data.copyText),handle)}>复制项目启动提示词</button><PromptEditor api={api}/>{!two.toolReady&&<button onClick={()=>clip('npm ci # 在 SpecDesk 源码目录运行；安装版请用原安装命令重装')}>复制修复提示</button>}</div>
            {two.layout==='occupied'&&<p className="muted">默认治理路径已被占用，请先在 openspec/specdesk/config.yaml 中指定要沿用的目录。</p>}
            {!two.git&&<p className="muted">请先在目标目录初始化 Git 仓库。</p>}
          </Panel>}
          <Panel title="进行中的 OpenSpec 变更"><Rows>{one.activeChanges.map(c=><Row key={c.id} title={c.title} sub={c.id} end={`${c.progress.completed}/${c.progress.total} 任务`} onClick={()=>{setPage('changes');chooseChange(c);}}/>)}</Rows></Panel>
          <Panel title="最近活动"><Rows>{one.git.recent.map(c=><Row key={c.commit} title={c.title} sub={c.date} end={c.commit}/>)}</Rows></Panel>
          {!two&&one.directories.some(d=>!d.exists)&&<Panel title="缺失目录"><Rows>{one.directories.filter(d=>!d.exists).map(d=><Row key={d.kind} title={d.path} sub="未找到该目录" end="创建骨架" onClick={()=>launch('skeleton.create',{kind:d.kind})}/>)}</Rows></Panel>}
        </>}
        {section==='changes'&&(changeKey||(!busy&&one))&&<>
          {changeKey?<div className="requirement-layout">
            <section className="panel requirement-reader">
              <header className="requirement-header"><div><button onClick={()=>setPage('changes')}>← 返回变更列表</button><h1>{selectedChange?.title||doc?.title||'需求文档'}</h1>{selectedChange&&<small>{selectedChange.id}</small>}</div></header>
              <div className="requirement-toolbar">
                <nav aria-label="需求文档">{changeFiles.map(p=>fileName(p)!=='spec.md'||specFiles.length===1
                  ?<PathTip key={p} paths={[p]}><button aria-current={p===target.path?'page':undefined} onClick={()=>openDoc(p)}>{fileLabel(p,changeFiles)}</button></PathTip>
                  :p===specFiles[0]&&<PathTip key={p} paths={specFiles}><select aria-label="选择规范" value={specFiles.includes(target.path)?target.path:''} onChange={e=>{if(e.target.value)openDoc(e.target.value);}}><option value="" disabled>规范</option>{specFiles.map(f=><option key={f} value={f}>{fileLabel(f,changeFiles)}</option>)}</select></PathTip>)}</nav>
                {target.path&&<PathTip paths={[target.path]}><a className="button" href={rawURL(target.path)} target="_blank" rel="noopener noreferrer">查看原文 ↗</a></PathTip>}
              </div>
              {target.path&&syncError&&<div role="alert" className="alert">{syncError}{doc?'，下方显示上次读取的内容。':'。'}</div>}
              {doc?<Document doc={doc} theme={theme} open={(p,a)=>changeFiles.includes(p)?openDoc(p,a):(setChangeKey(null),setSection('docs'),openDoc(p,a,null))}/>:!target.path?<Empty>请选择一份需求文档</Empty>:!syncError&&<Empty><span role="status">正在读取需求文档…</span></Empty>}
            </section>
          </div>:<>
          <Panel title="变更列表">{one.length===0?<Empty>还没有需求变更。在项目根目录运行 <code>specdesk openspec new change add-example</code>，将 add-example 换成你的变更 ID，创建后点击刷新。</Empty>:<Rows>{one.map(c=><Row key={c.directory} title={c.title} sub={`${c.id} · ${formatChangeDate(c.archivedAt||c.createdAt)}`} end={<Status value={changeStatus(c)}/>} onClick={()=>chooseChange(c)}/>)}</Rows>}</Panel>
          <Panel title="能力版本">{printVersions(two)}</Panel>
          <Panel title="版本时间线" action={<select aria-label="筛选时间线" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','active','archived','major','minor','patch',...two.capabilities.map(c=>`cap:${c.capability}`)].map(k=><option key={k} value={k}>{k==='all'?'全部':statusName[k]||k.replace('cap:','')}</option>)}</select>}><Rows>{[...two.pending.map(c=>({...c,state:'active'})),...two.timeline.map(c=>({...c,state:'archived'}))].filter(c=>filter==='all'||[c.state,c.bump,`cap:${c.capability}`].includes(filter)).map((c,i)=><Row key={i} title={`${c.capability} · ${c.version}`} sub={[c.changeId,c.archivedAt,c.commit,c.summary].filter(Boolean).join(' · ')} end={<Status value={c.bump||c.state}/>}/>)}</Rows></Panel>
                  </>}
        </>}
        {section==='standards'&&<ProjectSkills api={api} refresh={refresh}/>}
        {!busy&&section==='architecture'&&one&&<>
          <Panel title="当前架构">
            {one.overview?<Rows>{[<Row key={one.overview} title="架构总览" sub={one.overview} onClick={()=>openDoc(one.overview)}/>]}</Rows>:<Empty>
              {one.scenario==='create' && '尚未建立架构总览。复制首次架构分析提示词交给所用的 Agent，确认写入后点击刷新。'}
              {one.scenario==='organize' && '已有架构文档，尚未指定总览。使用架构整理提示词选择入口。'}
              {one.scenario==='repair' && '配置的总览路径失效。使用架构修复提示词核对入口。'}
              <br/>总览入口由 <code>openspec/specdesk/config.yaml</code> 中的 <code>architectureOverview</code> 指定。
            </Empty>}
            {one.current.length>0&&<><h3 className="panel-actions">模块文档</h3>{listPaths(one.current)}</>}
          </Panel>
          {one.history.length>0&&<section className="panel"><details><summary>历史架构（{one.history.length}）</summary>{listPaths(one.history)}</details></section>}
        </>}
        {!busy&&section==='docs'&&one?.sources&&<Panel title="仓库文档"><DocumentIndex index={one} api={api} listPaths={listPaths} onUpdate={index=>setPayload([index])}/></Panel>}
        {!busy&&section==='git'&&one&&<><Panel title="工作区" detail={`${one.branch||'detached'} · ↑ ${one.ahead} / ↓ ${one.behind}`} action={<div className="actions"><button onClick={()=>launch('git.commit')}>预览提交</button><button onClick={()=>launch('git.push')}>预览推送</button></div>}><Rows>{one.files.map(f=><Row key={f.path} title={f.path} sub={f.previousPath} end={<Status value={f.status}/>}/>)}</Rows></Panel><Panel title="Git diff"><details open><summary>已暂存</summary><pre>{two.staged||'没有已暂存差异'}</pre></details><details><summary>未暂存</summary><pre>{two.working||'没有未暂存差异'}</pre></details></Panel><Panel title="最近提交"><Rows>{one.recent.map(c=><Row key={c.commit} title={c.title} sub={c.date} end={c.commit}/>)}</Rows></Panel></>}
        {!busy&&section==='plugins'&&one&&<><Panel title="适配器" detail="仅发现配置，不启动未经批准的插件。"><Rows>{one.plugins.map(p=><Row key={p.id} title={p.name} sub={`${p.kind} · ${p.capabilities.join(' / ')}`} end={<Status value={p.status}/>}/>)}</Rows></Panel><Panel title="导入外部草稿" detail="可复制本地上下文，交给所用的 Agent 处理。" action={<button className="primary" onClick={()=>launch('ai.apply')}>导入草稿</button>}><div className="actions panel-actions"><button onClick={()=>api('ai.summarize-diff').then(setAgent,handle)}>组装 Git diff 上下文</button></div></Panel></>}
        {agent&&<Panel title="离线上下文" action={<button onClick={()=>clip(JSON.stringify(agent,null,2))}>复制 JSON</button>}><pre>{JSON.stringify(agent,null,2)}</pre></Panel>}
        {validation&&<Panel title="最近操作结果" action={<button onClick={()=>setValidation(null)}>关闭</button>}><pre>{JSON.stringify(validation,null,2)}</pre></Panel>}
      </>}
    </main>
    {layout.rightOpen&&!layout.compact&&!wideTerminal&&<div className="workspace-gutter workspace-gutter-right" {...layout.gutter('right')}/>}
    <aside hidden={wideTerminal} className={cls('context','workspace-right',!layout.rightOpen&&'workspace-rail')} aria-label={rightTitle}>
      <header className="workspace-side-head">{layout.rightOpen&&<h2>{rightTitle}</h2>}{layout.rightOpen&&changeKey&&<button type="button" disabled={busy||connection!=='connected'} onClick={()=>{setBusy(true);setRefresh(v=>v+1);}}>{busy?'更新中…':'更新状态'}</button>}{sideButton('right',layout.rightOpen)}</header>
      <div id="workspace-right" hidden={!layout.rightOpen}>{changeKey?<>
              {selectedChange&&<section className="requirement-status-block"><Status value={changeStatus(selectedChange)}/><div className="requirement-progress"><strong>任务 {selectedChange.progress.completed} / {selectedChange.progress.total}</strong>{taskFile&&<PathTip paths={[taskFile]}><button onClick={()=>openDoc(taskFile)}>查看任务</button></PathTip>}</div>{selectedChange.progress.total>0&&<progress aria-label="任务进度" value={selectedChange.progress.completed} max={selectedChange.progress.total}/>}</section>}
              <section className="requirement-status-block"><h3>阶段证据</h3>{evidence?<Rows>{evidence.stages.map(s=><Row key={s.stage} title={s.stage} sub={s.summary} end={s.commit} onClick={s.path?()=>openDoc(s.path):undefined}/>)}</Rows>:<p className="muted">暂无阶段证据</p>}</section>
              {evidence?.related.length>0&&<section className="requirement-status-block"><h3>关联文档</h3>{listPaths(evidence.related)}</section>}
              {selectedChange&&<section className="requirement-status-block"><h3>治理操作</h3><div className="actions">{selectedChange.state==='active'&&<><button onClick={()=>perform('change.validate',{id:selectedChange.id})}>OpenSpec 校验</button><button onClick={()=>launch('change.archive',{id:selectedChange.id})}>预览归档</button></>}<button onClick={()=>api('git.diff').then(setValidation,handle)}>工作区 diff</button></div></section>}
    </>:<><div className="context-block"><label>仓库</label><strong>{summary?.repository||'—'}</strong><label>分支</label><code>{summary?.git.branch||'—'}</code><label>正式版本</label><strong>{summary?.versions.projectVersion||'尚未发布'}</strong></div>
      <div className="context-block"><h3>快捷操作</h3><button onClick={()=>perform('open',{path:'.'})}>↗ 打开仓库</button><button onClick={()=>clip(quickCommand)}>⧉ 复制 CLI 命令</button><button onClick={()=>clip(`${quickCommand} --help`)}>⧉ 复制 CLI 帮助命令</button>{doc&&<><button onClick={()=>perform('open',{path:doc.path})}>↗ 打开当前文件</button><button onClick={()=>perform('open',{path:doc.path,reveal:true})}>↗ 在文件管理器中显示</button><button onClick={()=>clip(doc.path)}>⧉ 复制文件路径</button><button onClick={()=>clip(`[${doc.title}](${doc.path})`)}>⧉ 复制 Markdown 链接</button></>}</div>
      {doc?.toc.length>0&&<div className="context-block"><h3>页内目录</h3>{doc.toc.map(t=><a key={t.anchor} style={{paddingInlineStart:Math.max(0,t.level-1)*10+8}} href={`#${encodeURIComponent(t.anchor)}`}>{t.text}</a>)}</div>}
      </>}</div>
    </aside>
    <section className={cls('terminal-pane',!terminalOpen&&'terminal-collapsed')} aria-label="工作台终端">
      {terminalOpen&&!wideTerminal&&<div className="terminal-gutter" {...layout.gutter('terminalHeight')}/>}
      <header className="terminal-header"><h2>终端</h2><div className="terminal-tools" ref={setTerminalToolbar}/><div className="actions">
        {terminalOpen&&<WorkspaceButton icon={wideTerminal?'restore':'max'} label={wideTerminal?'恢复终端高度':'最大化终端'} aria-pressed={wideTerminal} onClick={()=>setMaxTerminal(v=>!v)}/>}
        <WorkspaceButton icon={terminalOpen?'down':'up'} label={terminalOpen?'收起终端':'展开终端'} aria-expanded={terminalOpen} aria-controls="workspace-terminal" disabled={connection!=='connected'&&!terminalOpen} onClick={toggleTerminal}/>
      </div></header>
      <div id="workspace-terminal" hidden={!terminalOpen}>
        {terminalStarted&&connection==='connected'&&<React.Suspense fallback={<Empty>正在加载终端…</Empty>}><RequirementTerminal toolbar={terminalToolbar} expanded={terminalOpen}/></React.Suspense>}
      </div>
    </section>
    <dialog ref={dialogRef} onCancel={e=>{e.preventDefault();if(!pending)setDialog(null);}}>{dialog&&<form onSubmit={modalSubmit}><div className="dialog-head"><div><div className="eyebrow">REVIEW REQUIRED</div><h2>{schemas[dialog.op][0]}</h2></div><button type="button" disabled={pending} onClick={()=>setDialog(null)} aria-label="关闭弹窗">×</button></div><div className="dialog-body">{dialog.error&&<div role="alert" className="alert">{dialog.error.message}{dialog.error.details&&<pre>{JSON.stringify(dialog.error.details,null,2)}</pre>}</div>}{!dialog.plan?dialog.op==='project.init'?<><p>目标仓库：{two?.root}</p><fieldset><legend>选装工具指令（使用通用提示词可跳过）</legend>{(two?.tools||[]).map(tool=><label key={tool}><input type="checkbox" checked={(dialog.fields.tools||[]).includes(tool)} onChange={e=>revise('tools',e.target.checked?[...(dialog.fields.tools||[]),tool]:(dialog.fields.tools||[]).filter(t=>t!==tool))}/>{two.toolTargets[tool]}</label>)}</fieldset><label><input type="checkbox" checked={dialog.fields.skipRules===false} onChange={e=>revise('skipRules',!e.target.checked)}/>在根目录创建或追加 AGENTS.md 协作规则</label></>:schemas[dialog.op][1].map(([k,title,placeholder])=><label key={k}>{title}{Array.isArray(placeholder)?<select required value={dialog.fields[k]||''} onChange={e=>revise(k,e.target.value)}><option value="">选择状态</option>{placeholder.map(s=><option key={s} value={s}>{statusName[s]}</option>)}</select>:placeholder==='json'?<textarea required rows={9} value={dialog.fields[k]||''} onChange={e=>revise(k,e.target.value)} placeholder='{"files":[…]}'/>:<input required value={dialog.fields[k]||''} onChange={e=>revise(k,e.target.value)} placeholder={placeholder}/>}</label>):<><p>下面是拟执行内容，仓库尚未被此操作修改。</p>{dialog.plan.scope&&<pre>{JSON.stringify(dialog.plan.scope,null,2)}</pre>}{dialog.plan.command&&<pre>{dialog.plan.command.join(' ')}</pre>}{dialog.plan.target&&<p>目标：{dialog.plan.target}</p>}{dialog.plan.commits&&<pre>{dialog.plan.commits}</pre>}{dialog.plan.validation&&<pre>{JSON.stringify(dialog.plan.validation,null,2)}</pre>}{dialog.plan.diff&&<pre>{dialog.plan.diff}</pre>}{dialog.plan.files?.map(f=><pre key={f.path}>{f.diff}</pre>)}</>}</div><div className="dialog-footer"><button type="button" disabled={pending} onClick={()=>dialog.plan?setDialog(d=>({...d,plan:null,error:null})):setDialog(null)}>{dialog.plan?'返回修改':'取消'}</button><button className="primary" disabled={pending}>{pending?'处理中…':dialog.plan?'确认并执行':'检查并预览'}</button></div></form>}</dialog>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { run, fail, document } from './repository.mjs';
import { createPublication, normalizeDraft } from './publication.mjs';

const full=/^(?:看看|查看|展示|给我看看|显示)(?:这版|当前)?完整(?:需求)?草稿[。？?]?$/;
const approve=/^(?:允许发送(?:给模型)?|同意发送(?:给模型)?|允许使用(?:该)?模型)[。！!]?$/;
const preview=/^(?:看看|查看|审阅|给我看看)(?:这版|当前)?(?:完整)?(?:草稿|定稿|最终稿|差异|diff)(?:会写什么)?[。？?]?$/i;
const previewIntent=text=>preview.test(text)||/^(?:看看|给我看看)这版写进去是什么样[。？?]?$/.test(text);
const publish=/^(?:(?:好[，, ]*)?(?:就)?按(?:这版|当前版|这一版|刚才这版|刚才的版本)(?:需求)?(?:定稿|写入|保存)|(?:确认|同意|可以)定稿|确认写入|定稿)(?:[，,；; ]*(?:先)?(?:不|别)开发)?[。！!]?$/;
const start=/^(?:现在)?(?:可以)?(?:开始开发|开始实现|开工)[。！!]?$/;
const summary=/^(?:把|将)(?:这份|刚才的|当前的)?(?:总结|结论)(?:另存|写入|保存|写)(?:成|为|到)?(?:一份)?(?:新)?文档[。！!]?$/;
const idPattern=/^[0-9a-f-]{36}$/;
const trim=(value,n)=>typeof value==='string'?value.trim().slice(0,n):'';
const delta=(a,b)=>Object.keys(b).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k]));
const now=()=>new Date().toISOString();
const labels={title:'标题',goal:'目标',scope:'范围',nonGoals:'非目标',acceptance:'验收',suggestions:'建议',openQuestions:'待确认',summary:'总结正文'};
export function discussions(w,provider) {
  const storage=()=>path.join(run(w.root,'git',['rev-parse','--absolute-git-dir']).stdout,'specdesk-discussions');
  const running=new Set();
  function folder(create=false) {
    const s=storage(); if(create)fs.mkdirSync(s,{mode:0o700,recursive:true});
    const info=fs.lstatSync(s,{throwIfNoEntry:false});
    if(info && !info.isDirectory()) fail('INVALID_PATH','会话目录不是普通目录');
    return s;
  }
  function read(id) {
    if(!idPattern.test(id)) fail('INVALID_INPUT','无效会话 ID');
    const file=path.join(folder(),`${id}.json`), s=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!s?.isFile()) fail('NOT_FOUND','找不到讨论');
    return JSON.parse(fs.readFileSync(file,'utf8'));
  }
  function save(x) {
    const dir=folder(true), stage=path.join(dir,`${randomUUID()}.tmp`);
    x.updatedAt=now();
    try {fs.writeFileSync(stage,JSON.stringify(x),{mode:0o600,flag:'wx'});fs.renameSync(stage,path.join(dir,`${x.id}.json`));}
    finally {fs.rmSync(stage,{force:true});}
  }
  function index() {
    const s=folder();
    const sessions=fs.existsSync(s)?fs.readdirSync(s).filter(f=>idPattern.test(f.slice(0,-5))&&f.endsWith('.json')).map(f=>read(f.slice(0,-5))).map(({id,draft,updatedAt,publication,topic,mode})=>({id,title:draft.title||topic||'新需求讨论',mode,updatedAt,publication})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)):[];
    return {sessions,provider:provider.status()};
  }
  function create(args) {
    const paths=[...new Set(Array.isArray(args.paths)?args.paths:[])];
    if(paths.length>10 || paths.some(p=>typeof p!=='string'||!p.endsWith('.md'))) fail('INVALID_INPUT','最多绑定 10 份 Markdown');
    const sources=paths.map(p=>{ const d=document(w,p);return {path:d.path,title:d.title,content:d.content.slice(0,8000)}; });
    const item={id:randomUUID(),topic:trim(args.topic,100),mode:sources.length?'reference':'requirement',sources,messages:[],history:[],revision:0,draft:normalizeDraft(),confirmed:[],review:null,publication:null,startedAt:null,approvedModel:null};
    item.modelRef=provider.defaultRef?.()||'env';
    save(item);return view(item);
  }
  const modelRef=s=>s.modelRef || 'env';
  function view(s) {return {...s,modelRef:modelRef(s),sources:s.sources.map(({path,title})=>({path,title})),provider:provider.status(modelRef(s))};}
  function select(id,ref) {
    if(running.has(id))fail('STALE_PREVIEW','请先停止本轮讨论');
    const s=read(id);
    if(typeof ref!=='string'||(ref!=='env'&&!provider.status(ref).model))fail('NOT_FOUND','找不到模型配置');
    if(modelRef(s)!==ref) {s.modelRef=ref;s.approvedModel=null;save(s);}
    return view(s);
  }
  function prepare(s,kind) {
    const slug=s.draft.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50).replace(/-$/,'');
    const id=`${kind==='summary'?'summary':'add'}-${slug||'discussion'}-${s.id.slice(0,8)}`;
    const args={kind,id,draft:s.draft,confirmed:s.confirmed,sources:s.sources.map(d=>d.path),publishedAt:now()};
    const plan=createPublication(w,args);
    s.review={revision:s.revision,plan,args};
    return '已在右侧展示拟写入的文件与差异，尚未写入。确认无误后，可以直接说「就按这版定稿」。';
  }
  async function turn(id,args,{signal,emit}) {
    if(running.has(id))fail('STALE_PREVIEW','上一轮仍在运行');
    const s=read(id), text=trim(args.text,8000);
    if(!text)fail('INVALID_INPUT','请输入讨论内容');
    if(s.revision!==args.revision)fail('STALE_PREVIEW','草稿已更新，请重新打开讨论');
    running.add(id);
    try {
      let reply,citations=[];
      const ref=modelRef(s), state=provider.status(ref), binding=state.binding??state.model;
      s.modelRef=ref;
      if(approve.test(text)) {
        if(!state.ready||args.approvedModel!==binding)fail('INVALID_INPUT','模型不可用或已变化，请刷新会话');
        s.approvedModel=binding;reply='已允许将此会话内容和右侧列出的引用发送给该模型。现在可以继续讨论。';
      } else if(full.test(text)) {
        s.showDraft=true;reply='已在右侧展开完整草稿；没有写入仓库。';
      } else if(start.test(text)) {
        if(s.publication?.kind!=='requirement')reply='还没有定稿需求，暂不记录开工。';
        else if(s.startedAt)reply='开工指令已记录；SpecDesk 不自动执行开发。';
        else {s.startedAt=now();reply='已记录开工指令，关联本次定稿；未派发或执行开发。';}
      } else if(publish.test(text)) {
        if(s.publication) reply='此讨论已经定稿，不会重复写入。';
        else if(!s.review || s.review.revision!==s.revision || s.review.plan.token!==args.review) {
          reply=prepare(s,s.mode==='requirement'?'requirement':'summary');
        } else {
          s.publication={...createPublication(w,s.review.args,'apply',s.review.plan.token),at:now(),revision:s.revision};
          s.review=null;reply='已写入右侧列出的仓库文件。没有自动开工或提交 Git。';
        }
      } else if(previewIntent(text)||summary.test(text)) {
        if(s.publication)reply='此讨论已定稿，可在右侧查看落盘结果。';
        else reply=prepare(s,s.mode==='requirement'?'requirement':'summary');
      } else {
        if(!state.ready)fail('TOOL_MISSING',state.reason||'Pi 未启用');
        if(s.approvedModel!==binding)fail('FORBIDDEN','请查看模型和引用范围，然后在聊天中说「允许发送」');
        if(args.approvedModel!==binding)fail('STALE_PREVIEW','当前页面显示的模型已变化，请刷新会话后重试');
        const result=await provider.respond({topic:s.topic,mode:s.mode,history:s.messages.slice(-12).map(m=>({role:m.role,text:m.text.slice(0,3000)})),draft:s.draft,confirmed:s.confirmed,sources:s.sources,text},{signal,emit,root:w.root,modelRef:ref,binding});
        signal.throwIfAborted();
        reply=trim(result.reply,16000);
        if(!reply)fail('PROVIDER_FAILED','Pi 未返回可显示内容');
        citations=[...new Set(Array.isArray(result.citations)?result.citations:[])].filter(p=>s.sources.some(d=>d.path===p));
        if(!s.publication) {
          // Only a direct user statement can populate confirmed decisions; the model has no write authority.
          const decision=text.match(/^(?:我确认|已决定|决定)[：:]\s*(.+)$/s)?.[1] || text.match(/^(?:我们)?(?:就按|确定采用)(.{1,400})$/)?.[1];
          const data=result.draft?normalizeDraft(result.draft):s.draft;
          const changed=delta(s.draft,data);
          if(decision) {s.confirmed=[...s.confirmed,trim(decision,800)].slice(-20);changed.push('confirmed');}
          if(changed.length){s.revision++;s.draft=data;s.review=null;s.history.push({revision:s.revision,turn:s.messages.length/2+1,at:now(),changes:changed.map(k=>labels[k]||'用户明确确认'),draft:data,confirmed:s.confirmed});}
        }
      }
      s.lastChanges=s.history.at(-1)?.revision===s.revision&&s.history.at(-1)?.turn===s.messages.length/2+1?s.history.at(-1).changes:[];
      s.messages.push({role:'user',text,at:now()},{role:'assistant',text:reply,at:now(),citations});
      save(s); return view(s);
    } finally {running.delete(id);}
  }
  return {index,create,read:id=>view(read(id)),turn,select};
}

export function stageEvidence(change) {
  const proposal=change.files.find(p=>p.endsWith('/proposal.md'));
  const tasks=change.files.find(p=>p.endsWith('/tasks.md'));
  const acceptance=change.files.find(p=>/\/(verification|acceptance)\.md$/.test(p));
  return [
    {stage:'讨论',summary:'未记录'},
    {stage:'定稿',summary:proposal?'仓库提案':'未记录',path:proposal},
    {stage:'开发',summary:tasks?`${change.progress.completed}/${change.progress.total} 项任务（以清单为准）`:'未记录',path:tasks,commit:/^[a-f0-9]{7,40}$/.test(change.metadata.commit)?change.metadata.commit:null},
    {stage:'验收',summary:acceptance?'有验收记录':'未记录',path:acceptance},
    {stage:'归档',summary:change.archivedAt||'尚未归档',path:change.state==='archived'?proposal:undefined},
  ];
}

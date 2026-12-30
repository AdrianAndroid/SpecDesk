import React,{useId,useRef} from 'react';
import {commands} from './cli-help.mjs';
import './cli-help.css';

export function CliHelp(){
  const dialog=useRef(null), title=useId();
  return <>
    <button type="button" className="cli-help-trigger" title="命令帮助" aria-label="命令帮助" aria-haspopup="dialog" onClick={()=>dialog.current.showModal()}>?</button>
    <dialog ref={dialog} className="cli-help" aria-labelledby={title}>
      <header className="dialog-head"><h2 id={title}>CLI 命令帮助</h2><button type="button" aria-label="关闭命令帮助" onClick={()=>dialog.current.close()}>×</button></header>
      <div className="dialog-body cli-help-body">
        <p className="cli-help-intro"><code>specdesk --repo &lt;dir&gt;</code> 可指定目标仓库；不带命令运行 <code>specdesk</code> 会显示帮助。本页仅展示命令，不会执行。</p>
        <section>
          <h3>四个命令</h3>
          <dl>{commands.map(([name,description,args])=><div key={name}><dt><code>specdesk {name}{args&&` ${args}`}</code></dt><dd>{description}</dd></div>)}</dl>
        </section>
        <section>
          <h3>常用写法</h3>
          <dl>
            <div><dt><code>specdesk init --help</code> / <code>specdesk ui --help</code> / <code>specdesk op --help</code></dt><dd>查看各自的完整参数和示例。</dd></div>
            <div><dt><code>specdesk init --json</code></dt><dd>以 JSON 预览，脚本从 <code>data.token</code> 获取令牌。</dd></div>
            <div><dt><code>specdesk init --yes --confirm &lt;token&gt;</code></dt><dd>按此前的预览执行初始化。</dd></div>
            <div><dt><code>specdesk op --list</code> / <code>specdesk op skill.list</code></dt><dd>列出 Web 对应的操作名，或直接查看项目 Skill；不需要启动 Web。</dd></div>
            <div><dt><code>{`specdesk op skill.configure --args '{"id":"frontend-design","enabled":true,"scope":"all"}'`}</code></dt><dd>预览写入并取得 <code>data.token</code>，不修改仓库；使用相同参数加 <code>--confirm &lt;token&gt;</code> 才执行。</dd></div>
            <div><dt><code>specdesk openspec list</code> / <code>specdesk openspec validate &lt;变更 ID&gt; --strict</code></dt><dd>列出需求变更，或运行原生严格校验。</dd></div>
          </dl>
        </section>
      </div>
    </dialog>
  </>;
}

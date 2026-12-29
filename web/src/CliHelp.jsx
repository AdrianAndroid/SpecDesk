import React,{useId,useRef} from 'react';
import {commandGroups} from './cli-help.mjs';
import './cli-help.css';

export function CliHelp(){
  const dialog=useRef(null), title=useId();
  return <>
    <button type="button" className="cli-help-trigger" title="命令帮助" aria-label="命令帮助" aria-haspopup="dialog" onClick={()=>dialog.current.showModal()}>?</button>
    <dialog ref={dialog} className="cli-help" aria-labelledby={title}>
      <header className="dialog-head"><h2 id={title}>CLI 命令帮助</h2><button type="button" aria-label="关闭命令帮助" onClick={()=>dialog.current.close()}>×</button></header>
      <div className="dialog-body cli-help-body">
        <p className="cli-help-intro"><strong>首次接入项目：</strong>在目标 Git 仓库的终端运行 <code>specdesk project init</code>，核对 OpenSpec 和治理文件的预览，再输入 <code>y</code> 或 <code>yes</code> 确认。直接回车取消。</p>
        <p>通用参数：<code>--repo &lt;dir&gt;</code> 指定仓库，<code>--json</code> 输出 JSON，<code>--help</code> 查看具体命令的完整参数。不带子命令运行 <code>specdesk</code> 会显示总览。</p>
        <p><code>--dry-run</code> 只看预览。脚本执行 <code>project init</code>，或确认变更 <code>doc scan add/remove/limit</code> 时，先用 <code>--json</code> 获取预览令牌，再以 <code>--yes --confirm &lt;token&gt;</code> 执行。本页仅展示说明，不会执行命令。</p>
        {commandGroups.map(([group,commands])=><section key={group}>
          <h3>{group}</h3>
          <dl>{commands.map(([name,description,args])=><div key={name}><dt><code>specdesk {name}{args&&` ${args}`}</code></dt><dd>{description}</dd></div>)}</dl>
        </section>)}
      </div>
    </dialog>
  </>;
}

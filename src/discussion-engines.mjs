import { fail } from './repository.mjs';

export function discussionEngines(pi,{myflicker=null,onlyMyFlicker=false}={}) {
  const controlled=typeof myflicker?.respond==='function'&&typeof myflicker.identity==='string'&&!!myflicker.identity;
  function status(ref) {
    if(ref==='myflicker')return {
      kind:'myflicker',model:'MyFlicker',ready:controlled,
      binding:controlled?`myflicker:${myflicker.identity}`:null,
      reason:controlled?null:'未配置能隔离文件和终端工具的 MyFlicker 讨论运行方式',
    };
    const state=pi.status(ref);
    return {...state,kind:'personal',...(onlyMyFlicker?{ready:false,blocked:true,reason:'此工作区禁止将讨论发送给个人模型'}:{})};
  }
  async function respond(input,options) {
    const state=status(options.modelRef);
    if(!state.ready)fail('TOOL_MISSING',state.reason);
    if(options.modelRef==='myflicker') {
      if(options.binding!==state.binding)fail('STALE_PREVIEW','MyFlicker 运行方式已变化，请重新授权');
      const {root,...context}=options;
      return myflicker.respond(input,context);
    }
    return pi.respond(input,options);
  }
  return {status,respond,defaultRef:()=> 'myflicker'};
}

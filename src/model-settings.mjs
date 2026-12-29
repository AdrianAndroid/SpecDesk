import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fail } from './repository.mjs';

const service='com.specdesk.model-provider';
const idPattern=/^[0-9a-f-]{36}$/;
export function keychain(filename) {
  function call(args,input) { return spawnSync('/usr/bin/security',args,{input,encoding:'utf8',timeout:15000,maxBuffer:16384}); }
  const location=filename?[filename]:[];
  function requireMac(){if(process.platform!=='darwin')fail('UNSUPPORTED','目前仅 macOS 支持保存 API Key');}
  return {
    get(id){requireMac();const r=call(['find-generic-password','-a',id,'-s',service,'-w',...location]);if(r.status!==0||!r.stdout.trim())fail('CREDENTIAL_UNAVAILABLE','无法读取钥匙串中的 API Key');return r.stdout.trim();},
    set(id,key){requireMac();if(!/^[0-9a-f.-]+$/.test(id)||filename&&/["\\\r\n]/.test(filename))fail('INVALID_CONFIG','无效钥匙串标识');const hex=Buffer.from(key).toString('hex');const target=filename?` "${filename}"`:'';const r=call(['-i'],`add-generic-password -U -a ${id} -s ${service} -X ${hex}${target}\n`);if(r.status!==0||this.get(id)!==key)fail('CREDENTIAL_UNAVAILABLE','无法保存 API Key 到钥匙串');},
    remove(id){requireMac();const r=call(['delete-generic-password','-a',id,'-s',service,...location]);if(r.status!==0)fail('CREDENTIAL_UNAVAILABLE','无法移除钥匙串中的 API Key');},
  };
}
function field(v,label,max){if(typeof v!=='string'||!v.trim()||v.length>max||/[\x00-\x1f\x7f]/.test(v))fail('INVALID_INPUT',`${label} 无效`);return v.trim();}
export function modelSettings({directory=path.join(os.homedir(),'.config','specdesk'),secrets=keychain()}={}) {
  const file=path.join(directory,'models.json');
  function load(){const info=fs.lstatSync(file,{throwIfNoEntry:false});if(!info)return {defaultId:null,profiles:[]};if(!info.isFile()||info.size>131072)fail('INVALID_CONFIG','模型配置文件无效');try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{fail('INVALID_CONFIG','模型配置文件无法读取');}}
  function write(data){fs.mkdirSync(directory,{mode:0o700,recursive:true});const temp=path.join(directory,`.models-${randomUUID()}`);try{fs.writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(temp,file);}finally{fs.rmSync(temp,{force:true});}}
  function parse(args,data){const existing=args.id?data.profiles.find(p=>p.id===args.id):null;
    if(args.id&&(typeof args.id!=='string'||!idPattern.test(args.id)||!existing))fail('NOT_FOUND','找不到模型配置');
    let url;try{url=new URL(field(args.baseUrl,'Base URL',1000));}catch{fail('INVALID_INPUT','请输入有效的 Base URL');}
    const loop=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
    if((url.protocol!=='https:'&&!(url.protocol==='http:'&&loop))||url.username||url.password||url.search||url.hash||/\/chat\/completions\/?$/.test(url.pathname))fail('INVALID_INPUT','填写 API 基础地址（如 /v1）；使用 HTTPS 或 HTTP 回环地址，不要包含认证信息、查询参数或完整接口路径');
    const baseUrl=url.href.replace(/\/+$/,'');const name=field(args.name,'显示名称',100), modelId=field(args.modelId,'模型 ID',180);
    const key=args.apiKey==null||args.apiKey===''?'':field(args.apiKey,'API Key',4096);
    if(key&&args.removeKey)fail('INVALID_INPUT','不能同时填写和移除 API Key');
    if(existing?.hasKey&&baseUrl!==existing.baseUrl&&!key&&!args.removeKey)fail('INVALID_INPUT','更换 Base URL 时，请重新输入 API Key，或明确移除旧 Key');
    const changed=!existing||baseUrl!==existing.baseUrl||modelId!==existing.modelId||!!key||!!(args.removeKey&&existing.hasKey);
    const version=changed?randomUUID():existing.version;
    const hasKey=!!(key||(!args.removeKey&&existing?.hasKey));
    return {existing,key,profile:{id:existing?.id||randomUUID(),name,baseUrl,modelId,version,hasKey,...(hasKey?{keyVersion:key?version:existing.keyVersion}:{})}};
  }
  function locked(fn){
    fs.mkdirSync(directory,{mode:0o700,recursive:true});
    const lock=path.join(directory,'.models.lock');let fd;
    try{fd=fs.openSync(lock,'wx',0o600);}catch(e){if(e.code==='EEXIST')fail('SETTINGS_BUSY','模型设置正在被修改，请稍后重试');throw e;}
    try{return fn();}finally{fs.closeSync(fd);fs.unlinkSync(lock);}
  }
  function save(args){return locked(()=>{
    const data=load(),{existing,key,profile}=parse(args,data);if(!existing&&data.profiles.length>=40)fail('TOO_LARGE','最多保存 40 个供应商配置');
    const changeSecret=!!(key||(args.removeKey&&existing?.hasKey));
    data.profiles=existing?data.profiles.map(p=>p.id===profile.id?profile:p):[...data.profiles,profile];
    if(!data.defaultId||args.makeDefault)data.defaultId=profile.id;
    // A new key gets a versioned account so old readers never use it.
    if(key){
      const account=credentialAccount(profile);
      try{secrets.set(account,key);write(data);}catch(e){try{secrets.remove(account);}catch{}throw e;}
    }else if(changeSecret){
      const old=secrets.get(credentialAccount(existing));
      secrets.remove(credentialAccount(existing));
      try{write(data);}catch(e){secrets.set(credentialAccount(existing),old);throw e;}
    }else write(data);
    if(key&&existing?.hasKey){try{secrets.remove(credentialAccount(existing));}catch{/* The old account is no longer referenced. */}}
    return data;
  });}
  function makeDefault(id){return locked(()=>{const data=load();if(!data.profiles.some(p=>p.id===id))fail('NOT_FOUND','找不到模型配置');data.defaultId=id;write(data);return data;});}
  function testProfile(args){const {existing,profile,key}=parse(args,load());return {profile,key:key||(profile.hasKey?secret(existing):'')};}
  const lookup=id=>load().profiles.find(p=>p.id===id);
  const credentialAccount=p=>`${p.id}.${p.keyVersion??p.version}`;
  const secret=p=>p.hasKey?secrets.get(credentialAccount(p)):'';
  return {list:load,save,makeDefault,testProfile,lookup,secret};
}
export const bindingToken=p=>createHash('sha256').update(JSON.stringify([p.id,p.baseUrl,p.modelId,p.version])).digest('hex');

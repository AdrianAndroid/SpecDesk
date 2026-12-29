import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { modelSettings, bindingToken, keychain } from '../src/model-settings.mjs';
import { piProvider } from '../src/pi.mjs';
import { serve } from '../src/server.mjs';
import { run } from '../src/repository.mjs';

const profile={name:'本机',baseUrl:'http://127.0.0.1:12345/v1/',modelId:'fixture'};
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'specdesk-models-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const directory=path.join(root,'settings'), keys=new Map();
  const secrets={get:id=>keys.get(id),set:(id,key)=>keys.set(id,key),remove:id=>keys.delete(id)};
  const reopen=()=>modelSettings({directory,secrets});
  return {root,directory,keys,secrets,reopen,models:reopen()};
}

test('模型配置持久化、密钥隔离、地址变化保护与绑定版本',t=>{
  const {models,reopen,keys,directory,secrets}=fixture(t);
  const key='synthetic-key-never-on-disk';
  const {defaultId,profiles:[a]}=models.save({...profile,apiKey:key});
  assert.equal(defaultId,a.id);assert.equal(a.baseUrl,'http://127.0.0.1:12345/v1');
  assert.equal(reopen().secret(a),key);
  const filename=path.join(directory,'models.json');
  assert.equal(fs.statSync(filename).mode&0o777,0o600);
  assert.ok(!fs.readFileSync(filename,'utf8').includes(key));
  assert.throws(()=>models.save({...a,baseUrl:'http://example.test/v1'}),{code:'INVALID_INPUT'});
  assert.throws(()=>models.testProfile({...a,baseUrl:'https://example.test/v1'}),{code:'INVALID_INPUT'});
  assert.throws(()=>models.save({...a,baseUrl:'https://example.test/v1'}),{code:'INVALID_INPUT'});
  assert.equal(models.testProfile(a).key,key);
  const b=models.save({...a,name:'改名'}).profiles[0];assert.equal(bindingToken(b),bindingToken(a));
  const c=models.save({...b,modelId:'changed'}).profiles[0];assert.notEqual(bindingToken(c),bindingToken(b));assert.equal(models.secret(c),key);
  const d=models.save({...c,apiKey:'new-key'}).profiles[0];assert.notEqual(bindingToken(d),bindingToken(c));assert.deepEqual([...keys.values()],['new-key']);
  const set=secrets.set;secrets.set=()=>{throw Error('injected credential failure');};
  assert.throws(()=>models.save({...d,apiKey:'bad'}),/injected credential failure/);
  secrets.set=set;assert.deepEqual(reopen().lookup(d.id),d);assert.equal(reopen().secret(d),'new-key');
  const e=models.save({...d,baseUrl:'https://example.test/v1',removeKey:true}).profiles[0];
  assert.equal(e.hasKey,false);assert.equal(keys.size,0);
});

test('鉴权后管理模型；切换默认不改变已有会话，更新地址废止旧授权',async t=>{
  const {root,models}=fixture(t);
  run(root,'git',['init','-q','-b','main']);
  const staticDir=path.join(root,'static'); fs.mkdirSync(staticDir);fs.writeFileSync(path.join(staticDir,'index.html'),'ok');
  let calls=0;const provider={defaultRef:()=>models.list().defaultId||'env',status:ref=>{const p=models.lookup(ref);return p?{ready:true,model:p.name,binding:bindingToken(p)}:{ready:false};},respond:async()=>{calls++;return {reply:'收到'};}};
  const {server,origin,url}=await serve(root,{models,provider,staticDir,idleSeconds:0});t.after(()=>server.close());
  let cookie;
  const req=(route,data)=>fetch(origin+route,{headers:{...(cookie?{Cookie:cookie}:{}),...(data?{Origin:origin,'Content-Type':'application/json'}:{})},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  const api=async(route,args)=>{const res=await req(route,args);const json=await res.json();assert.ok(res.ok,JSON.stringify(json.error));return json.data;};
  for(const [route,args] of [['/api/models'],['/api/models',profile],['/api/models/test',profile]])assert.equal((await req(route,args)).status,403);
  const auth=await req('/api/session',{token:new URL(url).hash.slice(1)});cookie=auth.headers.get('set-cookie').split(';')[0];
  const old=await api('/api/discussions',{});assert.equal(old.modelRef,'env');
  const a=(await api('/api/models',{...profile,apiKey:'fixture-secret'})).profiles[0];
  assert.ok(!(await (await req('/api/models')).text()).includes('fixture-secret'));
  const s=await api('/api/discussions',{});assert.equal(s.modelRef,a.id);
  const b=(await api('/api/models',{...profile,name:'另一个'})).profiles[1];await api('/api/models',{action:'default',id:b.id});
  assert.equal((await api(`/api/discussions/${old.id}`)).modelRef,'env');
  assert.equal((await api(`/api/discussions/${s.id}`)).modelRef,a.id);
  assert.equal((await api('/api/discussions',{})).modelRef,b.id);
  const turn=async(text,approvedModel)=>{
    const res=await req(`/api/discussions/${s.id}/turn`,{text,revision:0,approvedModel});
    return (await res.text()).trim().split('\n').map(JSON.parse).at(-1);
  };
  assert.equal((await turn('允许发送',s.provider.binding)).type,'done');
  assert.equal((await turn('继续讨论',s.provider.binding)).type,'done');assert.equal(calls,1);
  await api('/api/models',{...a,baseUrl:'http://127.0.0.1:23456/v1',removeKey:true});
  assert.equal((await turn('继续讨论',s.provider.binding)).error.code,'FORBIDDEN');
  assert.equal((await turn('允许发送',s.provider.binding)).error.code,'INVALID_INPUT');assert.equal(calls,1);
  const selected=await api(`/api/discussions/${s.id}/model`,{ref:b.id});assert.equal(selected.modelRef,b.id);assert.equal(selected.approvedModel,null);
});

test('隔离的 macOS 钥匙串：写入、读取、轮换和移除', {skip:process.platform!=='darwin'||process.env.SPECDESK_TEST_KEYCHAIN!=='1'},t=>{
  const {root,directory}=fixture(t);
  const filename=path.join(root,'isolated.keychain');
  const security=(...args)=>{
    const r=spawnSync('/usr/bin/security',args,{encoding:'utf8',timeout:15000});
    assert.equal(r.status,0,r.stderr||String(r.error));
  };
  security('create-keychain','-p','fixture-only',filename);
  try {
    security('unlock-keychain','-p','fixture-only',filename);
    const models=modelSettings({directory,secrets:keychain(filename)});
    const [a]=models.save({...profile,apiKey:'stub/with+characters='}).profiles;
    assert.equal(models.secret(a),'stub/with+characters=');
    const [b]=models.save({...a,apiKey:'rotated-credential'}).profiles;
    assert.equal(models.secret(b),'rotated-credential');
    assert.throws(()=>models.secret(a),{code:'CREDENTIAL_UNAVAILABLE'});
    assert.equal(models.save({...b,removeKey:true}).profiles[0].hasKey,false);
    assert.throws(()=>models.secret(b),{code:'CREDENTIAL_UNAVAILABLE'});
  } finally {security('delete-keychain',filename);}
});

test('Pi OpenAI 兼容流：固定探测、无 Key、认证错误与拒绝跳转',async t=>{
  const {models}=fixture(t);
  const provider=piProvider(process.env,models);
  const check=models.save(profile).profiles[0];
  if(!provider.status(check.id).ready){assert.ok(!process.env.SPECDESK_PI_HOME,'configured Pi SDK was not resolved');return t.skip('optional Pi SDK not installed');}
  const received=[];
  const server=http.createServer(async(req,res)=>{
    let body='';for await(const chunk of req)body+=chunk;
    const input=body?JSON.parse(body):null;received.push({url:req.url,authorization:req.headers.authorization,input});
    if(input?.model==='redirect'){res.writeHead(302,{Location:'/not-a-model'});res.end();return;}
    if(input?.model==='auth-error'||input?.model==='missing'){res.writeHead(input.model==='missing'?404:401,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'upstream secret detail'}}));return;}
    res.writeHead(200,{'Content-Type':'text/event-stream'});
    res.end('data: '+JSON.stringify({id:'test',object:'chat.completion.chunk',created:0,model:input.model,choices:[{index:0,delta:{role:'assistant',content:'OK'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const baseUrl=`http://127.0.0.1:${server.address().port}/v1`;
  const p={...check,baseUrl};
  assert.deepEqual(await provider.test(p,''),{passed:true});
  const [probe]=received;assert.equal(probe.url,'/v1/chat/completions');assert.equal(probe.authorization,undefined);
  assert.deepEqual(probe.input.messages,[{role:'user',content:[{type:'text',text:'Reply with OK.'}]}]);assert.equal(probe.input.stream,true);
  await assert.rejects(provider.test({...p,modelId:'auth-error'},'synthetic'),{code:'MODEL_AUTH_FAILED'});
  assert.equal(received.at(-1).authorization,'Bearer synthetic');
  await assert.rejects(provider.test({...p,modelId:'missing'},''),{code:'MODEL_NOT_FOUND'});
  await assert.rejects(provider.test({...p,modelId:'redirect'},''),{code:'PROVIDER_FAILED'});
  assert.ok(received.every(r=>r.url==='/v1/chat/completions'));
  const saved=models.save(p).profiles[0];const emitted=[];
  assert.equal((await provider.respond({text:'synthetic discussion'},{modelRef:saved.id,signal:new AbortController().signal,emit:v=>emitted.push(v)})).reply,'OK');
  assert.equal(emitted.join(''),'OK');
  assert.match(JSON.stringify(received.at(-1).input.messages),/synthetic discussion/);
});

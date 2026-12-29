import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { modelSettings, bindingToken, keychain } from '../src/model-settings.mjs';
import { piProvider } from '../src/pi.mjs';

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

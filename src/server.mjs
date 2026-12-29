import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { execute, actions } from './core.mjs';
import { discussions } from './discussions.mjs';
import { piProvider } from './pi.mjs';
import { modelSettings } from './model-settings.mjs';
import { allowed, assetTypes, disk, fail, failure, readDoc, success, workspace } from './repository.mjs';

const build = fileURLToPath(new URL('../dist/',import.meta.url));
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2','.svg':'image/svg+xml' };
const nonce = () => randomBytes(32).toString('base64url');
async function body(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) fail('INVALID_INPUT','请求必须使用 JSON');
  const chunks=[]; let bytes=0;
  for await (const c of req) { bytes+=c.length; if(bytes>2*1024*1024) fail('TOO_LARGE','请求过大'); chunks.push(c); }
  try { const v=JSON.parse(Buffer.concat(chunks).toString()); if (!v || typeof v!=='object' || Array.isArray(v)) throw Error(); return v; } catch { fail('INVALID_INPUT','无效 JSON 请求'); }
}
function send(res,status,data,type='application/json; charset=utf-8') {
  res.writeHead(status,{'Content-Type':type}); res.end(Buffer.isBuffer(data) || typeof data==='string' ? data : JSON.stringify(data));
}
export async function serve(root,{idleSeconds=1800,staticDir=build,models=modelSettings(),provider=piProvider(process.env,models)}={}) {
  if (!fs.existsSync(path.join(staticDir,'index.html'))) fail('NOT_FOUND','Web 尚未构建，请运行 npm run build');
  const w=workspace(root), discussion=discussions(w,provider); let bootstrap=nonce(), session, origin, cookieName, idle;
  const previews=new Map();
  const touch=()=>{ clearTimeout(idle); if(idleSeconds>0) idle=setTimeout(()=>{server.close();server.closeIdleConnections();},idleSeconds*1000).unref(); };
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    try {
      if(req.headers.host!==new URL(origin).host || req.headers['sec-fetch-site']==='cross-site') fail('FORBIDDEN','只允许同源访问');
      const u=new URL(req.url,origin);
      if(u.origin!==origin || (req.method==='POST' && req.headers.origin!==origin)) fail('FORBIDDEN','只允许同源访问');
      if(u.pathname==='/api/session' && req.method==='POST') {
        const {token}=await body(req);
        if(!bootstrap || token!==bootstrap) fail('FORBIDDEN','一次性访问凭证无效，请重新执行 specdesk ui');
        bootstrap=null; session=nonce(); touch(); res.setHeader('Set-Cookie',`${cookieName}=${session}; HttpOnly; SameSite=Strict; Path=/api`);
        return send(res,200,success({connected:true}));
      }
      if(u.pathname.startsWith('/api/')) {
        if(!session || !(req.headers.cookie||'').split(/;\s*/).includes(`${cookieName}=${session}`)) fail('FORBIDDEN','未连接到 SpecDesk 本地服务');
        if(req.method==='GET' && u.pathname==='/api/health') return send(res,200,success({connected:true}));
        touch();
        if(u.pathname==='/api/models') {
          if(req.method==='GET') return send(res,200,success(models.list()));
          if(req.method==='POST') {
            const args=await body(req);
            return send(res,200,success(args.action==='default'?models.makeDefault(args.id):models.save(args)));
          }
        }
        if(u.pathname==='/api/models/test'&&req.method==='POST') {
          const {profile,key}=models.testProfile(await body(req));
          return send(res,200,success(await provider.test(profile,key)));
        }
        const selectModel=u.pathname.match(/^\/api\/discussions\/([0-9a-f-]{36})\/model$/);
        if(selectModel&&req.method==='POST')return send(res,200,success(discussion.select(selectModel[1],(await body(req)).ref)));
        if(u.pathname==='/api/discussions') {
          if(req.method==='GET') return send(res,200,success(discussion.index()));
          if(req.method==='POST') return send(res,201,success(discussion.create(await body(req))));
        }
        const chat=u.pathname.match(/^\/api\/discussions\/([0-9a-f-]{36})(\/turn)?$/);
        if(chat && !chat[2] && req.method==='GET') return send(res,200,success(discussion.read(chat[1])));
        if(chat?.[2] && req.method==='POST') {
          const args=await body(req);
          const controller=new AbortController();
          const timer=setTimeout(()=>controller.abort(),120000);
          res.on('close',()=>controller.abort());
          res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'});
          const frame=value=>{if(!res.destroyed)res.write(`${JSON.stringify(value)}\n`);};
          try {frame({type:'done',data:await discussion.turn(chat[1],args,{signal:controller.signal,emit:text=>frame({type:'delta',text})})});}
          catch(e) {frame({type:'error',error:controller.signal.aborted?{code:'CANCELLED',message:'本轮已取消或超时'}:failure(e).error});}
          finally {clearTimeout(timer);touch();res.end();}
          return;
        }
        if(req.method==='POST' && u.pathname==='/api/op') {
          const {op,args={},phase,token}=await body(req);
          if(op==='discussion.publish') fail('FORBIDDEN','请在讨论会话内审阅和定稿');
          if(actions.includes(op) && phase==='apply') {
            const pending=previews.get(token);
            if(!pending || pending.op!==op || pending.expires<Date.now()) fail('STALE_PREVIEW','预览已过期，请重新发起');
            previews.delete(token);
          }
          const data=execute(w.root,op,args,phase,token);
          if(actions.includes(op) && phase!=='apply') {
            if(previews.size>=100) previews.delete(previews.keys().next().value);
            previews.set(data.token,{op,expires:Date.now()+5*60*1000});
          }
          return send(res,200,success(data));
        }
        if(req.method==='GET' && u.pathname==='/api/docs/render') return send(res,200,success(execute(w.root,'doc.show',{path:u.searchParams.get('path')})));
        if(req.method==='GET' && u.pathname==='/api/files/raw') return send(res,200,readDoc(workspace(w.root),u.searchParams.get('path')),'text/plain; charset=utf-8');
        if(req.method==='GET' && u.pathname==='/api/files/asset') {
          const current=workspace(w.root), p=allowed(current,u.searchParams.get('path'),{asset:true}), file=disk(w.root,p), stat=fs.statSync(file);
          if(!stat.isFile() || stat.size>10*1024*1024) fail('INVALID_PATH','图片不是可用的普通文件');
          return send(res,200,fs.readFileSync(file),assetTypes[path.extname(p).toLowerCase()]);
        }
        fail('NOT_FOUND','未找到 API');
      }
      if(req.method!=='GET') fail('NOT_FOUND','未找到页面');
      const p=u.pathname==='/'?'index.html':u.pathname.slice(1);
      if(p!=='index.html' && !/^assets\/[\w.-]+$/.test(p)) fail('NOT_FOUND','未找到静态资源');
      const f=path.join(staticDir,p);
      if(!fs.statSync(f,{throwIfNoEntry:false})?.isFile()) fail('NOT_FOUND','未找到静态资源');
      return send(res,200,fs.readFileSync(f),mime[path.extname(p)]||'application/octet-stream');
    } catch(e) {
      if(res.destroyed) return;
      const status=({ FORBIDDEN:403,NOT_FOUND:404,INVALID_PATH:400,INVALID_INPUT:400,TOO_LARGE:413,STALE_PREVIEW:409,ALREADY_EXISTS:409,VALIDATION_FAILED:422,NO_CHANGES:409,TOOL_MISSING:424,COMMAND_FAILED:422,UNSUPPORTED:422,MODEL_AUTH_FAILED:422,MODEL_NOT_FOUND:422,PROVIDER_FAILED:502,CREDENTIAL_UNAVAILABLE:422,SETTINGS_BUSY:409 })[e.code] || 500;
      return send(res,status,failure(e));
    }
  });
  server.requestTimeout=30000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const {port}=server.address();
  origin=`http://127.0.0.1:${port}`; cookieName=`specdesk_${port}`; touch();
  server.once('close',()=>clearTimeout(idle));
  return {server,origin,url:`${origin}/#${bootstrap}`};
}

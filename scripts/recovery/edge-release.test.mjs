import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

// Execute the real TypeScript handlers. Only remote auth/mail/AI transports
// are substituted; no production credentials or network are used.
function handlerHarness(name, { insertError = null, mailOk = true, mailConfigured = true } = {}) {
  const root = path.resolve(import.meta.dirname, '../../supabase/functions');
  const calls = [];
  let handler;
  const env = { SUPABASE_URL:'http://localhost', SUPABASE_SERVICE_ROLE_KEY:'fixture', RESEND_API_KEY:'fixture', LOVABLE_API_KEY:'fixture' };
  if (!mailConfigured) delete env.RESEND_API_KEY;
  const client = {
    auth: { getUser: async token => token === 'fixture-user' ? {data:{user:{id:'fixture-id',email:'user@example.invalid',user_metadata:{}}}} : {data:{user:null},error:{message:'invalid'}} },
    from: table => ({
      select: () => ({eq: () => ({maybeSingle: async () => ({data:null})})}),
      insert: async rows => { calls.push({type:'insert',table,rows}); return {error:insertError}; },
    }),
  };
  const fetch = async (url, options) => {
    calls.push({type:'fetch',url,options});
    if (url === 'https://api.resend.com/emails') return Response.json(mailOk ? {id:'fixture-email'} : {message:'failure'}, {status:mailOk ? 200 : 500});
    if (url === 'https://ai.gateway.lovable.dev/v1/chat/completions') return Response.json({choices:[{message:{content:JSON.stringify({answer:'Fixture answer',evidence:[],followUps:[],limitations:[]})}}]});
    throw new Error(`Unexpected outbound request: ${url}`);
  };
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    const code = ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const require = spec => {
      if (spec.includes('@supabase/supabase-js')) return {createClient:() => client};
      if (spec.endsWith('/http/server.ts')) return {serve:fn => {handler=fn;}};
      if (spec.includes('/xhr@')) return {};
      if (spec.startsWith('.')) return load(path.resolve(path.dirname(file),spec));
      throw new Error(`Unexpected import: ${spec}`);
    };
    vm.runInNewContext(code,{exports,require,Request,Response,Headers,URL,fetch,console:{log(){},warn(){},error(){}},Deno:{env:{get:key => env[key]},serve:fn => {handler=fn;}}},{filename:file});
    return exports;
  }
  load(path.join(root,name,'index.ts'));
  return {calls, request: (body, token='fixture-user', method='POST') => handler(new Request('http://localhost/functions/v1/'+name,{method,headers:{origin:'https://game-changrs.com','content-type':'application/json',...(token ? {authorization:'Bearer '+token}: {})},...(method==='OPTIONS' ? {}:{body:JSON.stringify(body)})}))};
}

for (const name of ['analytics-player-report-chat','request-series-onboarding','send-report-pdf']) {
  test(`${name} rejects anonymous tokens before side effects`, async () => {
    for (const token of ['', 'fixture-anon-jwt']) {
      const h=handlerHarness(name);
      const response=await h.request({question:'Compare phases',report:{},email:'recipient@example.invalid',pdfBase64:'fixture'},token);
      assert.equal(response.status,401);
      assert.equal(h.calls.length,0);
    }
  });
  test(`${name} answers preflight without side effects`, async () => {
    const h=handlerHarness(name);
    assert.equal((await h.request(null,'','OPTIONS')).status,204);
    assert.equal(h.calls.length,0);
  });
}

test('authenticated player chat reaches its configured gateway', async () => {
  const h=handlerHarness('analytics-player-report-chat');
  const r=await h.request({question:'Compare phases',report:{}});
  assert.equal(r.status,200);
  assert.equal((await r.json()).answer,'Fixture answer');
  assert.equal(h.calls.length,1);
});

test('report PDF validates payload before sending', async () => {
  const h=handlerHarness('send-report-pdf');
  assert.equal((await h.request({email:'recipient@example.invalid'})).status,400);
  assert.equal(h.calls.length,0);
  assert.equal((await h.request({email:'recipient@example.invalid',reportLabel:'Fixture',pdfBase64:'JVBERi0='})).status,200);
  assert.equal(h.calls.length,1);
});

const onboarding = {requesterName:'Fixture <script>',requesterPhone:'12345',organizationName:'Fixture <img src=x>',sourceSystem:'cricclubs',seriesName:'Fixture',seriesUrl:'https://example.invalid/series',seasonYear:'2026',targetAgeGroup:'adult',notes:'<script>untrusted</script>'};
test('onboarding rejects persistence failure without claiming delivery', async () => {
  const h=handlerHarness('request-series-onboarding',{insertError:{message:'fixture failure'}});
  const r=await h.request(onboarding);
  assert.equal(r.status,500);
  assert.equal(h.calls.filter(c=>c.type==='fetch').length,0);
});
test('onboarding distinguishes stored-only from delivered and escapes mail content', async () => {
  for (const options of [{mailConfigured:false},{mailOk:false},{}]) {
    const h=handlerHarness('request-series-onboarding',options);
    const r=await h.request(onboarding);
    assert.equal(r.status,200);
    const body=await r.json();
    assert.equal(body.stored,true);
    assert.equal(body.notificationSent,options.mailConfigured !== false && options.mailOk !== false);
    const mail=h.calls.find(c=>c.type==='fetch');
    if(mail) {
      const content=JSON.parse(mail.options.body).html;
      assert.ok(!content.includes('<script>') && !content.includes('<img'));
      assert.ok(content.includes('&lt;script&gt;'));
    }
  }
});
test('onboarding rejects non-HTTPS URLs before storage or mail', async () => {
  const h=handlerHarness('request-series-onboarding');
  assert.equal((await h.request({...onboarding,seriesUrl:'javascript:alert(1)'})).status,400);
  assert.equal(h.calls.length,0);
});

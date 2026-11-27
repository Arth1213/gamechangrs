import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';

function render(emailUrl) {
  const calls=[],toasts=[];
  const states=[true,'recipient@example.invalid','idle','idle'];
  const exports={};
  const code=ts.transpileModule(fs.readFileSync(new URL('./analytics/StandaloneReportActions.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
  const stub=()=>null;
  const require=spec=>{
    if(spec==='react') return {useState:()=>[states.shift(),()=>{}]};
    if(spec==='react/jsx-runtime') return jsx;
    if(spec==='@/hooks/use-toast') return {useToast:()=>({toast:value=>toasts.push(value)})};
    if(spec==='@/lib/cricketApi') return {emailCricketProtectedPdf:async(url,options)=>{calls.push({url,options});return {message:'Fixture accepted'};}};
    if(spec==='@/lib/reportPdf') return {renderReportFramePdf:async()=>{throw Error('Client PDF must not be sent');},downloadBlob:stub};
    if(spec==='@/lib/utils') return {cn:()=>''};
    if(spec==='@/integrations/supabase/client') return {supabase:{functions:{invoke:async()=>{throw Error('Unrestricted Edge relay must not be called');}}}};
    return new Proxy({},{get:()=>stub});
  };
  vm.runInNewContext(code,{exports,require,console},{filename:'StandaloneReportActions.tsx'});
  const tree=exports.default({reportLabel:'Fixture',fileNameBase:'fixture',accessToken:'fixture-user',frameRef:{current:{}},emailUrl});
  const elements=[];
  function walk(node){if(Array.isArray(node))return node.forEach(walk);if(node&&typeof node==='object'&&node.props){elements.push(node);walk(node.props.children);}}
  walk(tree);
  return {calls,toasts,elements};
}
test('report email uses the series-authorized server renderer, not caller PDF bytes',async()=>{
  const h=render('/api/series/fixture/players/1/report.pdf/email');
  const send=h.elements.find(e=>Array.isArray(e.props.children)&&e.props.children.includes('Send PDF'));
  assert.ok(send);send.props.onClick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].url,'/api/series/fixture/players/1/report.pdf/email');
  assert.equal(h.calls[0].options.accessToken,'fixture-user');
  assert.equal(h.calls[0].options.email,'recipient@example.invalid');
  assert.equal(h.toasts[0].title,'PDF sent');
});
test('report email is disabled without an authorized endpoint',()=>{
  const h=render(null);
  const button=h.elements.find(e=>Array.isArray(e.props.children)&&e.props.children.includes('Email PDF'));
  assert.equal(button.props.disabled,true);
});

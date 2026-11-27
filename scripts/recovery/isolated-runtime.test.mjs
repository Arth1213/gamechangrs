import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { isolatedEnvironment, assertFreshCheckout, assertLocalDatabase } from './isolated-runtime.mjs';

const key = 'e30.' + Buffer.from('{"role":"anon","iss":"supabase-demo"}').toString('base64url') + '.local';
const config = () => ({frontend:{VITE_SUPABASE_URL:'http://127.0.0.1:55421',VITE_SUPABASE_PUBLISHABLE_KEY:key,VITE_CRICKET_API_BASE:'/cricket-api',CRICKET_API_PROXY_TARGET:'http://127.0.0.1:4010'},api:{SUPABASE_URL:'http://127.0.0.1:55421',SUPABASE_ANON_KEY:key,DATABASE_URL:'postgresql://postgres:local@127.0.0.1:55422/analytics_restore',DATABASE_SSL_MODE:'disable',PORT:'4010',T20_LEARNING_ENABLED:'false',LOCAL_OPS_ENABLE_UI:'false',OPENAI_API_KEY:'',LOVABLE_API_KEY:'',RESEND_API_KEY:'',FIRECRAWL_API_KEY:''}});
test('isolated environment does not inherit production credentials or Node preload flags',()=>{
  const env=isolatedEnvironment(config(),{PATH:'/usr/bin',HOME:'/owner',DATABASE_URL:'secret',NODE_OPTIONS:'--import attacker',SUPABASE_ACCESS_TOKEN:'private'});
  assert.equal(env.OPENAI_API_KEY,''); assert.equal(env.NODE_OPTIONS,undefined); assert.equal(env.SUPABASE_ACCESS_TOKEN,undefined); assert.equal(env.HOME,undefined);
  assert.match(env.DATABASE_URL,/127\.0\.0\.1/);
  const bad=config();bad.api.DATABASE_URL='postgresql://postgres:private@production.example/postgres';assert.throws(()=>isolatedEnvironment(bad),/configuration/i);
});
test('fresh checkout refuses linked Git worktrees and linked production metadata',t=>{
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'isolated-checkout-')));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'.git'));assert.equal(assertFreshCheckout(root),root);
  fs.mkdirSync(path.join(root,'supabase/.temp'),{recursive:true});fs.writeFileSync(path.join(root,'supabase/.temp/project-ref'),'production');assert.throws(()=>assertFreshCheckout(root),/linked/i);
  fs.unlinkSync(path.join(root,'supabase/.temp/project-ref'));fs.rmdirSync(path.join(root,'.git'));fs.writeFileSync(path.join(root,'.git'),'gitdir: /original');assert.throws(()=>assertFreshCheckout(root),/standalone/i);
});
test('database identity must be loopback, explicit recovery database and expected cluster marker',()=>{
  assertLocalDatabase(config().api.DATABASE_URL,{database:'analytics_restore',marker:'gc-recovery-20261126',address:'172.28.112.2'});
  assert.throws(()=>assertLocalDatabase(config().api.DATABASE_URL,{database:'postgres',marker:'production'}),/identity/i);
  assert.throws(()=>assertLocalDatabase('postgres://u:p@production.example/analytics_restore',{database:'analytics_restore',marker:'gc-recovery-20261126'}),/loopback/i);
});
test('network preload refuses non-local sockets and fetch before any outbound request',()=>{
  const result=spawnSync(process.execPath,['--import',path.join(import.meta.dirname,'local-network-only.mjs'),'--input-type=module','-e',`import net from 'node:net'; let n=0; try{net.connect({host:'production.example',port:443});}catch(e){if(e.code==='RECOVERY_NETWORK_BLOCKED')n++;}try{await fetch('https://production.example');}catch(e){if(e.code==='RECOVERY_NETWORK_BLOCKED')n++;}if(n!==2)process.exit(2);`],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});

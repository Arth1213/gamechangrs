"use strict";
const {Client}=require("pg");const {randomBytes}=require("node:crypto");const fs=require("node:fs/promises"),path=require("node:path");
const repo=path.resolve(__dirname,"../../../../..");
async function createTestDatabase(){
 const value=process.env.LEARNING_TEST_DATABASE_URL;
 if(!value)throw new Error("LEARNING_TEST_DATABASE_URL required; never falls back to DATABASE_URL");
 const url=new URL(value);
 if(!["127.0.0.1","localhost","[::1]"].includes(url.hostname)||url.pathname!=="/learning_test")throw new Error("Dedicated localhost learning_test database required");
 const admin=new Client({connectionString:url.toString()});await admin.connect();
 const name=`learning_test_${process.pid}_${randomBytes(5).toString("hex")}`;
 await admin.query(`create database ${name}`);url.pathname=`/${name}`;
 const connect=async()=>{const c=new Client({connectionString:url.toString()});await c.connect();return c;};
 const client=await connect();
 await client.query(`do $$ begin if not exists(select from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if; end $$;
 create table public.series(id bigint primary key); create table public.match(id bigint primary key);
 insert into public.series values(7);insert into public.match values(2376);
 create function public.update_updated_at_column() returns trigger language plpgsql as $$ begin new.updated_at=now();return new;end $$;`);
 const migrate=async name=>client.query(await fs.readFile(path.join(repo,"supabase/migrations",name),"utf8"));
 await migrate("20260919190000_grizzlies_match_analysis.sql");await migrate("20260920220000_version_grizzlies_match_analysis.sql");
 await client.query(`insert into public.grizzlies_match_analysis_report(series_id,match_id,status,evidence_json,analysis_json,source_data_checksum,analysis_model_version,reviewed_at,published_at)
 values(7,2376,'published','{"fact":1}','{"summary":"legacy"}','legacy-checksum','v4',now(),now()),(7,2376,'generated','{}','{}','draft-checksum','v3',null,null)`);
 return {client,connect,migrate,close:async()=>{await client.end();await admin.query(`drop database ${name}`);await admin.end();}};
}
module.exports={createTestDatabase};

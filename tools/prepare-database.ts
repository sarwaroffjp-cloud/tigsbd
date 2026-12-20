import {readFile,writeFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {demoProducts} from '../src/lib/catalog';
async function main(){
const schema=await readFile('database/schema.sql','utf8');
const storage=await readFile('database/storage.sql','utf8');
const literal=(value:unknown)=>typeof value==='string'?"'"+value.replaceAll("'","''")+"'":String(value);
const fields=['id','name','category','price','original_price','image','description','stock','badge','featured','active'] as const;
const seed=demoProducts.map(p=>`insert into public.products (${fields.join(',')}) values (${fields.map(f=>literal(p[f])).join(',')}) on conflict (id) do nothing;`).join('\n');
const sql='-- TIGSBD: paste this ENTIRE file into Supabase SQL Editor and Run.\n-- Creates the store, customer profiles, wishlists and image bucket.\n-- Adds 12 demo products. Safe to rerun; existing products are not overwritten.\n\n'+schema+'\nbegin;\n'+storage+'\n'+seed+"\nnotify pgrst, 'reload schema';\ncommit;\n";
 const db=new PGlite();
 try{
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);');
  await db.exec(sql);await db.exec(sql);
  const {rows}=await db.query<{count:number}>('select count(*)::integer as count from products');
  if(rows[0].count!==12)throw new Error('Unexpected demo product count');
  await writeFile('database/setup.sql',sql);
  console.log('database/setup.sql verified: 12 demo products, account tables and image bucket; rerun is safe.');
 }finally{await db.close();}
}
void main();

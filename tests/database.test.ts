import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {demoProducts} from '../src/lib/catalog';

test('Postgres checkout: private records, authoritative prices, retry safety, stock rollback, status transitions and rate limit',async()=>{
  const db=new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key);');
    await db.exec(await readFile(new URL('../database/schema.sql',import.meta.url),'utf8'));
    for(const p of demoProducts.slice(0,2))await db.query('insert into public.products(id,name,category,price,image,description,stock) values($1,$2,$3,$4,$5,$6,$7)',[p.id,p.name,p.category,p.price,p.image,p.description,2]);
    const stock=async(id:string)=>(await db.query<{stock:number}>('select stock from products where id=$1',[id])).rows[0].stock;
    const place=async(phone:string,requestId:string,items:unknown=[{id:demoProducts[0].id,quantity:1,price:1}])=>(await db.query<{result:{reference:string;total:number}}>('select public.place_order($1,$2,$3,$4,$5::jsonb,$6::uuid) as result',['Demo Buyer',phone,'Demo address 12, Dhaka','Dhaka',JSON.stringify(items),requestId])).rows[0].result;
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from public.orders'),/permission denied/);
    await assert.rejects(db.query('select * from public.products'),/permission denied/);
    await assert.rejects(db.query("select public.place_order('Demo','01712345678','Demo address, Dhaka','Dhaka','[]',gen_random_uuid())"),/permission denied/);
    await db.exec('reset role; set role authenticated');
    await assert.rejects(db.query('select * from public.orders'),/permission denied/);
    await db.exec('reset role; set role service_role');
    const id='b1000000-0000-4000-8000-000000000001';
    const first=await place('01712345678',id);assert.equal(first.total,3490);assert.equal(await stock(demoProducts[0].id),1);
    assert.deepEqual(await place('01712345678',id),first);assert.equal(await stock(demoProducts[0].id),1);
    await assert.rejects(place('01812345678',id),/Request conflict/);
    await assert.rejects(place('01712345678',crypto.randomUUID(),[{id:demoProducts[0].id,quantity:1},{id:demoProducts[1].id,quantity:9}]),/Product unavailable/);
    assert.equal(await stock(demoProducts[0].id),1,'failed orders roll back prior stock decrements');
    const row=(await db.query<{id:string}>('select id from orders where request_id=$1',[id])).rows[0];
    await assert.rejects(db.query("select update_order_status($1,'delivered')",[row.id]),/Invalid transition/);
    await db.query("select update_order_status($1,'cancelled')",[row.id]);assert.equal(await stock(demoProducts[0].id),2);
    await db.query("select update_order_status($1,'cancelled')",[row.id]);assert.equal(await stock(demoProducts[0].id),2,'cancel retry must not restore stock twice');
    await assert.rejects(db.query("select update_order_status($1,'confirmed')",[row.id]),/Invalid transition/);
    const small=await place('01812345678',crypto.randomUUID(),[{id:demoProducts[1].id,quantity:1}]);assert.equal(small.total,970,'Dhaka delivery added from database');
    await place('01712345678',crypto.randomUUID());await place('01712345678',crypto.randomUUID());
    await assert.rejects(place('01712345678',crypto.randomUUID()),/Order limit reached/);
    await assert.rejects(place('01912345678',crypto.randomUUID()),/Product unavailable/);
    assert.equal(await stock(demoProducts[0].id),0,'stock never goes negative');
  } finally {await db.close();}
});

-- TIGSBD · run once in your Supabase SQL editor. No paid extensions required.
begin;
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 3 and 120),
 category text not null check(category in ('Electronics','Fashion','Home & Living','Beauty','Lifestyle')),
 price integer not null check(price between 1 and 10000000),
 original_price integer not null default 0 check(original_price=0 or original_price>=price),
 image text not null check(image like 'https://%' and length(image)<=2000),
 description text not null check(length(description) between 10 and 3000),
 stock integer not null default 0 check(stock between 0 and 100000),
 badge text not null default '' check(length(badge)<=30),
 featured boolean not null default false, active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 reference text unique not null,
 request_id uuid unique not null,
 name text not null check(length(name) between 2 and 100),
 phone text not null check(phone ~ '^01[3-9][0-9]{8}$'),
 address text not null check(length(address) between 10 and 500),
 district text not null check(district in ('Dhaka','Chattogram','Sylhet','Rajshahi','Khulna','Barishal','Rangpur','Mymensingh','Other district')),
 items jsonb not null, total bigint not null check(total>0), delivery_fee integer not null check(delivery_fee in (0,80,150)),
 status text not null default 'pending' check(status in ('pending','confirmed','shipped','delivered','cancelled')),
 created_at timestamptz not null default now()
);
create index if not exists orders_phone_created on public.orders(phone,created_at);
create index if not exists orders_created on public.orders(created_at desc);
alter table public.products enable row level security;
alter table public.orders enable row level security;
-- Deliberately no browser/anonymous policies: only the server service role accesses data.
revoke all on public.products,public.orders from anon,authenticated;
grant all on public.products,public.orders to service_role;

create or replace function public.place_order(p_name text,p_phone text,p_address text,p_district text,p_items jsonb,p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 item jsonb; product public.products%rowtype; existing public.orders%rowtype;
 snapshot jsonb := '[]'; subtotal bigint := 0; fee integer; quantity integer;
 order_id uuid := gen_random_uuid(); ref text;
begin
 if p_request_id is null or p_phone is null or p_phone !~ '^01[3-9][0-9]{8}$' then raise exception 'Invalid request'; end if;
 -- Serialize retries and per-phone rate limits across all serverless instances.
 perform pg_advisory_xact_lock(hashtextextended(p_phone,0));
 select * into existing from public.orders where request_id=p_request_id;
 if found then
   if existing.phone<>p_phone then raise exception 'Request conflict'; end if;
   return jsonb_build_object('reference',existing.reference,'total',existing.total);
 end if;
 if (select count(*) from public.orders where phone=p_phone and created_at>now()-interval '1 hour')>=3 then raise exception 'Order limit reached'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Invalid basket'; end if;
 if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>30 then raise exception 'Invalid basket'; end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(p_items))<>jsonb_array_length(p_items) then raise exception 'Duplicate items'; end if;
 -- Deterministic row-lock order prevents deadlocks. Pricing always comes from the database.
 for item in select value from jsonb_array_elements(p_items) order by value->>'id' loop
   if (item->>'quantity') is null or (item->>'quantity') !~ '^[0-9]+$' then raise exception 'Invalid quantity'; end if;
   quantity := (item->>'quantity')::integer;
   if quantity<1 or quantity>10 then raise exception 'Invalid quantity'; end if;
   select * into product from public.products where id=(item->>'id')::uuid for update;
   if not found or not product.active or product.stock<quantity then raise exception 'Product unavailable'; end if;
   update public.products set stock=stock-quantity where id=product.id;
   subtotal := subtotal + product.price::bigint*quantity;
   snapshot := snapshot || jsonb_build_array(jsonb_build_object('id',product.id,'name',product.name,'price',product.price,'quantity',quantity));
 end loop;
 fee := case when subtotal>=3000 then 0 when p_district='Dhaka' then 80 else 150 end;
 ref := 'TIG-' || upper(replace(order_id::text,'-',''));
 insert into public.orders(id,reference,request_id,name,phone,address,district,items,total,delivery_fee)
 values(order_id,ref,p_request_id,p_name,p_phone,p_address,p_district,snapshot,subtotal+fee,fee);
 return jsonb_build_object('reference',ref,'total',subtotal+fee);
end;
$$;
revoke all on function public.place_order(text,text,text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.place_order(text,text,text,text,jsonb,uuid) to service_role;

create or replace function public.update_order_status(p_id uuid,p_status text)
returns void language plpgsql security invoker set search_path = '' as $$
declare current_order public.orders%rowtype; item jsonb;
begin
 select * into current_order from public.orders where id=p_id for update;
 if not found then raise exception 'Order not found'; end if;
 if current_order.status=p_status then return; end if;
 if not ((current_order.status='pending' and p_status in ('confirmed','cancelled'))
   or (current_order.status='confirmed' and p_status in ('shipped','cancelled'))
   or (current_order.status='shipped' and p_status='delivered')) then raise exception 'Invalid transition'; end if;
 if p_status='cancelled' then
   for item in select value from jsonb_array_elements(current_order.items) order by value->>'id' loop
     update public.products set stock=stock+(item->>'quantity')::integer where id=(item->>'id')::uuid;
   end loop;
 end if;
 update public.orders set status=p_status where id=p_id;
end;
$$;
revoke all on function public.update_order_status(uuid,text) from public,anon,authenticated;
grant execute on function public.update_order_status(uuid,text) to service_role;
commit;

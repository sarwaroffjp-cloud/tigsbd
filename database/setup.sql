-- TIGSBD: paste this ENTIRE file into Supabase SQL Editor and Run.
-- Creates the store, customer profiles, wishlists and image bucket.
-- Adds 12 demo products. Safe to rerun; existing products are not overwritten.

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
alter table public.products add column if not exists images text[] not null default '{}';
alter table public.orders add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.orders add column if not exists courier text not null default '';
alter table public.orders add column if not exists tracking_code text not null default '';
alter table public.orders add column if not exists admin_note text not null default '';
create index if not exists orders_user_created on public.orders(user_id,created_at desc);
create table if not exists public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check(length(display_name)<=100),
 phone text not null default '' check(phone='' or phone ~ '^01[3-9][0-9]{8}$'),
 address text not null default '' check(length(address)<=500),
 district text not null default 'Dhaka' check(district in ('Dhaka','Chattogram','Sylhet','Rajshahi','Khulna','Barishal','Rangpur','Mymensingh','Other district')),
 created_at timestamptz not null default now()
);
create table if not exists public.wishlist (
 user_id uuid not null references auth.users(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,product_id)
);
create table if not exists public.store_settings (
 id boolean primary key default true check(id),
 support_email text not null default '' check(length(support_email)<=254),
 support_phone text not null default '' check(length(support_phone)<=30),
 announcement text not null default 'A little more thoughtful. A lot more you.' check(length(announcement)<=150),
 shipping_dhaka integer not null default 80 check(shipping_dhaka between 0 and 5000),
 shipping_other integer not null default 150 check(shipping_other between 0 and 5000),
 free_shipping_min integer not null default 3000 check(free_shipping_min between 1 and 1000000)
);
insert into public.store_settings(id) values(true) on conflict do nothing;
alter table public.profiles enable row level security;
alter table public.wishlist enable row level security;
alter table public.store_settings enable row level security;
revoke all on public.profiles,public.wishlist,public.store_settings from anon,authenticated;
grant all on public.profiles,public.wishlist,public.store_settings to service_role;
alter table public.products enable row level security;
alter table public.orders enable row level security;
-- Deliberately no browser/anonymous policies: only the server service role accesses data.
revoke all on public.products,public.orders from anon,authenticated;
grant all on public.products,public.orders to service_role;

drop function if exists public.place_order(text,text,text,text,jsonb,uuid);
create or replace function public.place_order(p_name text,p_phone text,p_address text,p_district text,p_items jsonb,p_request_id uuid,p_user_id uuid default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 item jsonb; product public.products%rowtype; existing public.orders%rowtype;
 snapshot jsonb := '[]'; subtotal bigint := 0; fee integer; quantity integer;
 order_id uuid := gen_random_uuid(); ref text; settings public.store_settings%rowtype;
begin
 if p_request_id is null or p_phone is null or p_phone !~ '^01[3-9][0-9]{8}$' then raise exception 'Invalid request'; end if;
 -- Serialize retries and per-phone rate limits across all serverless instances.
 perform pg_advisory_xact_lock(hashtextextended(p_phone,0));
 select * into existing from public.orders where request_id=p_request_id;
 if found then
   if existing.phone<>p_phone or existing.user_id is distinct from p_user_id then raise exception 'Request conflict'; end if;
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
 select * into settings from public.store_settings where id=true;
 fee := case when subtotal>=coalesce(settings.free_shipping_min,3000) then 0 when p_district='Dhaka' then coalesce(settings.shipping_dhaka,80) else coalesce(settings.shipping_other,150) end;
 ref := 'TIG-' || upper(replace(order_id::text,'-',''));
 insert into public.orders(id,reference,request_id,name,phone,address,district,items,total,delivery_fee,user_id)
 values(order_id,ref,p_request_id,p_name,p_phone,p_address,p_district,snapshot,subtotal+fee,fee,p_user_id);
 return jsonb_build_object('reference',ref,'total',subtotal+fee);
end;
$$;
revoke all on function public.place_order(text,text,text,text,jsonb,uuid,uuid) from public,anon,authenticated;
grant execute on function public.place_order(text,text,text,text,jsonb,uuid,uuid) to service_role;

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

begin;
-- Public product photos only. Uploads are owner-authenticated through the server.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=3145728,
allowed_mime_types=array['image/jpeg','image/png','image/webp'];
-- No anonymous upload/delete policy is created. Service-role access stays server-only.

insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000001','Studio Wireless Headphones','Electronics',3490,4990,'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=720&q=80','Find your focus. Cushioned over-ear comfort, rich balanced sound and a clean, timeless finish. A curated demo product for your everyday soundtrack.',24,'Bestseller',true,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000002','Everyday Canvas Backpack','Fashion',890,1290,'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=720&q=80','Lightweight, roomy and made for the everyday. Carry your essentials from campus to the weekend. Illustrative demo listing; specifications will be confirmed before launch.',38,'Everyday essential',true,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000003','Nordic Textured Cushion','Home & Living',1450,1890,'https://images.unsplash.com/photo-1578500494198-246f612d3b3d?auto=format&fit=crop&w=720&q=80','A softer little detail for a calmer home. A textured cushion brings a warm, lived-in feel to your favourite chair. Illustrative demo listing.',16,'New arrival',true,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000004','Essential Everyday Watch','Lifestyle',2490,3290,'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=720&q=80','Simple lines. Lasting style. An understated watch that pairs with workdays and weekends. Illustrative demo listing; no brand affiliation implied.',12,'Editor’s pick',true,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000005','Glow Daily Face Serum','Beauty',1890,2490,'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=720&q=80','A thoughtful addition to your daily routine. This is a demonstration listing; ingredients and suitability must be verified on the final product label.',20,'Self-care favourite',true,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000006','Classic Court Sneakers','Fashion',2790,3590,'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=720&q=80','An easy-going silhouette to take you through the city. Demo listing shown in a sample size; final size options will be added before sale.',18,'Trending',true,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000007','Portable Bluetooth Speaker','Electronics',2290,2990,'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=720&q=80','A little more music, wherever the day takes you. Compact wireless speaker for your desk or weekend bag. Illustrative demo product.',22,'Great find',false,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000008','Warm Light Table Lamp','Home & Living',2190,2890,'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=720&q=80','Make room for a softer evening. A warm accent for your bedside or reading corner. Illustrative demo listing.',14,'Home favourite',false,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000009','Classic Quilted Shoulder Bag','Fashion',2990,3990,'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=720&q=80','A structured carry-all with a refined finish for your everyday essentials. Illustrative demo listing; materials to be confirmed before launch.',15,'Editor’s pick',false,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000010','Everyday Sunglasses','Lifestyle',990,1490,'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=720&q=80','A classic finishing touch for days out. Illustrative demo product; UV protection specifications are not verified for this sample.',30,'Weekend ready',false,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000011','Artisan Coffee Mug','Home & Living',650,890,'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=720&q=80','Your morning ritual, a little more considered. A simple ceramic mug with a comfortable handle. Illustrative demo listing.',40,'Little joys',false,true) on conflict (id) do nothing;
insert into public.products (id,name,category,price,original_price,image,description,stock,badge,featured,active) values ('a1000000-0000-4000-8000-000000000012','Signature Eau de Parfum','Beauty',2690,3490,'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=720&q=80','A finishing touch for your personal collection. Illustrative fragrance listing. Photography is for demonstration and does not indicate brand affiliation.',10,'Gift-worthy',false,true) on conflict (id) do nothing;
notify pgrst, 'reload schema';
commit;

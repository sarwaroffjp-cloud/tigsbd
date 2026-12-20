import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { demoProducts, type Product } from './catalog';
import { defaultSettings, type StoreSettings } from './shop';

export const configured = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.ADMIN_USER_ID);
export const commerceEnabled = () => configured() && process.env.COMMERCE_ENABLED === 'true';
export function database() {
  if (!configured()) throw new Error('Database is not configured');
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}
export function authClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function currentUser(){
  if(!configured())return null;
  const token=(await cookies()).get('tigsbd-session')?.value;
  if(!token)return null;
  const {data,error}=await authClient().auth.getUser(token);
  return error?null:data.user;
}
export async function setSessionCookie(token:string,expires:number){
  (await cookies()).set('tigsbd-session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:Math.min(expires,3600)});
}
export async function storeSettings():Promise<StoreSettings>{
  if(!configured())return defaultSettings;
  const {data,error}=await database().from('store_settings').select('support_email,support_phone,announcement,shipping_dhaka,shipping_other,free_shipping_min').eq('id',true).single();
  return error||!data?defaultSettings:data;
}
export async function isAdmin() {
  if (!configured()) return false;
  const token = (await cookies()).get('tigsbd-session')?.value;
  if (!token) return false;
  const { data, error } = await authClient().auth.getUser(token);
  return !error && data.user?.id === process.env.ADMIN_USER_ID;
}
export async function catalog(): Promise<{ products: Product[]; demo: boolean; unavailable: boolean }> {
  if (!configured()) return { products: demoProducts, demo: true, unavailable: false };
  try {
    const { data, error } = await database().from('products').select('*').eq('active',true).order('created_at',{ascending:false});
    if (error) throw error;
    return { products: data as Product[], demo: !commerceEnabled(), unavailable: false };
  } catch { return { products: [], demo: !commerceEnabled(), unavailable: true }; }
}
export function safeOrigin(req: Request) {
  const origin = req.headers.get('origin');
  const allowed = [new URL(req.url).origin, process.env.NEXT_PUBLIC_SITE_URL].filter(Boolean);
  return !!origin && allowed.includes(origin) && req.headers.get('sec-fetch-site') !== 'cross-site';
}
export async function body(req: Request) {
  if (!req.headers.get('content-type')?.includes('application/json')) throw new Error('Expected JSON');
  const reader = req.body?.getReader();
  if (!reader) throw new Error('Missing request body');
  let size = 0; const chunks: Uint8Array[] = [];
  while (true) { const {done,value} = await reader.read(); if(done) break; size += value.length; if(size > 32768) { await reader.cancel(); throw new Error('Request too large'); } chunks.push(value); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export const fail = (message: string, status=400) => NextResponse.json({ error: message }, {status});

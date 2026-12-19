import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { body, database, fail, isAdmin, safeOrigin } from '@/lib/server';
import { productSchema } from '@/lib/validation';
export async function GET() {
  if(!await isAdmin()) return fail('Owner login required',401);
  const {data,error}=await database().from('products').select('*').order('created_at',{ascending:false});
  return error ? fail('Unable to load products',503) : NextResponse.json(data);
}
export async function POST(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  if(!await isAdmin()) return fail('Owner login required',401);
  try {
    const value=productSchema.parse(await body(req));
    const {data,error}=await database().from('products').upsert(value).select().single();
    if(error) return fail('Product could not be saved',503);
    revalidatePath('/'); return NextResponse.json(data);
  } catch { return fail('Check the product fields. Use a valid HTTPS image URL and whole-number prices.'); }
}
export async function DELETE(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  if(!await isAdmin()) return fail('Owner login required',401);
  const id=new URL(req.url).searchParams.get('id');
  if(!id || !/^[a-f0-9-]{36}$/i.test(id)) return fail('Invalid product');
  const {error}=await database().from('products').update({active:false}).eq('id',id);
  if(error) return fail('Unable to archive product',503);
  revalidatePath('/');return NextResponse.json({ok:true});
}

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { body,database,fail,isAdmin,safeOrigin } from '@/lib/server';
export async function GET() {
  if(!await isAdmin()) return fail('Owner login required',401);
  const {data,error}=await database().from('orders').select('*').order('created_at',{ascending:false}).limit(100);
  return error?fail('Unable to load orders',503):NextResponse.json(data);
}
export async function PATCH(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  if(!await isAdmin()) return fail('Owner login required',401);
  try {
    const {id,status}=z.object({id:z.uuid(),status:z.enum(['confirmed','shipped','delivered','cancelled'])}).parse(await body(req));
    const {error}=await database().rpc('update_order_status',{p_id:id,p_status:status});
    return error?fail('This order status transition is not allowed.'):NextResponse.json({ok:true});
  } catch{return fail('Invalid order update');}
}

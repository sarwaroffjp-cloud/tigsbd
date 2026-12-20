import { NextResponse } from 'next/server';
import { z } from 'zod';
import { body,database,fail,isAdmin,safeOrigin } from '@/lib/server';
export async function GET() {
  if(!await isAdmin()) return fail('Owner login required',401);
  const {data,error}=await database().from('orders').select('*').order('created_at',{ascending:false}).limit(200);
  return error?fail('Unable to load orders',503):NextResponse.json(data);
}
export async function PATCH(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  if(!await isAdmin()) return fail('Owner login required',401);
  try {
    const value=z.discriminatedUnion('action',[
      z.object({action:z.literal('status'),id:z.uuid(),status:z.enum(['confirmed','shipped','delivered','cancelled'])}),
      z.object({action:z.literal('details'),id:z.uuid(),courier:z.string().trim().max(100),tracking_code:z.string().trim().max(100),admin_note:z.string().trim().max(2000)}),
    ]).parse(await body(req));
    if(value.action==='status'){
      const {error}=await database().rpc('update_order_status',{p_id:value.id,p_status:value.status});
      return error?fail('This order status transition is not allowed.'):NextResponse.json({ok:true});
    }
    const {error}=await database().from('orders').update({courier:value.courier,tracking_code:value.tracking_code,admin_note:value.admin_note}).eq('id',value.id);
    return error?fail('Order details could not be saved.',503):NextResponse.json({ok:true});
  } catch{return fail('Invalid order update');}
}

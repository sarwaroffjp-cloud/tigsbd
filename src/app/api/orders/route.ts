import { NextResponse } from 'next/server';
import { body,commerceEnabled,currentUser,database,fail,safeOrigin } from '@/lib/server';
import { orderSchema } from '@/lib/validation';
export async function POST(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  if(!commerceEnabled()) return fail('This is a preview store. Real orders are not being accepted yet.',503);
  try {
    const order=orderSchema.parse(await body(req));
    const user=await currentUser();
    if(order.accountExpected&&!user)return fail('Your session expired. Sign in again, or refresh to continue as a guest.',401);
    const {data,error}=await database().rpc('place_order',{p_name:order.name,p_phone:order.phone,p_address:order.address,p_district:order.district,p_items:order.items,p_request_id:order.requestId,p_user_id:user?.id||null});
    if(error) return fail('We could not place this order. Check stock, or wait a few minutes before trying again.',409);
    return NextResponse.json(data,{status:201});
  } catch {return fail('Please check your delivery details and basket.');}
}

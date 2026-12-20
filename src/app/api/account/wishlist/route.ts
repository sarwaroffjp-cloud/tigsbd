import {NextResponse} from 'next/server';
import {z} from 'zod';
import {body,currentUser,database,fail,safeOrigin} from '@/lib/server';
export async function POST(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);
  const user=await currentUser();if(!user)return fail('Sign in to sync saved products.',401);
  try{
    const {productId,saved}=z.object({productId:z.uuid(),saved:z.boolean()}).parse(await body(req));const db=database();
    if(saved){const {data}=await db.from('products').select('id').eq('id',productId).eq('active',true).maybeSingle();if(!data)return fail('This product is no longer available.',404);}
    const result=saved?await db.from('wishlist').upsert({user_id:user.id,product_id:productId},{onConflict:'user_id,product_id'}):await db.from('wishlist').delete().eq('user_id',user.id).eq('product_id',productId);
    return result.error?fail('Could not update your saved products.',503):NextResponse.json({ok:true});
  }catch{return fail('Invalid product.');}
}

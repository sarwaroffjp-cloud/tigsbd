import {NextResponse} from 'next/server';
import {revalidatePath} from 'next/cache';
import {z} from 'zod';
import {body,database,fail,isAdmin,safeOrigin} from '@/lib/server';
export async function POST(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);if(!await isAdmin())return fail('Owner login required',401);
  try{
    const {ids,action}=z.object({ids:z.array(z.uuid()).min(1).max(100),action:z.enum(['publish','archive','feature','unfeature'])}).parse(await body(req));
    const values=action==='publish'?{active:true}:action==='archive'?{active:false}:{featured:action==='feature'};
    const {error}=await database().from('products').update(values).in('id',ids);
    if(error)return fail('Products could not be updated.',503);revalidatePath('/');return NextResponse.json({ok:true});
  }catch{return fail('Select up to 100 products and a valid action.');}
}

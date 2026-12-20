import {NextResponse} from 'next/server';
import {database,fail,isAdmin} from '@/lib/server';
export async function GET(){
  if(!await isAdmin())return fail('Owner login required',401);
  const {data,error}=await database().from('profiles').select('user_id,display_name,phone,address,district,created_at').order('created_at',{ascending:false}).limit(200);
  return error?fail('Customer profiles are unavailable.',503):NextResponse.json(data,{headers:{'Cache-Control':'no-store'}});
}

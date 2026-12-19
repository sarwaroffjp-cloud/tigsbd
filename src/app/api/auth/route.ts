import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { authClient, body, configured, database, fail, safeOrigin } from '@/lib/server';
export async function POST(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  if(!configured()) return fail('Connect your Supabase project to enable owner login. See the deployment guide.',503);
  try {
    const credentials = z.object({email:z.email().max(254),password:z.string().min(8).max(128)}).parse(await body(req));
    const {data,error} = await authClient().auth.signInWithPassword(credentials);
    if(error || !data.session || data.user?.id !== process.env.ADMIN_USER_ID) return fail('Email or password is incorrect, or this account is not the store owner.',401);
    (await cookies()).set('tigsbd-session', data.session.access_token, {httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:Math.min(data.session.expires_in,3600)});
    return NextResponse.json({ok:true});
  } catch { return fail('Enter a valid email and password.'); }
}
export async function DELETE(req: Request) {
  if(!safeOrigin(req)) return fail('Request origin rejected',403);
  const jar = await cookies(); const token=jar.get('tigsbd-session')?.value;
  jar.delete('tigsbd-session');
  if(token && configured()) await database().auth.admin.signOut(token).catch(()=>{});
  return NextResponse.json({ok:true});
}

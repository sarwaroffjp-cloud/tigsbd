import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authClient,body,currentUser,fail,safeOrigin,setSessionCookie} from '@/lib/server';
export async function POST(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);
  const user=await currentUser();if(!user?.email)return fail('Sign in to change your password.',401);
  try{
    const value=z.object({currentPassword:z.string().min(8).max(128),newPassword:z.string().min(12).max(128)}).parse(await body(req));
    const client=authClient();const login=await client.auth.signInWithPassword({email:user.email,password:value.currentPassword});
    if(login.error||!login.data.session||login.data.user.id!==user.id)return fail('Your current password is incorrect.',401);
    const {error}=await client.auth.updateUser({password:value.newPassword});
    if(error)return fail('Password could not be changed. Use a different strong password.');
    await setSessionCookie(login.data.session.access_token,login.data.session.expires_in);
    return NextResponse.json({ok:true});
  }catch{return fail('Use a new password of at least 12 characters.');}
}

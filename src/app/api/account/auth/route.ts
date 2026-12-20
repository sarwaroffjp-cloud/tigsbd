import {NextResponse} from 'next/server';
import {accountCredentials} from '@/lib/validation';
import {authClient,body,configured,database,fail,safeOrigin,setSessionCookie} from '@/lib/server';
export async function POST(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);
  if(!configured())return fail('Accounts are not available yet. You can still shop as a guest.',503);
  try{
    const input=accountCredentials.parse(await body(req));const client=authClient();
    if(input.action==='signup'){
      if(!input.name||input.password.length<12)return fail('Enter your name and a password of at least 12 characters.');
      const {data,error}=await client.auth.signUp({email:input.email,password:input.password,options:{data:{display_name:input.name},emailRedirectTo:`${process.env.NEXT_PUBLIC_SITE_URL||new URL(req.url).origin}/account?confirmed=1`}});
      if(error)return fail(error.status===429?'Please wait before trying again.':error.code==='email_address_not_authorized'||error.code==='unexpected_failure'?'Email confirmation is temporarily unavailable. Please try later or continue shopping as a guest.':'We could not create this account. Check your details or try again later.',error.status===429?429:400);
      if(!data.session)return NextResponse.json({confirmationRequired:true,message:'If registration is available for this email, check your inbox to confirm your account, then sign in.'});
      await setSessionCookie(data.session.access_token,data.session.expires_in);
      if(data.user)await database().from('profiles').upsert({user_id:data.user.id,display_name:input.name},{onConflict:'user_id',ignoreDuplicates:true});
      return NextResponse.json({ok:true});
    }
    const {data,error}=await client.auth.signInWithPassword({email:input.email,password:input.password});
    if(error||!data.session)return fail('Unable to sign in. Check your email, password and email confirmation.',401);
    await setSessionCookie(data.session.access_token,data.session.expires_in);
    await database().from('profiles').upsert({user_id:data.user.id,display_name:String(data.user.user_metadata?.display_name||'').slice(0,100)},{onConflict:'user_id',ignoreDuplicates:true});
    return NextResponse.json({ok:true});
  }catch{return fail('Enter a valid email and password.');}
}

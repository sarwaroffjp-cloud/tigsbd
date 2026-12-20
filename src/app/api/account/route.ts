import {NextResponse} from 'next/server';
import {body,configured,currentUser,database,fail,safeOrigin} from '@/lib/server';
import {blankProfile} from '@/lib/shop';
import {profileSchema} from '@/lib/validation';
export async function GET(req:Request){
  const user=await currentUser();
  if(!user)return NextResponse.json({available:configured(),user:null},{headers:{'Cache-Control':'no-store'}});
  const db=database();const summary=new URL(req.url).searchParams.get('summary')==='1';
  const [profile,wishlist,orders]=await Promise.all([
    db.from('profiles').select('display_name,phone,address,district').eq('user_id',user.id).maybeSingle(),
    db.from('wishlist').select('product_id,products!inner(*)').eq('user_id',user.id).eq('products.active',true).limit(100),
    summary?Promise.resolve({data:[],error:null}):db.from('orders').select('id,reference,status,total,delivery_fee,created_at,courier,tracking_code,items').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100),
  ]);
  if(profile.error||wishlist.error||orders.error)return fail('Account data is unavailable. Please try again shortly.',503);
  return NextResponse.json({available:true,user:{id:user.id,email:user.email||'',isAdmin:user.id===process.env.ADMIN_USER_ID},profile:profile.data||{...blankProfile,display_name:user.user_metadata?.display_name||''},wishlist:(wishlist.data||[]).map(w=>w.product_id),savedProducts:summary?[]:(wishlist.data||[]).map(w=>w.products),orders:orders.data},{headers:{'Cache-Control':'no-store'}});
}
export async function PATCH(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);
  const user=await currentUser();if(!user)return fail('Please sign in to save your profile.',401);
  try{
    const profile=profileSchema.parse(await body(req));
    const {error}=await database().from('profiles').upsert({user_id:user.id,...profile});
    return error?fail('Profile could not be saved.',503):NextResponse.json({ok:true});
  }catch{return fail('Check your name, mobile number and address.');}
}

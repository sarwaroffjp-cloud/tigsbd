import {NextResponse} from 'next/server';
import {revalidatePath} from 'next/cache';
import {body,commerceEnabled,database,fail,isAdmin,safeOrigin,storeSettings} from '@/lib/server';
import {settingsSchema} from '@/lib/validation';
export async function GET(){if(!await isAdmin())return fail('Owner login required',401);return NextResponse.json({settings:await storeSettings(),commerceEnabled:commerceEnabled()});}
export async function PATCH(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);if(!await isAdmin())return fail('Owner login required',401);
  try{const settings=settingsSchema.parse(await body(req));const {error}=await database().from('store_settings').upsert({id:true,...settings});if(error)return fail('Settings could not be saved.',503);revalidatePath('/');return NextResponse.json({ok:true});}catch{return fail('Check contact information and delivery prices.');}
}

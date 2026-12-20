import {NextResponse} from 'next/server';
import {database,fail,isAdmin,safeOrigin} from '@/lib/server';
import {imageType} from '@/lib/uploads';
export async function POST(req:Request){
  if(!safeOrigin(req))return fail('Request origin rejected',403);if(!await isAdmin())return fail('Owner login required',401);
  try{
    const reader=req.body?.getReader();if(!reader)return fail('Choose an image.');
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>3*1024*1024+65536){await reader.cancel();return fail('Each image must be smaller than 3 MB.',413);}chunks.push(value);}
    const parsed=new Request(req.url,{method:'POST',headers:{'Content-Type':req.headers.get('content-type')||''},body:Buffer.concat(chunks)});
    const form=await parsed.formData();const file=form.get('file');if(!(file instanceof File)||!file.size||file.size>3*1024*1024)return fail('Choose a JPG, PNG or WebP image under 3 MB.');
    const bytes=new Uint8Array(await file.arrayBuffer());const type=imageType(bytes);
    if(!type||file.type!==type.mime)return fail('Only valid JPG, PNG and WebP images are accepted.');
    const path=`${crypto.randomUUID()}.${type.extension}`;const storage=database().storage.from('product-images');
    const {error}=await storage.upload(path,bytes,{contentType:type.mime,cacheControl:'31536000',upsert:false});
    if(error)return fail('Image upload failed. Check the product-images bucket and available storage.',503);
    return NextResponse.json({url:storage.getPublicUrl(path).data.publicUrl},{status:201});
  }catch{return fail('Image upload could not be processed.');}
}

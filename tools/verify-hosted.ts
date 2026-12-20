// Optional integration check against the configured Supabase project.
// Creates temporary test users, private test records and uploaded images; cleans up exact IDs.
import {readFile,mkdir} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {spawn,type ChildProcess} from 'node:child_process';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {chromium,type Browser,type BrowserContext} from '@playwright/test';

async function main(){
 const env=parseEnv(await readFile('.env.vercel','utf8'));
 if(env.SUPABASE_URL!=='https://mudekcfkqhyocueqilii.supabase.co')throw new Error('Unexpected project; refusing to run.');
 if(!env.SUPABASE_SERVICE_ROLE_KEY||!env.SUPABASE_ANON_KEY)throw new Error('Supabase keys are missing.');
 const db=createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const publicSettings=await fetch(`${env.SUPABASE_URL}/auth/v1/settings`,{headers:{apikey:env.SUPABASE_ANON_KEY}}).then(r=>r.json());
 console.log(JSON.stringify({signupsEnabled:!publicSettings.disable_signup,emailConfirmationRequired:!publicSettings.mailer_autoconfirm}));
 const base='http://localhost:3001';const users:{id:string;email:string;password:string}[]=[];const orderIds:string[]=[];const productIds:string[]=[];const uploads:string[]=[];
 let server:ChildProcess|undefined;let browser:Browser|undefined;
 const postHeaders={origin:base};
 try{
  for(const label of ['owner','customer-a','customer-b']){
   const email=`tigsbd-test-${label}-${crypto.randomUUID()}@example.invalid`;const password=`Test!${crypto.randomUUID()}aZ9`;
   const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:`TIGSBD Test ${label}`}});
   if(error||!data.user)throw new Error('Unable to create temporary test user.');users.push({id:data.user.id,email,password});
  }
  server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3001'],{env:{...process.env,...env,ADMIN_USER_ID:users[0].id,NEXT_PUBLIC_SITE_URL:base,COMMERCE_ENABLED:'false'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  server.stdout?.on('data',()=>{});server.stderr?.on('data',()=>{});
  let ready=false;for(let attempt=0;attempt<40;attempt++){try{const response=await fetch(base+'/api/account');if(response.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}
  if(!ready)throw new Error('Local integration server did not start.');
  browser=await chromium.launch({headless:true});
  const owner=await browser.newContext(),a=await browser.newContext(),b=await browser.newContext(),guest=await browser.newContext();
  async function login(context:BrowserContext,index:number,admin=false){
   const res=await context.request.post(base+(admin?'/api/auth':'/api/account/auth'),{headers:postHeaders,data:{email:users[index].email,password:users[index].password,...(!admin?{action:'login'}:{})}});
   assert.equal(res.status(),200,'Login should succeed');
   const cookie=res.headers()['set-cookie'];assert.match(cookie,/HttpOnly/i);assert.match(cookie,/Secure/i);assert.match(cookie,/SameSite=Strict/i);
   // Browser requests to localhost support Secure cookies; this uses the real cookie response.
  }
  await login(owner,0,true);await login(a,1);await login(b,2);
  const account=await a.request.get(base+'/api/account');assert.equal(account.status(),200);assert.equal((await account.json()).user.id,users[1].id);
  for(const path of ['/api/admin/products','/api/admin/orders','/api/admin/customers','/api/admin/settings'])assert.equal((await a.request.get(base+path)).status(),401,'Customers must not access owner data');
  assert.equal((await guest.request.post(base+'/api/account',{headers:postHeaders,data:{}})).status(),405);
  assert.equal((await guest.request.patch(base+'/api/account',{headers:postHeaders,data:{}})).status(),401);
  assert.equal((await a.request.patch(base+'/api/account',{headers:{origin:'https://other.example'},data:{}})).status(),403);
  const profile={display_name:'Integration Customer A',phone:'01700000000',address:'Automated test address, Dhaka',district:'Dhaka',user_id:users[2].id};
  assert.equal((await a.request.patch(base+'/api/account',{headers:postHeaders,data:profile})).status(),200);
  assert.equal((await (await a.request.get(base+'/api/account')).json()).profile.display_name,'Integration Customer A');
  assert.notEqual((await (await b.request.get(base+'/api/account')).json()).profile.display_name,'Integration Customer A');
  const demo='a1000000-0000-4000-8000-000000000001';
  assert.equal((await a.request.post(base+'/api/account/wishlist',{headers:postHeaders,data:{productId:demo,saved:true,user_id:users[2].id}})).status(),200);
  assert.ok((await (await a.request.get(base+'/api/account')).json()).wishlist.includes(demo));
  assert.deepEqual((await (await b.request.get(base+'/api/account')).json()).wishlist,[]);
  for(const userId of [users[1].id,users[2].id,null]){
   const id=crypto.randomUUID();orderIds.push(id);
   const {error}=await db.from('orders').insert({id,reference:`TEST-${id}`,request_id:crypto.randomUUID(),user_id:userId,name:'Temporary integration test',phone:'01700000000',address:'Test record only, not for fulfilment',district:'Dhaka',items:[{id:demo,name:'Temporary test item',price:100,quantity:1}],total:180,delivery_fee:80,status:'cancelled',admin_note:'PRIVATE TEST NOTE'});
   if(error)throw new Error('Unable to insert temporary test order.');
  }
  const personal=await (await a.request.get(base+'/api/account')).json();assert.equal(personal.orders.length,1);assert.equal(personal.orders[0].id,orderIds[0]);assert.equal('admin_note' in personal.orders[0],false);
  const page=await owner.newPage();await page.goto(base+'/admin');await page.getByRole('button',{name:'Add product',exact:true}).click();
  await page.getByLabel('Product name',{exact:true}).fill('Temporary integration product');await page.getByLabel('Description',{exact:true}).fill('Temporary private product for integration verification.');await page.getByLabel('Publish to storefront').uncheck();
  const image=await readFile('public/logo.jpeg');
  const uploadResponses:Promise<void>[]=[];
  page.on('response',response=>{if(response.url().endsWith('/api/admin/uploads')&&response.request().method()==='POST'&&response.ok())uploadResponses.push(response.json().then(value=>{uploads.push(new URL(value.url).pathname.split('/').at(-1)!);}));});
  await page.getByLabel('Upload product photos').setInputFiles([{name:'first.jpg',mimeType:'image/jpeg',buffer:image},{name:'second.jpg',mimeType:'image/jpeg',buffer:image}]);
  await page.getByRole('button',{name:'Make cover',exact:true}).waitFor();await page.getByRole('button',{name:'Make cover',exact:true}).click();
  const saved=page.waitForResponse(response=>response.url()===base+'/api/admin/products'&&response.request().method()==='POST');
  await page.getByRole('button',{name:'Save product',exact:true}).click();const productResponse=await saved;assert.equal(productResponse.status(),200);const product=await productResponse.json();productIds.push(product.id);assert.equal(product.images.length,2);assert.equal(product.image,product.images[0]);assert.equal(product.active,false);
  await Promise.all(uploadResponses);
  assert.equal((await owner.request.post(base+'/api/admin/products/bulk',{headers:postHeaders,data:{ids:[product.id],action:'feature'}})).status(),200);
  assert.equal((await owner.request.post(base+'/api/admin/uploads',{headers:postHeaders,multipart:{file:{name:'unsafe.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg></svg>')}}})).status(),400);
  assert.equal((await a.request.post(base+'/api/admin/uploads',{headers:postHeaders,multipart:{file:{name:'image.jpg',mimeType:'image/jpeg',buffer:image}}})).status(),401);
  const settings=await (await owner.request.get(base+'/api/admin/settings')).json();assert.equal((await owner.request.patch(base+'/api/admin/settings',{headers:postHeaders,data:settings.settings})).status(),200);
  assert.equal((await owner.request.patch(base+'/api/admin/orders',{headers:postHeaders,data:{action:'details',id:orderIds[0],courier:'Test courier',tracking_code:'TEST-TRACKING',admin_note:'Still private'}})).status(),200);
  const updated=await (await a.request.get(base+'/api/account')).json();assert.equal(updated.orders[0].tracking_code,'TEST-TRACKING');assert.equal('admin_note' in updated.orders[0],false);
  const customerPage=await a.newPage();await customerPage.goto(base+'/account');await customerPage.getByRole('button',{name:'My orders',exact:true}).click();await customerPage.getByText('TEST-TRACKING',{exact:false}).waitFor();
  await customerPage.getByRole('button',{name:'Profile & address',exact:true}).click();assert.equal(await customerPage.getByLabel('Full name').inputValue(),'Integration Customer A');
  await mkdir('.cache',{recursive:true});await page.screenshot({path:'.cache/admin-upgraded.png',fullPage:true});await customerPage.screenshot({path:'.cache/account-upgraded.png',fullPage:true});
  await customerPage.setViewportSize({width:390,height:844});assert.ok(await customerPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await customerPage.screenshot({path:'.cache/account-mobile.png',fullPage:true});
  const wrong=await a.request.post(base+'/api/account/password',{headers:postHeaders,data:{currentPassword:'not-the-current-password',newPassword:`New!${crypto.randomUUID()}`}});assert.equal(wrong.status(),401);
  const newPassword=`New!${crypto.randomUUID()}xY7`;assert.equal((await a.request.post(base+'/api/account/password',{headers:postHeaders,data:{currentPassword:users[1].password,newPassword}})).status(),200);users[1].password=newPassword;
  assert.equal((await a.request.delete(base+'/api/auth',{headers:postHeaders})).status(),200);assert.equal((await (await a.request.get(base+'/api/account')).json()).user,null);
  const guestPage=await guest.newPage();await guestPage.goto(base+'/');await guestPage.getByRole('button',{name:'Add Studio Wireless Headphones to bag',exact:true}).click();await guestPage.getByRole('button',{name:'Shopping bag, 1 items'}).click();await guestPage.getByRole('button',{name:'Continue to checkout'}).click();await guestPage.getByText('Guest checkout',{exact:true}).waitFor();
  console.log('PASS: real Supabase account login, profile isolation, synced wishlist, private order history, guest checkout, admin authorization, two-image upload/cover/save, bulk action, settings, tracking, password change and logout.');
 }finally{
  await browser?.close();server?.kill();
  if(orderIds.length){const {error}=await db.from('orders').delete().in('id',orderIds);if(error)throw new Error('Test order cleanup failed.');}
  if(productIds.length){const {error}=await db.from('products').delete().in('id',productIds);if(error)throw new Error('Test product cleanup failed.');}
  if(uploads.length){const {error}=await db.storage.from('product-images').remove(uploads);if(error)throw new Error('Test image cleanup failed.');}
  for(const user of users){const {error}=await db.auth.admin.deleteUser(user.id);if(error)throw new Error('Test user cleanup failed.');}
  console.log('Temporary test records, images and users removed.');
 }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});

import {test,expect} from '@playwright/test';
test('accounts are optional and registration has a clear guest exit',async({page})=>{
 await page.goto('/');await page.getByRole('link',{name:'Your account',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Your everyday. All together.'})).toBeVisible();
 await page.getByRole('button',{name:'Create account',exact:true}).click();await expect(page.getByLabel('Your name')).toBeVisible();await expect(page.getByRole('button',{name:'Create free account'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('link',{name:'Continue as a guest'}).click();await page.getByRole('button',{name:'Add Studio Wireless Headphones to bag',exact:true}).click();await page.getByRole('button',{name:'Shopping bag, 1 items'}).click();await page.getByRole('button',{name:'Continue to checkout'}).click();await expect(page.getByText('Guest checkout',{exact:true})).toBeVisible();await expect(page.getByLabel('Full name')).toBeVisible();
});
test('account and new admin mutations reject guests and cross-origin requests',async({request,baseURL})=>{
 const account=await request.get('/api/account');expect(account.status()).toBe(200);expect((await account.json()).user).toBeNull();
 for(const path of ['/api/account/wishlist','/api/account/password','/api/admin/uploads','/api/admin/products/bulk']){
  const foreign=await request.post(path,{headers:{origin:'https://untrusted.example'},data:{}});expect(foreign.status()).toBe(403);
  const local=await request.post(path,{headers:{origin:baseURL!},data:{}});expect(local.status()).toBe(401);
 }
 for(const path of ['/api/admin/customers','/api/admin/settings'])expect((await request.get(path)).status()).toBe(401);
});

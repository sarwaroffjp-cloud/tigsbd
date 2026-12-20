import { z } from 'zod';
import { categories } from './catalog';
export const imageUrlSchema=z.string().max(2000).url().refine(v=>{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;},'Use a public HTTPS image URL');
export const productSchema = z.object({
  id: z.uuid().optional(), name: z.string().trim().min(3).max(120), category: z.enum(categories.slice(1) as ['Electronics','Fashion','Home & Living','Beauty','Lifestyle']),
  price: z.number().int().min(1).max(10000000), original_price: z.number().int().min(0).max(10000000),
  image: imageUrlSchema, images:z.array(imageUrlSchema).max(8).default([]),
  description: z.string().trim().min(10).max(3000), stock: z.number().int().min(0).max(100000), badge: z.string().trim().max(30), featured: z.boolean(), active: z.boolean(),
}).refine(p => p.original_price === 0 || p.original_price >= p.price, 'Original price cannot be lower than sale price');
export const districts = ['Dhaka','Chattogram','Sylhet','Rajshahi','Khulna','Barishal','Rangpur','Mymensingh','Other district'] as const;
export const orderSchema = z.object({
  name: z.string().trim().min(2).max(100), phone: z.string().trim().transform(v => v.replace(/[\s-]/g,'').replace(/^\+880/,'0')).pipe(z.string().regex(/^01[3-9]\d{8}$/, 'Enter a valid Bangladesh mobile number')),
  address: z.string().trim().min(10).max(500), district: z.enum(districts),
  items: z.array(z.object({ id: z.uuid(), quantity: z.number().int().min(1).max(10) })).min(1).max(30),
  requestId: z.uuid(), website: z.string().max(0).optional(), accountExpected:z.boolean().optional(),
}).refine(o => new Set(o.items.map(i=>i.id)).size === o.items.length, 'Duplicate items are not allowed');
export const profileSchema=z.object({display_name:z.string().trim().min(2).max(100),phone:z.union([z.literal(''),z.string().regex(/^01[3-9]\d{8}$/)]),address:z.string().trim().max(500),district:z.enum(districts)});
export const settingsSchema=z.object({support_email:z.union([z.literal(''),z.email().max(254)]),support_phone:z.string().trim().max(30).regex(/^[+\d\s-]*$/),announcement:z.string().trim().min(1).max(150),shipping_dhaka:z.number().int().min(0).max(5000),shipping_other:z.number().int().min(0).max(5000),free_shipping_min:z.number().int().min(1).max(1000000)});
export const accountCredentials=z.object({action:z.enum(['login','signup']),email:z.email().max(254),password:z.string().min(8).max(128),name:z.string().trim().min(2).max(100).optional(),website:z.string().max(0).optional()});

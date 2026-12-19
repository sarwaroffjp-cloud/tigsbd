import { z } from 'zod';
import { categories } from './catalog';
export const productSchema = z.object({
  id: z.uuid().optional(), name: z.string().trim().min(3).max(120), category: z.enum(categories.slice(1) as ['Electronics','Fashion','Home & Living','Beauty','Lifestyle']),
  price: z.number().int().min(1).max(10000000), original_price: z.number().int().min(0).max(10000000),
  image: z.string().max(2000).url().refine(v => new URL(v).protocol === 'https:', 'Use an HTTPS image URL'),
  description: z.string().trim().min(10).max(3000), stock: z.number().int().min(0).max(100000), badge: z.string().trim().max(30), featured: z.boolean(), active: z.boolean(),
}).refine(p => p.original_price === 0 || p.original_price >= p.price, 'Original price cannot be lower than sale price');
export const districts = ['Dhaka','Chattogram','Sylhet','Rajshahi','Khulna','Barishal','Rangpur','Mymensingh','Other district'] as const;
export const orderSchema = z.object({
  name: z.string().trim().min(2).max(100), phone: z.string().trim().transform(v => v.replace(/[\s-]/g,'').replace(/^\+880/,'0')).pipe(z.string().regex(/^01[3-9]\d{8}$/, 'Enter a valid Bangladesh mobile number')),
  address: z.string().trim().min(10).max(500), district: z.enum(districts),
  items: z.array(z.object({ id: z.uuid(), quantity: z.number().int().min(1).max(10) })).min(1).max(30),
  requestId: z.uuid(), website: z.string().max(0).optional(),
}).refine(o => new Set(o.items.map(i=>i.id)).size === o.items.length, 'Duplicate items are not allowed');

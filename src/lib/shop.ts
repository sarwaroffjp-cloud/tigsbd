import type {Product} from './catalog';
export type StoreSettings={support_email:string;support_phone:string;announcement:string;shipping_dhaka:number;shipping_other:number;free_shipping_min:number};
export const defaultSettings:StoreSettings={support_email:'',support_phone:'',announcement:'A little more thoughtful. A lot more you.',shipping_dhaka:80,shipping_other:150,free_shipping_min:3000};
export type Profile={display_name:string;phone:string;address:string;district:string};
export const blankProfile:Profile={display_name:'',phone:'',address:'',district:'Dhaka'};
export type CustomerOrder={id:string;reference:string;status:string;total:number;delivery_fee:number;created_at:string;courier:string;tracking_code:string;items:{id:string;name:string;price:number;quantity:number}[]};
export type AccountData={available:boolean;user:{id:string;email:string;isAdmin:boolean}|null;profile?:Profile;wishlist?:string[];savedProducts?:Product[];orders?:CustomerOrder[]};
export function productPhotos(p:Product){return [...new Set([p.image,...(p.images||[])].filter(Boolean))].slice(0,8);}

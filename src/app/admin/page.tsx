import type { Metadata } from 'next';
import { configured,isAdmin } from '@/lib/server';
import Admin from '@/components/admin';
export const metadata:Metadata={title:'Store management',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function Page(){return <Admin connected={configured()} authenticated={await isAdmin()}/>;}

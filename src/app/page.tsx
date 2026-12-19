import { catalog } from '@/lib/server';
import Storefront from '@/components/storefront';
export const revalidate=60;
export default async function Page() { const data=await catalog();return <Storefront {...data}/>; }

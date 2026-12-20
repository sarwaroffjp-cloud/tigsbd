import { catalog, storeSettings } from '@/lib/server';
import Storefront from '@/components/storefront';
export const revalidate=60;
export default async function Page() { const [data,settings]=await Promise.all([catalog(),storeSettings()]);return <Storefront {...data} settings={settings}/>; }

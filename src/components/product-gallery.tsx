'use client';
import {useState} from 'react';
import Image from 'next/image';
import {ChevronLeft,ChevronRight,ShoppingBag} from 'lucide-react';
import {type Product} from '@/lib/catalog';
import {productPhotos} from '@/lib/shop';
export default function ProductGallery({product}:{product:Product}){
 const photos=productPhotos(product);const [index,setIndex]=useState(0);const [failed,setFailed]=useState<string[]>([]);
 return <div className="gallery"><div className="detail-image">{failed.includes(photos[index])?<div className="image-fallback"><ShoppingBag size={48}/><span>Image unavailable</span></div>:<Image src={photos[index]} alt={`${product.name} — photo ${index+1}`} fill sizes="(max-width:700px) 90vw, 380px" onError={()=>setFailed(v=>[...v,photos[index]])}/>} {photos.length>1&&<><button className="gallery-prev" aria-label="Previous product photo" onClick={()=>setIndex(i=>(i-1+photos.length)%photos.length)}><ChevronLeft size={19}/></button><button className="gallery-next" aria-label="Next product photo" onClick={()=>setIndex(i=>(i+1)%photos.length)}><ChevronRight size={19}/></button><span className="gallery-count">{index+1} / {photos.length}</span></>}</div>{photos.length>1&&<div className="gallery-thumbnails" aria-label="Product photos">{photos.map((url,i)=><button key={url} className={i===index?'active':''} aria-label={`View product photo ${i+1}`} aria-pressed={i===index} onClick={()=>setIndex(i)}><Image src={url} alt="" fill sizes="64px"/></button>)}</div>}</div>;
}

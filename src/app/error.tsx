'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <main className="empty-page"><h1>Let’s try that again.</h1><p>Something interrupted this page. Please refresh or try again in a moment.</p><button className="button primary" onClick={reset}>Try again</button></main>;}

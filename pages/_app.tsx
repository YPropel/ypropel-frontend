import { useEffect } from 'react';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import Layout from '../components/Layout';
import '../styles/globals.css';

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000';

export default function MyApp({ Component, pageProps }: AppProps) {
  const router = useRouter();

  useEffect(() => {
    const sendPageVisit = (url: string) => {
      const cleanPath = url.split('?')[0];
      if (cleanPath.startsWith('/admin')) return;

      const token =
        typeof window !== 'undefined' ? localStorage.getItem('token') : null;

      fetch(`${apiBase}/track-visit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ pageUrl: cleanPath }),
        keepalive: true,
      }).catch(() => {});
    };

    sendPageVisit(router.asPath);

    router.events.on('routeChangeComplete', sendPageVisit);
    return () => {
      router.events.off('routeChangeComplete', sendPageVisit);
    };
  }, [router]);

  return (
    <Layout>
      <Component {...pageProps} />
    </Layout>
  );
}
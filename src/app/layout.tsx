import type { Metadata, Viewport } from 'next';
import { DemoBanner, RouteFocus, ServiceWorker, SiteFooter, SiteHeader } from '@/components/Chrome';
import { DemoProvider } from '@/lib/demo-context';
import '@fontsource-variable/karla/wght.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/young-serif/latin-400.css';
import './globals.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: { default: 'Pedidos online e painel · Demonstração', template: '%s · Demonstração de pedidos' },
  description:
    'Catálogo com pedidos online, painel de gestão e regras de acesso testadas. Projeto demonstrativo com dados fictícios.',
  manifest: `${base}/manifest.webmanifest`,
  icons: { icon: `${base}/icons/icon-192.png`, apple: `${base}/icons/icon-192.png` },
};

export const viewport: Viewport = { themeColor: '#2e0c26', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-shop é aplicado no navegador para trocar a cor da loja
    <html lang="pt-BR" suppressHydrationWarning>
      <body>
        <DemoProvider>
          <a className="skip-link" href="#conteudo">
            Pular para o conteúdo
          </a>
          <DemoBanner />
          <SiteHeader />
          <main id="conteudo" tabIndex={-1}>
            {children}
          </main>
          <SiteFooter />
          <RouteFocus />
        </DemoProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}

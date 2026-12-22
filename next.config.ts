import type { NextConfig } from 'next';

/** Caminho base do GitHub Pages. O mesmo valor é usado em desenvolvimento e nos testes. */
const basePath = '/pedidos-online-painel';

const nextConfig: NextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  // impede o `next dev` de criar arquivos de instruções dentro do repositório
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;

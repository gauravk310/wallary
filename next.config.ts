import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@whiskeysockets/baileys', 'pino', 'qrcode', 'ws', 'mongodb'],
};

export default nextConfig;

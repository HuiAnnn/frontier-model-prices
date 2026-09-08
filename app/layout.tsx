import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  icons: { icon: '/favicon.svg' },
  title: '模型价目 · 前沿模型价格与渠道',
  description:
    '比较前沿模型的每百万 Token 价格、渠道和能力，按你的用量估算成本。所有报价附核验日期与来源。',
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

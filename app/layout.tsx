import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  icons: { icon: '/favicon.svg' },
  title: '模型价目 · 前沿模型价格与渠道',
  description:
    '比较文本与对话、图片生成和视频生成模型的 API 价格、渠道与计费规格。所有报价附核验日期与来源。',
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

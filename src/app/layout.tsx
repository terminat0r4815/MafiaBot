import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MafiaBot',
  description: 'Real-time multiplayer Mafia game with AI narration',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

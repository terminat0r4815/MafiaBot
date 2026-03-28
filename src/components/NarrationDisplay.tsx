'use client';

import { useRef, useEffect, useState } from 'react';

interface NarrationDisplayProps {
  narrations: { text: string; audio: string | null }[];
}

export default function NarrationDisplay({ narrations }: NarrationDisplayProps) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [narrations]);

  // Auto-play latest narration audio
  useEffect(() => {
    const latest = narrations[narrations.length - 1];
    if (latest?.audio && audioRef.current) {
      audioRef.current.src = `data:audio/mp3;base64,${latest.audio}`;
      audioRef.current.play().then(() => setPlaying(true)).catch(() => {});
    }
  }, [narrations]);

  if (narrations.length === 0) return null;

  return (
    <div className="card" style={{ maxHeight: 300, overflowY: 'auto' }}>
      <h4 style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>
        Narration
      </h4>
      {narrations.map((n, i) => (
        <div key={i} style={{
          padding: '8px 0',
          borderTop: i > 0 ? '1px solid var(--border)' : 'none',
          fontSize: 14,
          lineHeight: 1.6,
          color: i === narrations.length - 1 ? 'var(--text-primary)' : 'var(--text-muted)',
          fontStyle: 'italic',
        }}>
          {n.text}
        </div>
      ))}
      <div ref={bottomRef} />
      <audio
        ref={audioRef}
        onEnded={() => setPlaying(false)}
        style={{ display: 'none' }}
      />
      {playing && (
        <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 4 }}>
          Playing narration...
        </div>
      )}
    </div>
  );
}

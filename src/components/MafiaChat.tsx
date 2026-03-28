'use client';

import { useState, useRef, useEffect } from 'react';
import { MafiaChatMessage } from '@/lib/types';

interface MafiaChatProps {
  messages: MafiaChatMessage[];
  onSend: (message: string) => void;
  myName: string;
}

export default function MafiaChat({ messages, onSend, myName }: MafiaChatProps) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    const msg = input.trim();
    if (!msg) return;
    onSend(msg);
    setInput('');
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', height: 250 }}>
      <h4 style={{ fontSize: 13, color: 'var(--mafia-red)', marginBottom: 8, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }}>
        Mafia Chat
      </h4>
      <div style={{ flex: 1, overflowY: 'auto', marginBottom: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {messages.map((m, i) => (
          <div key={i} style={{
            alignSelf: m.from === myName ? 'flex-end' : 'flex-start',
            background: m.from === myName ? 'var(--mafia-red)' : 'var(--bg-hover)',
            color: m.from === myName ? 'white' : 'var(--text-primary)',
            padding: '6px 10px',
            borderRadius: 'var(--radius)',
            maxWidth: '80%',
            fontSize: 13,
          }}>
            {m.from !== myName && <strong style={{ fontSize: 11, display: 'block', marginBottom: 2 }}>{m.from}</strong>}
            {m.message}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          placeholder="Message your partners..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          style={{ flex: 1 }}
        />
        <button className="btn-primary" onClick={handleSend} style={{ padding: '8px 16px' }}>
          Send
        </button>
      </div>
    </div>
  );
}

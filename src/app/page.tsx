'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LandingPage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [error, setError] = useState('');

  const handleCreate = () => {
    router.push('/host');
  };

  const handleJoin = () => {
    const code = joinCode.trim().toUpperCase();
    const name = playerName.trim();
    if (!code || code.length !== 4) {
      setError('Enter a 4-character room code');
      return;
    }
    if (!name) {
      setError('Enter your name');
      return;
    }
    if (name.length > 20) {
      setError('Name must be 20 characters or less');
      return;
    }
    sessionStorage.setItem('mafia_session', JSON.stringify({ code, playerName: name, timestamp: Date.now() }));
    router.push(`/play?code=${code}&name=${encodeURIComponent(name)}`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: 20 }}>
      <div style={{ textAlign: 'center', marginBottom: 48 }}>
        <h1 style={{ fontSize: 48, fontWeight: 800, marginBottom: 8 }}>
          <span style={{ color: 'var(--mafia-red)' }}>Mafia</span>Bot
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 16 }}>
          Real-time multiplayer Mafia with AI narration
        </p>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 700, width: '100%' }}>
        {/* Create Game */}
        <div className="card" style={{ flex: '1 1 280px', maxWidth: 340, textAlign: 'center' }}>
          <h2 style={{ fontSize: 20, marginBottom: 8 }}>Create Game</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
            Host a new game and invite friends
          </p>
          <button className="btn-primary" onClick={handleCreate} style={{ width: '100%', padding: '14px 20px', fontSize: 16 }}>
            Create Room
          </button>
        </div>

        {/* Join Game */}
        <div className="card" style={{ flex: '1 1 280px', maxWidth: 340 }}>
          <h2 style={{ fontSize: 20, marginBottom: 8, textAlign: 'center' }}>Join Game</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20, textAlign: 'center' }}>
            Enter a room code to join
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              placeholder="Room Code (e.g. AB12)"
              value={joinCode}
              onChange={(e) => { setJoinCode(e.target.value.toUpperCase()); setError(''); }}
              maxLength={4}
              style={{ textAlign: 'center', fontSize: 20, fontWeight: 700, letterSpacing: 4 }}
            />
            <input
              placeholder="Your Name"
              value={playerName}
              onChange={(e) => { setPlayerName(e.target.value); setError(''); }}
              maxLength={20}
            />
            {error && <p className="error-msg">{error}</p>}
            <button className="btn-primary" onClick={handleJoin} style={{ width: '100%', padding: '14px 20px', fontSize: 16 }}>
              Join Room
            </button>
          </div>
        </div>
      </div>

      <p style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 48 }}>
        Powered by Claude AI
      </p>
    </div>
  );
}

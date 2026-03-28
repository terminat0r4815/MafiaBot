'use client';

import { useState, useEffect, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { NarratorConfig, RolePoolEntry, GamePhase } from '@/lib/types';
import { DEFAULT_NARRATOR_CONFIG, NARRATOR_VOICES, getDefaultRolePool } from '@/lib/constants';
import NarratorSliders from '@/components/NarratorSliders';
import RolePoolEditor from '@/components/RolePoolEditor';
import PlayerList from '@/components/PlayerList';
import NarrationDisplay from '@/components/NarrationDisplay';

interface Player {
  name: string;
  connected: boolean;
  alive?: boolean;
  role?: string;
}

export default function HostPage() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [roomCode, setRoomCode] = useState<string>('');
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [players, setPlayers] = useState<Player[]>([]);
  const [narratorConfig, setNarratorConfig] = useState<NarratorConfig>(DEFAULT_NARRATOR_CONFIG);
  const [rolePool, setRolePool] = useState<RolePoolEntry[]>([]);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [narratorVoice, setNarratorVoice] = useState('en-US-GuyNeural');
  const [readyCount, setReadyCount] = useState({ ready: 0, total: 0 });
  const [voteStatus, setVoteStatus] = useState({ locked: 0, total: 0, votes: {} as Record<string, string> });
  const [narrations, setNarrations] = useState<{ text: string; audio: string | null }[]>([]);
  const [alivePlayers, setAlivePlayers] = useState<string[]>([]);
  const [gameOverData, setGameOverData] = useState<{ winner: string; roles: { name: string; role: string; alive: boolean }[] } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const s = io();
    setSocket(s);

    s.emit('create-room', { narratorConfig: DEFAULT_NARRATOR_CONFIG });

    s.on('room-created', ({ code }) => {
      setRoomCode(code);
    });

    s.on('lobby-update', (data) => {
      setPlayers(data.players);
      setNarratorConfig(data.narratorConfig);
      setRolePool(data.rolePool);
      setTtsEnabled(data.ttsEnabled);
      setNarratorVoice(data.narratorVoice);
    });

    s.on('phase-change', ({ phase: p, alivePlayers: ap }) => {
      setPhase(p);
      setAlivePlayers(ap);
      setReadyCount({ ready: 0, total: ap.length });
    });

    s.on('game-start', () => {
      setPhase('role_reveal');
    });

    s.on('ready-count', (data) => setReadyCount(data));
    s.on('vote-status', (data) => setVoteStatus(data));

    s.on('narration', (data) => {
      setNarrations(prev => [...prev, data]);
    });

    s.on('night-narration', (data) => {
      setNarrations(prev => [...prev, { text: data.text, audio: data.audio }]);
    });

    s.on('day-narration', (data) => {
      setNarrations(prev => [...prev, { text: data.text, audio: data.audio }]);
    });

    s.on('game-over', (data) => {
      setPhase('game_over');
      setGameOverData(data);
    });

    s.on('error', (data) => setError(data.message));

    return () => { s.disconnect(); };
  }, []);

  // Auto-set default role pool when player count changes
  useEffect(() => {
    if (phase === 'lobby' && players.length > 0 && rolePool.length === 0) {
      const defaults = getDefaultRolePool(players.length);
      setRolePool(defaults);
      socket?.emit('update-role-pool', { rolePool: defaults });
    }
  }, [players.length, phase, rolePool.length, socket]);

  const handleNarratorChange = useCallback((config: NarratorConfig) => {
    setNarratorConfig(config);
    socket?.emit('update-narrator-config', { narratorConfig: config });
  }, [socket]);

  const handleRolePoolChange = useCallback((pool: RolePoolEntry[]) => {
    setRolePool(pool);
    socket?.emit('update-role-pool', { rolePool: pool });
  }, [socket]);

  const handleTtsChange = useCallback((enabled: boolean) => {
    setTtsEnabled(enabled);
    socket?.emit('update-tts', { ttsEnabled: enabled });
  }, [socket]);

  const handleVoiceChange = useCallback((voice: string) => {
    setNarratorVoice(voice);
    socket?.emit('update-tts', { narratorVoice: voice });
  }, [socket]);

  const handleStart = () => {
    setError('');
    socket?.emit('start-game');
  };

  const handleForceAdvance = () => {
    socket?.emit('force-advance');
  };

  const copyCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const totalRoles = rolePool.reduce((s, r) => s + r.count, 0);
  const canStart = players.length >= 3 && totalRoles === players.length;

  const isGamePhase = phase !== 'lobby';

  return (
    <div className="container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 className="page-title">
            <span style={{ color: 'var(--mafia-red)' }}>Mafia</span>Bot
          </h1>
          <p className="page-subtitle">Host Control Panel</p>
        </div>
        {roomCode && (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>Room Code</div>
            <button
              onClick={copyCode}
              style={{
                fontSize: 32, fontWeight: 800, letterSpacing: 6,
                background: 'var(--bg-card)', border: '2px solid var(--border-light)',
                color: 'var(--text-primary)', padding: '8px 20px', borderRadius: 'var(--radius-lg)',
              }}
            >
              {roomCode}
            </button>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              {copied ? 'Copied!' : 'Click to copy'}
            </div>
          </div>
        )}
      </div>

      {/* Phase badge */}
      {isGamePhase && (
        <div style={{ marginBottom: 16 }}>
          <span className={`phase-badge ${phase === 'night' ? 'phase-night' : 'phase-day'}`}>
            {phase === 'role_reveal' ? 'Role Reveal' :
             phase === 'night' ? 'Night' :
             phase === 'day_discuss' ? 'Day Discussion' :
             phase === 'day_vote' ? 'Day Vote' :
             phase === 'game_over' ? 'Game Over' : phase}
          </span>
          {phase !== 'game_over' && (
            <span style={{ marginLeft: 12, fontSize: 13, color: 'var(--text-secondary)' }}>
              {phase === 'day_vote'
                ? `Locked: ${voteStatus.locked}/${voteStatus.total}`
                : `Ready: ${readyCount.ready}/${readyCount.total}`}
            </span>
          )}
        </div>
      )}

      {error && <p className="error-msg" style={{ marginBottom: 12 }}>{error}</p>}

      {/* Game Over */}
      {phase === 'game_over' && gameOverData && (
        <div className="card fade-in" style={{ marginBottom: 16, textAlign: 'center' }}>
          <h2 style={{ fontSize: 24, marginBottom: 8 }}>
            {gameOverData.winner} Wins!
          </h2>
          <div style={{ display: 'grid', gap: 6, marginTop: 16 }}>
            {gameOverData.roles.map(p => (
              <div key={p.name} style={{
                display: 'flex', justifyContent: 'space-between',
                padding: '8px 12px', borderRadius: 'var(--radius)',
                background: 'var(--bg-secondary)',
                opacity: p.alive ? 1 : 0.5,
              }}>
                <span>{p.name}</span>
                <span style={{ color: 'var(--text-muted)' }}>{p.role} {p.alive ? '' : '(dead)'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lobby */}
      {phase === 'lobby' && (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: '1fr 1fr' }}>
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3 className="section-title">Players ({players.length})</h3>
              <PlayerList players={players} />
            </div>
            <div className="card">
              <h3 className="section-title">TTS Settings</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, cursor: 'pointer' }}>
                <input type="checkbox" checked={ttsEnabled} onChange={(e) => handleTtsChange(e.target.checked)} />
                <span style={{ fontSize: 14 }}>Enable Text-to-Speech</span>
              </label>
              {ttsEnabled && (
                <select value={narratorVoice} onChange={(e) => handleVoiceChange(e.target.value)}>
                  {NARRATOR_VOICES.map(v => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3 className="section-title">Role Pool</h3>
              <RolePoolEditor
                rolePool={rolePool}
                playerCount={players.length}
                onChange={handleRolePoolChange}
              />
            </div>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3 className="section-title">Narrator Style</h3>
              <NarratorSliders config={narratorConfig} onChange={handleNarratorChange} />
            </div>
          </div>
        </div>
      )}

      {/* Game Phases */}
      {isGamePhase && phase !== 'game_over' && (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: '1fr 1fr' }}>
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3 className="section-title">Players</h3>
              <PlayerList
                players={players.map(p => ({
                  ...p,
                  alive: alivePlayers.includes(p.name),
                }))}
                showAliveStatus
              />
            </div>
            {phase === 'day_vote' && (
              <div className="card">
                <h3 className="section-title">Votes</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {Object.entries(voteStatus.votes).map(([voter, target]) => (
                    <div key={voter} style={{
                      display: 'flex', justifyContent: 'space-between',
                      fontSize: 13, padding: '4px 8px',
                      background: 'var(--bg-secondary)', borderRadius: 'var(--radius)',
                    }}>
                      <span>{voter}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{target}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div>
            <NarrationDisplay narrations={narrations} />
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div style={{ marginTop: 20 }}>
        {phase === 'lobby' && (
          <button
            className="btn-primary"
            onClick={handleStart}
            disabled={!canStart}
            style={{ width: '100%', padding: '16px 20px', fontSize: 18 }}
          >
            {!canStart
              ? players.length < 3
                ? `Need at least 3 players (${players.length} joined)`
                : `Role count (${totalRoles}) must equal player count (${players.length})`
              : 'Start Game'}
          </button>
        )}
        {isGamePhase && phase !== 'game_over' && (
          <button
            className="btn-warning"
            onClick={handleForceAdvance}
            style={{ width: '100%', padding: '14px 20px', fontSize: 15 }}
          >
            Force Advance Phase
          </button>
        )}
      </div>
    </div>
  );
}

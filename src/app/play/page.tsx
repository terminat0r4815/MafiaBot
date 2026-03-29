'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { GamePhase, RolePoolEntry, MafiaChatMessage } from '@/lib/types';
import { ROLES } from '@/lib/roles';
import RoleCard from '@/components/RoleCard';
import PlayerList from '@/components/PlayerList';
import VotePanel from '@/components/VotePanel';
import MafiaChat from '@/components/MafiaChat';
import NarrationDisplay from '@/components/NarrationDisplay';
import ReadyButton from '@/components/ReadyButton';

function PlayPageInner() {
  const searchParams = useSearchParams();
  const code = searchParams.get('code') || '';
  const name = searchParams.get('name') || '';

  const [socket, setSocket] = useState<Socket | null>(null);
  const [joined, setJoined] = useState(false);
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [myRole, setMyRole] = useState('');
  const [myAlignment, setMyAlignment] = useState('');
  const [myAbility, setMyAbility] = useState('');
  const [myAlive, setMyAlive] = useState(true);
  const [rolePool, setRolePool] = useState<RolePoolEntry[]>([]);
  const [alivePlayers, setAlivePlayers] = useState<string[]>([]);
  const [players, setPlayers] = useState<{ name: string; connected: boolean }[]>([]);
  const [readyCount, setReadyCount] = useState({ ready: 0, total: 0 });
  const [isReady, setIsReady] = useState(false);
  const [narrations, setNarrations] = useState<{ text: string; audio: string | null }[]>([]);
  const [error, setError] = useState('');

  // Night action state
  const [nightTarget, setNightTarget] = useState<string | null>(null);
  const [nightActionSubmitted, setNightActionSubmitted] = useState(false);
  const [mafiaPartners, setMafiaPartners] = useState<string[]>([]);
  const [mafiaChat, setMafiaChat] = useState<MafiaChatMessage[]>([]);
  const [mafiaVotes, setMafiaVotes] = useState<Record<string, string>>({});
  const [investigationResult, setInvestigationResult] = useState<{ player: string; result: string } | null>(null);
  const [trackResult, setTrackResult] = useState<{ target: string; visited: string | null } | null>(null);
  const [lookoutResult, setLookoutResult] = useState<{ target: string; visitors: string[] } | null>(null);
  const [abilityUsesLeft, setAbilityUsesLeft] = useState<number | null>(null);
  const [executionerTarget, setExecutionerTarget] = useState<string | null>(null);

  // Witch extra target
  const [witchRedirectTarget, setWitchRedirectTarget] = useState<string | null>(null);

  // Day vote state
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [voteStatus, setVoteStatus] = useState({ locked: 0, total: 0, votes: {} as Record<string, string> });

  // Game over
  const [gameOverData, setGameOverData] = useState<{ winner: string; roles: { name: string; role: string; alive: boolean }[] } | null>(null);

  // Deaths announcements
  const [deaths, setDeaths] = useState<string[]>([]);
  const [lynchedPlayer, setLynchedPlayer] = useState<{ name: string; role: string } | null>(null);

  useEffect(() => {
    const s = io();
    setSocket(s);

    const session = sessionStorage.getItem('mafia_session');
    if (session) {
      const { code: sc, playerName: sn } = JSON.parse(session);
      if (sc === code && sn === name) {
        s.emit('rejoin-room', { code, playerName: name });
      }
    }

    s.emit('join-room', { code, playerName: name });

    s.on('joined-room', () => {
      setJoined(true);
      sessionStorage.setItem('mafia_session', JSON.stringify({ code, playerName: name, timestamp: Date.now() }));
    });

    s.on('lobby-update', (data) => {
      setPlayers(data.players);
    });

    s.on('game-start', (data) => {
      setPhase('role_reveal');
      setMyRole(data.yourRole);
      setMyAlignment(data.yourAlignment);
      setMyAbility(data.yourAbility);
      setRolePool(data.roles);
      setAlivePlayers(data.alivePlayers);
      if (data.executionerTarget) setExecutionerTarget(data.executionerTarget);
      if (data.abilityUsesLeft !== null && data.abilityUsesLeft !== undefined) {
        setAbilityUsesLeft(data.abilityUsesLeft);
      }
    });

    s.on('rejoin-state', (data) => {
      setJoined(true);
      setPhase(data.phase);
      setMyRole(data.yourRole);
      setMyAlignment(data.yourAlignment);
      setMyAbility(data.yourAbility);
      setAlivePlayers(data.alivePlayers);
      setRolePool(data.roles);
      setMyAlive(data.alive);
      if (data.executionerTarget) setExecutionerTarget(data.executionerTarget);
      if (data.abilityUsesLeft !== null && data.abilityUsesLeft !== undefined) {
        setAbilityUsesLeft(data.abilityUsesLeft);
      }
    });

    s.on('mafia-partners', ({ partners }) => setMafiaPartners(partners));

    s.on('phase-change', ({ phase: p, alivePlayers: ap }) => {
      setPhase(p);
      setAlivePlayers(ap);
      setMyAlive(ap.includes(name));
      setIsReady(false);
      setNightActionSubmitted(false);
      setNightTarget(null);
      setWitchRedirectTarget(null);
      setSelectedVote(null);
      setIsLocked(false);
      setVoteStatus({ locked: 0, total: ap.length, votes: {} as Record<string, string> });
      setReadyCount({ ready: 0, total: ap.length });
      // Only clear deaths/lynch when entering night (preserve during day phases)
      if (p === 'night') {
        setDeaths([]);
        setLynchedPlayer(null);
        setInvestigationResult(null);
        setTrackResult(null);
        setLookoutResult(null);
      }
    });

    s.on('ready-count', (data) => setReadyCount(data));
    s.on('vote-status', (data) => setVoteStatus(data));

    s.on('narration', (data) => {
      setNarrations(prev => [...prev, data]);
    });

    s.on('night-narration', (data) => {
      setNarrations(prev => [...prev, { text: data.text, audio: data.audio }]);
      setDeaths(data.deaths || []);
    });

    s.on('day-narration', (data) => {
      setNarrations(prev => [...prev, { text: data.text, audio: data.audio }]);
      if (data.lynched) {
        setLynchedPlayer({ name: data.lynched, role: data.lynchedRole });
      }
    });

    s.on('investigation-result', (data) => setInvestigationResult(data));
    s.on('track-result', (data) => setTrackResult(data));
    s.on('lookout-result', (data) => setLookoutResult(data));
    s.on('ability-uses-update', (data) => setAbilityUsesLeft(data.remaining));

    s.on('mafia-chat-msg', (msg) => {
      setMafiaChat(prev => [...prev, msg]);
    });

    s.on('mafia-vote-update', (votes) => {
      setMafiaVotes(votes);
    });

    s.on('game-over', (data) => {
      setPhase('game_over');
      setGameOverData(data);
    });

    s.on('error', (data) => setError(data.message));

    return () => { s.disconnect(); };
  }, [code, name]);

  const handleReadyUp = useCallback(() => {
    socket?.emit('ready-up');
    setIsReady(true);
  }, [socket]);

  const handleUnready = useCallback(() => {
    socket?.emit('unready');
    setIsReady(false);
  }, [socket]);

  // Data-driven night action submission
  const handleNightAction = useCallback(() => {
    const roleDef = ROLES[myRole];
    if (!roleDef?.nightAction) return;

    const na = roleDef.nightAction;
    const targetRequired = na.targetRequired !== false;

    if (targetRequired && !nightTarget) return;
    if (nightActionSubmitted) return;

    socket?.emit('submit-night-action', {
      action: na.type,
      target: targetRequired ? nightTarget : name, // no-target actions use self
      redirectTarget: na.needsSecondTarget ? witchRedirectTarget : undefined,
    });
    setNightActionSubmitted(true);
  }, [socket, nightTarget, witchRedirectTarget, myRole, nightActionSubmitted, name]);

  const handleVote = useCallback((target: string) => {
    setSelectedVote(target);
    socket?.emit('submit-vote', { target });
  }, [socket]);

  const handleLockVote = useCallback(() => {
    socket?.emit('lock-vote');
    setIsLocked(true);
  }, [socket]);

  const handleUnlockVote = useCallback(() => {
    socket?.emit('unlock-vote');
    setIsLocked(false);
  }, [socket]);

  const handleMafiaChat = useCallback((message: string) => {
    socket?.emit('mafia-chat', { message });
  }, [socket]);

  // ── Derived state from role config ──
  const roleDef = ROLES[myRole];
  const nightAction = roleDef?.nightAction ?? null;
  const isMafia = roleDef?.alignment === 'Mafia';
  const hasNightAction = nightAction !== null;
  const isMafiaKiller = nightAction?.mafiaShared ?? false;
  const targetRequired = nightAction?.targetRequired !== false;
  const noUsesLeft = abilityUsesLeft !== null && abilityUsesLeft <= 0;

  // Build target list from role config
  const nightTargets = alivePlayers.filter(p => {
    if (!targetRequired) return false;
    if (nightAction?.selfTargetable) return true;
    return p !== name;
  });

  if (!joined && !error) {
    return (
      <div className="container" style={{ textAlign: 'center', paddingTop: 100 }}>
        <h1 className="page-title">Joining room {code}...</h1>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container" style={{ textAlign: 'center', paddingTop: 100 }}>
        <h1 className="page-title" style={{ color: 'var(--danger)' }}>Error</h1>
        <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
        <button className="btn-primary" onClick={() => window.location.href = '/'} style={{ marginTop: 20 }}>
          Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className="container">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700 }}>
            <span style={{ color: 'var(--mafia-red)' }}>Mafia</span>Bot
          </h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Room: {code}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{name}</div>
          {myRole && (
            <div style={{
              fontSize: 12,
              color: myAlignment === 'Mafia' ? 'var(--mafia-red)' :
                     myAlignment === 'Town' ? 'var(--town-blue)' :
                     'var(--independent-gold)',
            }}>
              {myRole}
            </div>
          )}
        </div>
      </div>

      {/* Phase badge */}
      {phase !== 'lobby' && (
        <div style={{ marginBottom: 16 }}>
          <span className={`phase-badge ${phase === 'night' ? 'phase-night' : 'phase-day'}`}>
            {phase === 'role_reveal' ? 'Role Reveal' :
             phase === 'night' ? 'Night' :
             phase === 'day_discuss' ? 'Day Discussion' :
             phase === 'day_vote' ? 'Day Vote' :
             phase === 'game_over' ? 'Game Over' : phase}
          </span>
        </div>
      )}

      {/* LOBBY */}
      {phase === 'lobby' && (
        <div className="card fade-in">
          <h2 style={{ fontSize: 18, marginBottom: 4 }}>Waiting for host to start...</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>
            {players.length} player{players.length !== 1 ? 's' : ''} in lobby
          </p>
          <PlayerList players={players} compact />
        </div>
      )}

      {/* ROLE REVEAL */}
      {phase === 'role_reveal' && (
        <div className="fade-in">
          <RoleCard role={myRole} />

          {/* Executioner target */}
          {executionerTarget && (
            <div className="card" style={{ marginTop: 12, borderLeft: '4px solid var(--independent-gold)' }}>
              <p style={{ fontSize: 13, color: 'var(--independent-gold)' }}>
                Your target: <strong>{executionerTarget}</strong> — get them lynched to win!
              </p>
            </div>
          )}

          {/* Mafia partners */}
          {isMafia && mafiaPartners.length > 0 && (
            <div className="card" style={{ marginTop: 12, borderLeft: '4px solid var(--mafia-red)' }}>
              <p style={{ fontSize: 13, color: 'var(--mafia-red)' }}>
                Your Mafia partner{mafiaPartners.length > 1 ? 's' : ''}: <strong>{mafiaPartners.join(', ')}</strong>
              </p>
            </div>
          )}

          <div className="card" style={{ marginTop: 12 }}>
            <h4 style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>Roles in Play</h4>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {rolePool.filter(r => r.count > 0).map(r => `${r.count} ${r.role}`).join(', ')}
            </p>
          </div>

          <div style={{ marginTop: 16 }}>
            <ReadyButton
              isReady={isReady}
              onReady={handleReadyUp}
              onUnready={handleUnready}
              readyCount={readyCount.ready}
              totalCount={readyCount.total}
            />
          </div>
        </div>
      )}

      {/* NIGHT */}
      {phase === 'night' && (
        <div className="fade-in">
          {!myAlive ? (
            <div className="card" style={{ textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: 16 }}>You are dead. Waiting for night to end...</p>
            </div>
          ) : hasNightAction && !noUsesLeft ? (
            <>
              <div className="card" style={{ marginBottom: 12 }}>
                <h3 style={{ fontSize: 16, marginBottom: 4 }}>{nightAction?.verb}</h3>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                  {nightAction?.prompt}
                </p>

                {/* Ability uses remaining */}
                {abilityUsesLeft !== null && (
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Uses remaining: <strong>{abilityUsesLeft}</strong>
                  </p>
                )}

                {nightActionSubmitted ? (
                  <p style={{ color: 'var(--success)', fontWeight: 600 }}>
                    Action submitted{nightTarget ? `: ${nightTarget}` : ''}
                    {nightAction?.needsSecondTarget && witchRedirectTarget && ` → ${witchRedirectTarget}`}
                  </p>
                ) : targetRequired ? (
                  <>
                    {/* Target selection */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                      {nightTargets.map(target => {
                        // Special label for Arsonist self-target (ignite)
                        const isIgnite = nightAction?.type === 'douse' && target === name;
                        return (
                          <button
                            key={target}
                            onClick={() => setNightTarget(target)}
                            style={{
                              padding: '10px 14px',
                              borderRadius: 'var(--radius)',
                              background: nightTarget === target
                                ? (isIgnite ? 'var(--danger)' : 'var(--accent)')
                                : 'var(--bg-secondary)',
                              color: nightTarget === target ? 'white' : 'var(--text-primary)',
                              border: nightTarget === target
                                ? `2px solid ${isIgnite ? 'var(--danger)' : 'var(--accent-hover)'}`
                                : '1px solid var(--border)',
                              textAlign: 'left',
                              fontSize: 14,
                              fontWeight: nightTarget === target ? 700 : 400,
                            }}
                          >
                            {isIgnite ? '🔥 IGNITE all doused players' : target}
                            {target === name && !isIgnite ? ' (self)' : ''}
                          </button>
                        );
                      })}
                    </div>

                    {/* Second target for redirect actions (Witch) */}
                    {nightAction?.needsSecondTarget && nightTarget && (
                      <div style={{ marginBottom: 12 }}>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                          Redirect their action to:
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {alivePlayers.filter(p => p !== nightTarget).map(target => (
                            <button
                              key={target}
                              onClick={() => setWitchRedirectTarget(target)}
                              style={{
                                padding: '8px 12px',
                                borderRadius: 'var(--radius)',
                                background: witchRedirectTarget === target ? 'var(--independent-gold)' : 'var(--bg-secondary)',
                                color: witchRedirectTarget === target ? '#1a1a25' : 'var(--text-primary)',
                                border: '1px solid var(--border)',
                                textAlign: 'left',
                                fontSize: 13,
                              }}
                            >
                              {target}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      className="btn-primary"
                      onClick={handleNightAction}
                      disabled={!nightTarget || (nightAction?.needsSecondTarget && !witchRedirectTarget)}
                      style={{ width: '100%', padding: '12px 20px', fontSize: 15 }}
                    >
                      Confirm {nightAction?.verb}
                    </button>
                  </>
                ) : (
                  /* No-target actions (Veteran alert, Survivor vest) */
                  <button
                    className="btn-primary"
                    onClick={handleNightAction}
                    style={{ width: '100%', padding: '12px 20px', fontSize: 15 }}
                  >
                    Confirm {nightAction?.verb}
                  </button>
                )}
              </div>

              {/* Mafia vote status (for mafia killers) */}
              {isMafiaKiller && Object.keys(mafiaVotes).length > 0 && (
                <div className="card" style={{ marginBottom: 12 }}>
                  <h4 style={{ fontSize: 12, color: 'var(--mafia-red)', marginBottom: 6, textTransform: 'uppercase' }}>Mafia Votes</h4>
                  {Object.entries(mafiaVotes).map(([voter, target]) => (
                    <div key={voter} style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      {voter} voted for {target}
                    </div>
                  ))}
                </div>
              )}

              {/* Mafia Chat (for all mafia members) */}
              {isMafia && (
                <MafiaChat messages={mafiaChat} onSend={handleMafiaChat} myName={name} />
              )}
            </>
          ) : noUsesLeft ? (
            <div className="card" style={{ textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: 16 }}>
                No ability uses remaining. Waiting for night to end...
              </p>
              {isMafia && (
                <MafiaChat messages={mafiaChat} onSend={handleMafiaChat} myName={name} />
              )}
            </div>
          ) : (
            <div className="card" style={{ textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: 16 }}>
                Night time. Waiting for actions to resolve...
              </p>
            </div>
          )}
        </div>
      )}

      {/* DAY DISCUSSION */}
      {phase === 'day_discuss' && (
        <div className="fade-in">
          {/* Death announcements */}
          {deaths.length > 0 && (
            <div className="card" style={{ marginBottom: 12, borderLeft: '4px solid var(--danger)' }}>
              <h4 style={{ fontSize: 13, color: 'var(--danger)', marginBottom: 4 }}>Last Night</h4>
              {deaths.map(d => (
                <p key={d} style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                  {d} was killed.
                </p>
              ))}
            </div>
          )}

          {/* Investigation result */}
          {investigationResult && (
            <div className="card" style={{ marginBottom: 12, borderLeft: '4px solid var(--town-blue)' }}>
              <h4 style={{ fontSize: 13, color: 'var(--town-blue)', marginBottom: 4 }}>Investigation Result</h4>
              <p style={{ fontSize: 14 }}>
                {investigationResult.player} is <strong>{investigationResult.result}</strong>
              </p>
            </div>
          )}

          {/* Tracker result */}
          {trackResult && (
            <div className="card" style={{ marginBottom: 12, borderLeft: '4px solid var(--town-blue)' }}>
              <h4 style={{ fontSize: 13, color: 'var(--town-blue)', marginBottom: 4 }}>Tracking Result</h4>
              <p style={{ fontSize: 14 }}>
                {trackResult.target} visited <strong>{trackResult.visited || 'no one'}</strong>
              </p>
            </div>
          )}

          {/* Lookout result */}
          {lookoutResult && (
            <div className="card" style={{ marginBottom: 12, borderLeft: '4px solid var(--town-blue)' }}>
              <h4 style={{ fontSize: 13, color: 'var(--town-blue)', marginBottom: 4 }}>Lookout Result</h4>
              <p style={{ fontSize: 14 }}>
                {lookoutResult.visitors.length > 0
                  ? <>{lookoutResult.target} was visited by <strong>{lookoutResult.visitors.join(', ')}</strong></>
                  : <>Nobody visited {lookoutResult.target}</>
                }
              </p>
            </div>
          )}

          <NarrationDisplay narrations={narrations} />

          <div style={{ marginTop: 16 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8, textAlign: 'center' }}>
              Discuss with other players, then ready up for voting
            </p>
            {myAlive ? (
              <ReadyButton
                isReady={isReady}
                onReady={handleReadyUp}
                onUnready={handleUnready}
                readyCount={readyCount.ready}
                totalCount={readyCount.total}
                label="Ready for Vote"
              />
            ) : (
              <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                You are dead. Observing...
              </p>
            )}
          </div>
        </div>
      )}

      {/* DAY VOTE */}
      {phase === 'day_vote' && (
        <div className="fade-in">
          {lynchedPlayer && (
            <div className="card" style={{ marginBottom: 12, borderLeft: '4px solid var(--danger)' }}>
              <p style={{ fontSize: 14 }}>
                <strong>{lynchedPlayer.name}</strong> was lynched. They were a <strong>{lynchedPlayer.role}</strong>.
              </p>
            </div>
          )}

          {myAlive ? (
            <>
              <div className="card" style={{ marginBottom: 12 }}>
                <h3 className="section-title">Cast Your Vote</h3>
                <VotePanel
                  alivePlayers={alivePlayers}
                  myName={name}
                  selectedTarget={selectedVote}
                  isLocked={isLocked}
                  votes={voteStatus.votes}
                  onVote={handleVote}
                  onLock={handleLockVote}
                  onUnlock={handleUnlockVote}
                />
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
                Locked: {voteStatus.locked}/{voteStatus.total}
              </p>
            </>
          ) : (
            <div className="card" style={{ textAlign: 'center' }}>
              <p style={{ color: 'var(--text-muted)' }}>You are dead. Observing the vote...</p>
              <div style={{ marginTop: 12 }}>
                {Object.entries(voteStatus.votes).map(([voter, target]) => (
                  <div key={voter} style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {voter} voted for {target}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* GAME OVER */}
      {phase === 'game_over' && gameOverData && (
        <div className="fade-in" style={{ textAlign: 'center' }}>
          <div className="card" style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 28, marginBottom: 4 }}>{gameOverData.winner} Wins!</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>Final Role Reveal</p>
            <div style={{ display: 'grid', gap: 6 }}>
              {gameOverData.roles.map(p => (
                <div key={p.name} style={{
                  display: 'flex', justifyContent: 'space-between',
                  padding: '10px 14px', borderRadius: 'var(--radius)',
                  background: 'var(--bg-secondary)',
                  opacity: p.alive ? 1 : 0.5,
                  borderLeft: `3px solid ${
                    ROLES[p.role]?.alignment === 'Mafia' ? 'var(--mafia-red)' :
                    ROLES[p.role]?.alignment === 'Town' ? 'var(--town-blue)' :
                    'var(--independent-gold)'
                  }`,
                }}>
                  <span style={{ fontWeight: p.name === name ? 700 : 400 }}>
                    {p.name} {p.name === name ? '(you)' : ''}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {p.role} {p.alive ? '' : '(dead)'}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <NarrationDisplay narrations={narrations} />
          <button className="btn-primary" onClick={() => window.location.href = '/'} style={{ marginTop: 16, padding: '14px 24px' }}>
            Back to Home
          </button>
        </div>
      )}
    </div>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="container" style={{ textAlign: 'center', paddingTop: 100 }}>Loading...</div>}>
      <PlayPageInner />
    </Suspense>
  );
}

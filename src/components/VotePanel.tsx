'use client';

interface VotePanelProps {
  alivePlayers: string[];
  myName: string;
  selectedTarget: string | null;
  isLocked: boolean;
  votes: Record<string, string>;
  onVote: (target: string) => void;
  onLock: () => void;
  onUnlock: () => void;
}

export default function VotePanel({
  alivePlayers, myName, selectedTarget, isLocked,
  votes, onVote, onLock, onUnlock,
}: VotePanelProps) {
  const targets = [...alivePlayers.filter(n => n !== myName), 'skip'];

  function voteCountFor(target: string) {
    return Object.values(votes).filter(v => v === target).length;
  }

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
        {targets.map(target => {
          const isSelected = selectedTarget === target;
          const count = voteCountFor(target);
          return (
            <button
              key={target}
              disabled={isLocked}
              onClick={() => onVote(target)}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '10px 14px',
                borderRadius: 'var(--radius)',
                background: isSelected ? 'var(--accent)' : 'var(--bg-secondary)',
                color: isSelected ? 'white' : 'var(--text-primary)',
                border: isSelected ? '2px solid var(--accent-hover)' : '1px solid var(--border)',
                cursor: isLocked ? 'not-allowed' : 'pointer',
                fontSize: 14,
                fontWeight: isSelected ? 700 : 400,
              }}
            >
              <span>{target === 'skip' ? 'Skip (No Lynch)' : target}</span>
              {count > 0 && (
                <span style={{
                  background: isSelected ? 'rgba(255,255,255,0.2)' : 'var(--bg-hover)',
                  padding: '2px 8px', borderRadius: 12, fontSize: 12,
                }}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <button
        className={isLocked ? 'btn-danger' : 'btn-success'}
        onClick={isLocked ? onUnlock : onLock}
        disabled={!selectedTarget}
        style={{ width: '100%', padding: '12px 20px', fontSize: 15 }}
      >
        {isLocked ? 'Unlock Vote' : 'Lock In Vote'}
      </button>
    </div>
  );
}

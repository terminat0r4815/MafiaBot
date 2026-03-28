'use client';

interface Player {
  name: string;
  connected?: boolean;
  alive?: boolean;
  role?: string;
}

interface PlayerListProps {
  players: Player[];
  showRoles?: boolean;
  showAliveStatus?: boolean;
  compact?: boolean;
}

export default function PlayerList({ players, showRoles, showAliveStatus, compact }: PlayerListProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 4 : 6 }}>
      {players.map((p) => (
        <div key={p.name} style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: compact ? '4px 8px' : '8px 12px',
          borderRadius: 'var(--radius)',
          background: 'var(--bg-secondary)',
          opacity: (showAliveStatus && p.alive === false) ? 0.4 : 1,
          textDecoration: (showAliveStatus && p.alive === false) ? 'line-through' : 'none',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              width: 8, height: 8, borderRadius: '50%',
              background: p.connected === false ? 'var(--text-muted)' : 'var(--success)',
            }} />
            <span style={{ fontSize: compact ? 13 : 14, fontWeight: 500 }}>{p.name}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {showAliveStatus && p.alive === false && (
              <span style={{ fontSize: 11, color: 'var(--danger)', fontWeight: 600 }}>DEAD</span>
            )}
            {showRoles && p.role && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.role}</span>
            )}
          </div>
        </div>
      ))}
      {players.length === 0 && (
        <p style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 12 }}>
          No players yet
        </p>
      )}
    </div>
  );
}

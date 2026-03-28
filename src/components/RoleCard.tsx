'use client';

import { ROLES } from '@/lib/roles';

interface RoleCardProps {
  role: string;
  showAbility?: boolean;
}

export default function RoleCard({ role, showAbility = true }: RoleCardProps) {
  const def = ROLES[role];
  if (!def) return null;

  const alignmentColor =
    def.alignment === 'Mafia' ? 'var(--mafia-red)' :
    def.alignment === 'Town' ? 'var(--town-blue)' :
    'var(--independent-gold)';

  return (
    <div className="card fade-in" style={{
      borderLeft: `4px solid ${alignmentColor}`,
      marginBottom: 8,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h3 style={{ fontSize: 20, fontWeight: 700 }}>{def.name}</h3>
        <span style={{
          color: alignmentColor,
          fontSize: 12,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: 1,
        }}>
          {def.alignment}
        </span>
      </div>
      {showAbility && (
        <>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 6 }}>
            {def.description}
          </p>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            <strong>Ability:</strong> {def.ability}
          </p>
        </>
      )}
    </div>
  );
}

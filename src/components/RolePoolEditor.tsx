'use client';

import { RolePoolEntry } from '@/lib/types';
import { ALL_ROLES, ROLES } from '@/lib/roles';

interface RolePoolEditorProps {
  rolePool: RolePoolEntry[];
  playerCount: number;
  onChange: (pool: RolePoolEntry[]) => void;
  disabled?: boolean;
}

export default function RolePoolEditor({ rolePool, playerCount, onChange, disabled }: RolePoolEditorProps) {
  const total = rolePool.reduce((s, r) => s + r.count, 0);
  const isValid = total === playerCount;

  function getCount(role: string) {
    return rolePool.find(r => r.role === role)?.count || 0;
  }

  function setCount(role: string, count: number) {
    if (count < 0) return;
    const existing = rolePool.find(r => r.role === role);
    let newPool: RolePoolEntry[];
    if (existing) {
      newPool = count === 0
        ? rolePool.filter(r => r.role !== role)
        : rolePool.map(r => r.role === role ? { ...r, count } : r);
    } else {
      newPool = [...rolePool, { role, count }];
    }
    onChange(newPool);
  }

  const alignmentColor = (role: string) => {
    const def = ROLES[role];
    if (!def) return 'var(--text-primary)';
    if (def.alignment === 'Mafia') return 'var(--mafia-red)';
    if (def.alignment === 'Town') return 'var(--town-blue)';
    return 'var(--independent-gold)';
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          Roles: <strong style={{ color: isValid ? 'var(--success)' : 'var(--danger)' }}>
            {total}/{playerCount}
          </strong>
        </span>
        {!isValid && (
          <span style={{ fontSize: 12, color: 'var(--danger)' }}>
            Must equal player count
          </span>
        )}
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        {ALL_ROLES.map(role => {
          const count = getCount(role);
          const def = ROLES[role];
          return (
            <div key={role} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '6px 10px', borderRadius: 'var(--radius)',
              background: count > 0 ? 'var(--bg-hover)' : 'transparent',
              border: `1px solid ${count > 0 ? 'var(--border-light)' : 'transparent'}`,
            }}>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 14, fontWeight: count > 0 ? 600 : 400 }}>{role}</span>
                <span style={{ fontSize: 11, color: alignmentColor(role), marginLeft: 8 }}>
                  {def?.alignment}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  className="btn-outline"
                  disabled={disabled || count === 0}
                  onClick={() => setCount(role, count - 1)}
                  style={{ padding: '2px 10px', fontSize: 16, lineHeight: 1 }}
                >
                  -
                </button>
                <span style={{ width: 24, textAlign: 'center', fontWeight: 700 }}>{count}</span>
                <button
                  className="btn-outline"
                  disabled={disabled}
                  onClick={() => setCount(role, count + 1)}
                  style={{ padding: '2px 10px', fontSize: 16, lineHeight: 1 }}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

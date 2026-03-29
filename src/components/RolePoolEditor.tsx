'use client';

import { RolePoolEntry } from '@/lib/types';
import { ROLES, TOWN_ROLES, MAFIA_ROLES, INDEPENDENT_ROLES } from '@/lib/roles';

interface RolePoolEditorProps {
  rolePool: RolePoolEntry[];
  playerCount: number;
  onChange: (pool: RolePoolEntry[]) => void;
  disabled?: boolean;
}

const SECTIONS = [
  { label: 'Town', roles: TOWN_ROLES, color: 'var(--town-blue)' },
  { label: 'Mafia', roles: MAFIA_ROLES, color: 'var(--mafia-red)' },
  { label: 'Independent', roles: INDEPENDENT_ROLES, color: 'var(--independent-gold)' },
];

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

      {SECTIONS.map(section => (
        <div key={section.label} style={{ marginBottom: 12 }}>
          <div style={{
            fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
            letterSpacing: 1, color: section.color, marginBottom: 4, paddingLeft: 4,
          }}>
            {section.label}
          </div>
          <div style={{ display: 'grid', gap: 4 }}>
            {section.roles.map(role => {
              const count = getCount(role);
              const def = ROLES[role];
              return (
                <div key={role} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '5px 10px', borderRadius: 'var(--radius)',
                  background: count > 0 ? 'var(--bg-hover)' : 'transparent',
                  border: `1px solid ${count > 0 ? 'var(--border-light)' : 'transparent'}`,
                }}>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 13, fontWeight: count > 0 ? 600 : 400 }}>{role}</span>
                    {def?.unique && (
                      <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 6 }}>unique</span>
                    )}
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
                      disabled={disabled || (def?.unique && count >= 1)}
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
      ))}
    </div>
  );
}

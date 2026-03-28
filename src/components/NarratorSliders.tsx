'use client';

import { NarratorConfig } from '@/lib/types';

interface NarratorSlidersProps {
  config: NarratorConfig;
  onChange: (config: NarratorConfig) => void;
  disabled?: boolean;
}

const sliders: { key: keyof Omit<NarratorConfig, 'customNote'>; label: string; leftLabel: string; rightLabel: string }[] = [
  { key: 'drama', label: 'Drama', leftLabel: 'Dry', rightLabel: 'Theatrical' },
  { key: 'humor', label: 'Humor', leftLabel: 'Serious', rightLabel: 'Comedic' },
  { key: 'verbosity', label: 'Verbosity', leftLabel: 'Brief', rightLabel: 'Detailed' },
  { key: 'violence', label: 'Violence', leftLabel: 'Family-friendly', rightLabel: 'Gritty noir' },
];

export default function NarratorSliders({ config, onChange, disabled }: NarratorSlidersProps) {
  return (
    <div>
      {sliders.map(s => (
        <div key={s.key} style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>{s.label}</label>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{config[s.key]}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={config[s.key]}
            disabled={disabled}
            onChange={(e) => onChange({ ...config, [s.key]: Number(e.target.value) })}
            style={{
              width: '100%',
              accentColor: 'var(--accent)',
              background: 'var(--bg-secondary)',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.leftLabel}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.rightLabel}</span>
          </div>
        </div>
      ))}
      <div>
        <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
          Custom Instructions
        </label>
        <textarea
          placeholder='e.g. "Set in a 1920s speakeasy" or "Everyone is a cat"'
          value={config.customNote}
          disabled={disabled}
          onChange={(e) => onChange({ ...config, customNote: e.target.value })}
          rows={2}
          style={{ resize: 'vertical' }}
        />
      </div>
    </div>
  );
}

'use client';

interface ReadyButtonProps {
  isReady: boolean;
  onReady: () => void;
  onUnready: () => void;
  readyCount?: number;
  totalCount?: number;
  label?: string;
}

export default function ReadyButton({ isReady, onReady, onUnready, readyCount, totalCount, label }: ReadyButtonProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <button
        className={isReady ? 'btn-outline' : 'btn-success'}
        onClick={isReady ? onUnready : onReady}
        style={{ padding: '12px 24px', fontSize: 15, flex: 1 }}
      >
        {isReady ? 'Cancel Ready' : (label || 'Ready')}
      </button>
      {readyCount !== undefined && totalCount !== undefined && (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
          {readyCount}/{totalCount}
        </span>
      )}
    </div>
  );
}

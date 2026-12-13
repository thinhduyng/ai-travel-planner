import { useEffect, useState } from 'react';
import { IconCheckCircle, IconClock } from './Icons';
import { DesktopHeader, PrivacyNote, TileStrip } from './Layout';
import { useI18n } from '../i18n';

interface AgentWorkingProps {
  mode: 'candidates' | 'schedule';
  placeCount?: number;
}

export function AgentWorking({ mode, placeCount = 8 }: AgentWorkingProps) {
  const { t } = useI18n();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const secs = Math.min(90, Math.floor((Date.now() - start) / 1000));
      setElapsed(secs);
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  const steps =
    mode === 'candidates'
      ? [t.waitCandStep1, t.waitCandStep2, t.waitCandStep3, t.waitCandStep4]
      : [t.waitStep1, t.waitStep2, t.waitStep3, t.waitStep4];

  const activeIdx = Math.min(steps.length - 1, Math.floor(elapsed / 8));
  const pct = Math.max(4, Math.min(100, Math.round((elapsed / 90) * 100)));

  const renderContent = () => (
    <>
      <PrivacyNote text={t.privateDraftBadge} />
      <h1 className="h1" style={{ marginTop: 10 }}>
        {mode === 'candidates'
          ? t.waitingCandidatesTitle
          : t.waitingScheduleTitle(placeCount)}
      </h1>
      <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
        {t.waitingSubtitle}
      </p>

      <div
        role="progressbar"
        aria-label={t.elapsedAria}
        aria-valuemin={0}
        aria-valuemax={90}
        aria-valuenow={elapsed}
        style={{
          marginTop: 22,
          height: 6,
          borderRadius: 3,
          background: '#F1EADB',
          overflow: 'hidden',
        }}
      >
        <span
          style={{
            display: 'block',
            width: `${pct}%`,
            height: '100%',
            background: 'var(--green)',
            transition: 'width 0.4s ease',
          }}
        />
      </div>
      <div
        className="tabular"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 6,
          fontSize: 12,
          color: 'var(--text-muted)',
        }}
      >
        <span>{t.elapsedSeconds(elapsed)}</span>
        <span>{t.max90Seconds}</span>
      </div>

      <ul
        aria-label={t.waitingProgressAria}
        style={{ listStyle: 'none', margin: '22px 0 0', padding: 0 }}
      >
        {steps.map((label, idx) => {
          const done = idx < activeIdx;
          const current = idx === activeIdx;
          return (
            <li
              key={label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                minHeight: 40,
                fontSize: 15,
                fontWeight: current ? 600 : 400,
                color: done || current ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {done ? (
                <IconCheckCircle size={20} style={{ color: 'var(--green)' }} />
              ) : (
                <IconClock
                  size={20}
                  style={{ color: current ? 'var(--green)' : '#CDBFA3' }}
                />
              )}
              <span>{label}</span>
            </li>
          );
        })}
      </ul>
    </>
  );

  return (
    <div className="app-shell">
      <div className="desktop-only">
        <TileStrip />
        <DesktopHeader activeTab="groups" />
        <main style={{ maxWidth: 620, margin: '48px auto', padding: '0 24px' }}>
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--line-card)',
              borderRadius: 20,
              overflow: 'hidden',
            }}
          >
            <div className="tile-band" aria-hidden="true" style={{ height: 96 }} />
            <div style={{ padding: '28px 32px 32px' }}>{renderContent()}</div>
          </div>
        </main>
      </div>

      <div className="mobile-only">
        <div className="tile-band" aria-hidden="true" style={{ height: 120 }} />
        <main className="page-narrow" style={{ padding: '24px 20px 40px' }}>
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

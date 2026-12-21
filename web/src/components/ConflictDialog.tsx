import { SheetDialog } from './Layout';
import { useI18n } from '../i18n';

export interface ConflictInfo {
  attemptedSummary: string;
  currentVersion: number;
  latestVersion?: number;
}

interface ConflictDialogProps {
  conflict: ConflictInfo | null;
  loadingLatest: boolean;
  onUseLatest: () => void;
  onClose: () => void;
}

export function ConflictDialog({
  conflict,
  loadingLatest,
  onUseLatest,
  onClose,
}: ConflictDialogProps) {
  const { t } = useI18n();
  return (
    <SheetDialog open={Boolean(conflict)} onClose={onClose} titleId="conflict-dialog-title">
      {conflict && (
        <>
          <h2
            id="conflict-dialog-title"
            className="font-display"
            style={{ margin: 0, fontSize: 24, lineHeight: 1.25 }}
          >
            {t.conflictTitle}
          </h2>
          <p
            style={{
              margin: '10px 0 0',
              fontSize: 15,
              lineHeight: 1.5,
              color: 'var(--text-muted)',
            }}
          >
            {t.conflictDesc}
          </p>
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              {t.unsavedChangesLabel}
            </p>
            <p style={{ margin: '6px 0 0', fontSize: 15 }}>{conflict.attemptedSummary}</p>
            <p
              className="tabular"
              style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-muted)' }}
            >
              {t.versionCompare(conflict.currentVersion, conflict.latestVersion)}
            </p>
          </div>
          <div className="mobile-only">
            <div style={{ marginTop: 20 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={loadingLatest}
                onClick={onUseLatest}
              >
                {t.useLatestVersion}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                width: '100%',
                marginTop: 6,
                minHeight: 46,
                border: 0,
                background: 'transparent',
                color: 'var(--text)',
                fontSize: 15,
                fontWeight: 600,
              }}
            >
              {t.close}
            </button>
          </div>

          <div
            className="desktop-only-flex"
            style={{ gap: 10, justifyContent: 'flex-end', marginTop: 26 }}
          >
            <button
              type="button"
              className="btn-outline"
              style={{ width: 'auto', minHeight: 46, padding: '0 18px' }}
              onClick={onClose}
            >
              {t.close}
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ width: 'auto', padding: '0 24px' }}
              disabled={loadingLatest}
              onClick={onUseLatest}
            >
              {t.useLatestVersion}
            </button>
          </div>
        </>
      )}
    </SheetDialog>
  );
}

import { FormSheet } from '@/components/Sheet';
import { fmtDate } from '@/games/format';
import { type Achievement, badgeImage, badgeThumb, type Trophy } from './api';

/**
 * One badge up close (D144): the large artwork, what it is, how it is earned, and for a badge the
 * player holds, when it was earned and how many times. A badge not earned yet is shown in grey.
 */
export function BadgeSheet({
  badge,
  playerName,
  onClose,
}: {
  /** The badge to show; null closes the sheet. */
  badge: { achievement: Achievement; trophy: Trophy | null } | null;
  playerName: string;
  onClose: () => void;
}) {
  const a = badge?.achievement;
  const t = badge?.trophy ?? null;
  return (
    <FormSheet open={!!badge} onClose={onClose} label={a?.name ?? 'Badge'} cancel="Done">
      {a && (
        <div className="badgedetail">
          <img
            // the art changes with the badge: a fresh element never shows the last badge while loading
            key={a.key}
            className={t ? undefined : 'unearned'}
            src={badgeImage(a)}
            // offline, or before the large image has been fetched once: the thumbnail is cached
            onError={(e) => {
              if (!e.currentTarget.src.endsWith(badgeThumb(a))) e.currentTarget.src = badgeThumb(a);
            }}
            alt=""
            width={512}
            height={512}
          />
          <h3>{a.name}</h3>
          <p className="what">{a.description}</p>
          <dl>
            <dt>How it’s earned</dt>
            <dd>{a.qualification}</dd>
            {t ? (
              <>
                <dt>{t.times > 1 ? 'Last earned' : 'Earned'}</dt>
                <dd>{fmtDate(t.lastEarnedOn, true)}</dd>
                {t.times > 1 && (
                  <>
                    <dt>First earned</dt>
                    <dd>{fmtDate(t.firstEarnedOn, true)}</dd>
                  </>
                )}
                {a.repeatable && (
                  <>
                    <dt>Times earned</dt>
                    <dd>{t.times}</dd>
                  </>
                )}
              </>
            ) : (
              <>
                <dt>Earned</dt>
                <dd>{playerName} hasn’t earned this one yet.</dd>
              </>
            )}
          </dl>
        </div>
      )}
    </FormSheet>
  );
}

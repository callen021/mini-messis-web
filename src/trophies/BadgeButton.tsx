import { cn } from '@/lib/cn';
import { type Achievement, badgeThumb, type Trophy } from './api';

/**
 * A badge as a button: the 128px artwork, a small count when it was earned more than once, and
 * its name underneath when `named`. Grey when the player has not earned it.
 */
export function BadgeButton({
  achievement,
  trophy,
  named = false,
  onOpen,
}: {
  achievement: Achievement;
  trophy: Trophy | null;
  named?: boolean;
  onOpen: () => void;
}) {
  const times = trophy?.times ?? 0;
  const label = !trophy
    ? `${achievement.name}, not earned yet`
    : times > 1
      ? `${achievement.name}, earned ${times} times`
      : achievement.name;
  return (
    <button
      type="button"
      className={cn('badgebtn', !trophy && 'unearned')}
      aria-label={label}
      onClick={onOpen}
    >
      <span className="art">
        <img src={badgeThumb(achievement)} alt="" width={128} height={128} loading="lazy" />
        {times > 1 && (
          <span className="times" aria-hidden="true">
            ×{times}
          </span>
        )}
      </span>
      {named && <span className="name">{achievement.name}</span>}
    </button>
  );
}

import { usePlayerStore } from '@/stores/playerStore';
import { ActionSheet } from './ActionSheet';

interface SleepTimerSheetProps {
  open: boolean;
  onClose: () => void;
}

const PRESETS = [15, 30, 45, 60];

export function SleepTimerSheet({ open, onClose }: SleepTimerSheetProps) {
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const sleepTimer = usePlayerStore((s) => s.sleepTimer);

  const items = [
    ...PRESETS.map((minutes) => ({
      key: `${minutes}`,
      label: `${minutes} minutes`,
      onSelect: () => setSleepTimer('duration', minutes),
    })),
    {
      key: 'end-of-track',
      label: 'End of current song',
      onSelect: () => setSleepTimer('endOfTrack'),
    },
    ...(sleepTimer.mode !== 'off'
      ? [{ key: 'off', label: 'Turn off sleep timer', destructive: true, onSelect: () => setSleepTimer('off') }]
      : []),
  ];

  return (
    <ActionSheet
      open={open}
      title="Sleep Timer"
      subtitle={
        sleepTimer.mode === 'duration' && sleepTimer.remainingMs != null
          ? `${Math.ceil(sleepTimer.remainingMs / 60000)} minutes remaining`
          : sleepTimer.mode === 'endOfTrack'
            ? 'Pausing at the end of this song'
            : undefined
      }
      items={items}
      onClose={onClose}
    />
  );
}

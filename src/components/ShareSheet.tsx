import { useEffect, useRef, useState } from 'react';
import { useModalOpenClass } from '@/hooks/useModalOpenClass';
import { useToast } from './Toast';
import { ShareIcon, SaveIcon, CopyIcon, BadgeCheckIcon } from './icons';
import {
  renderShareCards,
  revokeShareCards,
  shareCards,
  saveCards,
  saveTrackAudio,
  buildShareText,
  SHARE_BRAND_NAME,
  SHARE_BRAND_CONTACT,
  type ShareCard,
} from '@/services/share/shareCard';
import type { Track } from '@/types/models';
import { pluralize } from '@/utils/format';
import './ActionSheet.css';
import './ShareSheet.css';

interface ShareSheetProps {
  /** Empty array (or null) keeps the sheet closed. */
  tracks: Track[] | null;
  onClose: () => void;
}

const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

export function ShareSheet({ tracks, onClose }: ShareSheetProps) {
  const open = !!tracks && tracks.length > 0;
  const { showToast } = useToast();
  const [cards, setCards] = useState<ShareCard[]>([]);
  const [status, setStatus] = useState<'idle' | 'preparing' | 'ready' | 'error'>('idle');
  const [busy, setBusy] = useState(false);
  const cardsRef = useRef<ShareCard[]>([]);
  useModalOpenClass(open);

  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  useEffect(() => {
    if (!open || !tracks) return;
    let cancelled = false;
    setStatus('preparing');
    setCards([]);
    renderShareCards(tracks)
      .then((rendered) => {
        if (cancelled) {
          revokeShareCards(rendered);
          return;
        }
        setCards(rendered);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tracks?.map((t) => t.id).join(',')]);

  // Release the object URLs whenever the sheet fully closes (not just on
  // unmount) — it stays mounted across opens/closes so its own state can
  // reset cleanly between selections.
  useEffect(() => {
    if (!open) {
      revokeShareCards(cardsRef.current);
      setCards([]);
      setStatus('idle');
    }
  }, [open]);

  if (!open || !tracks) return null;

  const count = tracks.length;
  const heading = count === 1 ? tracks[0].title || tracks[0].fileName : `${pluralize(count, 'Song')}`;
  const subheading = count === 1 ? tracks[0].artist || 'Unknown Artist' : 'Song files, art & details included';

  const handleShare = async () => {
    if (busy || status !== 'ready') return;
    setBusy(true);
    try {
      const result = await shareCards(cards, tracks);
      if (result === 'shared') {
        showToast('Shared', { variant: 'success' });
        onClose();
      } else if (result === 'cancelled') {
        // Person backed out of the native share sheet — leave this sheet
        // open so they can pick a different action instead of losing it.
      } else {
        saveCards(cards);
        await saveTrackAudio(tracks);
        showToast('Your device can\u2019t share directly \u2014 saved song(s) and image(s) instead', { variant: 'default' });
        onClose();
      }
    } catch {
      showToast("Couldn't share right now. Try again.", { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (busy || status !== 'ready') return;
    setBusy(true);
    try {
      saveCards(cards);
      await saveTrackAudio(tracks);
      showToast(`Saved ${pluralize(count, 'song')} and ${pluralize(cards.length, 'image')} to your device`, {
        variant: 'success',
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyDetails = async () => {
    if (busy) return;
    try {
      await navigator.clipboard.writeText(buildShareText(tracks));
      showToast('Song details copied', { variant: 'success' });
    } catch {
      showToast("Couldn't copy \u2014 clipboard unavailable", { variant: 'error' });
    }
  };

  return (
    <div className="dialog-scrim action-sheet-scrim" onClick={onClose} role="presentation">
      <div
        className="action-sheet share-sheet"
        role="dialog"
        aria-label="Share"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="action-sheet__handle" aria-hidden="true" />
        <div className="action-sheet__header">
          <p className="action-sheet__title font-display">{heading}</p>
          <p className="action-sheet__subtitle text-secondary">{subheading}</p>
        </div>

        <div className="share-sheet__preview">
          {status === 'preparing' && (
            <div className="share-sheet__preview-status text-secondary">Preparing your song card…</div>
          )}
          {status === 'error' && (
            <div className="share-sheet__preview-status text-secondary">Couldn't generate a preview — you can still share.</div>
          )}
          {status === 'ready' && (
            <div className="share-sheet__strip scroll-area">
              {cards.map((card) => (
                <div className="share-sheet__card" key={card.track.id}>
                  <img src={card.url} alt="" />
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="share-sheet__note text-tertiary">
          <BadgeCheckIcon size={14} />
          Sends the song file itself, plus artwork, details, and the {SHARE_BRAND_NAME} signature
        </p>

        <div className="action-sheet__items">
          <button
            className="action-sheet__item share-sheet__primary"
            onClick={handleShare}
            disabled={busy || status === 'preparing'}
          >
            <span className="action-sheet__icon">
              <ShareIcon size={18} />
            </span>
            {canNativeShare ? 'Share to Apps' : 'Share'}
          </button>
          <button className="action-sheet__item" onClick={handleSave} disabled={busy || status === 'preparing'}>
            <span className="action-sheet__icon">
              <SaveIcon size={18} />
            </span>
            Save {pluralize(count, 'Song')} to Device
          </button>
          <button className="action-sheet__item" onClick={handleCopyDetails} disabled={busy}>
            <span className="action-sheet__icon">
              <CopyIcon size={18} />
            </span>
            Copy Song Details
          </button>
        </div>

        <p className="share-sheet__contact text-tertiary">{SHARE_BRAND_CONTACT}</p>

        <button className="action-sheet__cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

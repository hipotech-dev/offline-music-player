import { useEffect, useState } from 'react';
import { getStorageEstimate, formatBytes, isStorageLow, type StorageEstimateInfo } from '@/services/storage/quota';
import './StorageIndicator.css';

export function StorageIndicator() {
  const [estimate, setEstimate] = useState<StorageEstimateInfo | null>(null);

  useEffect(() => {
    getStorageEstimate().then(setEstimate);
  }, []);

  if (!estimate) return null;

  if (!estimate.supported) {
    return (
      <div className="storage-indicator">
        <p className="storage-indicator__label text-secondary">Storage usage isn&rsquo;t available on this browser.</p>
      </div>
    );
  }

  const ratio =
    estimate.usageBytes != null && estimate.quotaBytes ? Math.min(1, estimate.usageBytes / estimate.quotaBytes) : 0;
  const low = isStorageLow(estimate);

  return (
    <div className="storage-indicator">
      <div className="storage-indicator__bar">
        <div
          className={`storage-indicator__fill ${low ? 'storage-indicator__fill--low' : ''}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <p className="storage-indicator__label text-secondary">
        {formatBytes(estimate.usageBytes)} used of {formatBytes(estimate.quotaBytes)} available
      </p>
      {low && (
        <p className="storage-indicator__warning">
          Storage is running low. Consider removing songs you don&rsquo;t need.
        </p>
      )}
      {estimate.persisted === false && (
        <p className="storage-indicator__note text-tertiary">
          Your browser hasn&rsquo;t granted persistent storage — it may clear space under pressure. This is normal
          and doesn&rsquo;t mean your music is gone unless you delete it yourself.
        </p>
      )}
    </div>
  );
}

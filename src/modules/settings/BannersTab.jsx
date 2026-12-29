import React, { useState } from 'react';
import { Plus, Save, ChevronUp, ChevronDown, Trash2 } from 'lucide-react';
import { Button, Field, ConfirmDialog, inputClass } from '../../design-system/primitives.jsx';

function isBannerEmpty(b) {
  return (
    !String(b?.titleEn || '').trim() &&
    !String(b?.titleUr || '').trim() &&
    !String(b?.textEn || '').trim() &&
    !String(b?.textUr || '').trim()
  );
}

export default function BannersTab({
  banners,
  setBanners,
  onSaveBanners,
  isSaving = false,
  setIsDirty,
  showToast,
  t
}) {
  const [deleteIdx, setDeleteIdx] = useState(null);

  const updateBanners = updater => {
    setIsDirty?.(true);
    setBanners(updater);
  };

  const moveBanner = (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    updateBanners(prev => {
      const next = prev.slice();
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const hasEmptyBanner = (banners || []).some(isBannerEmpty);

  const handleSave = () => {
    if (hasEmptyBanner) {
      showToast?.(t('actionFailed'), 'error');
      return;
    }
    onSaveBanners();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
          {t('bannersTitle')}
        </h2>
        <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
          <Button
            size="sm"
            variant="secondary"
            title={t('addBanner')}
            aria-label={t('addBanner')}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
            onClick={() =>
              updateBanners(prev => [
                ...prev,
                {
                  id: `banner_${Date.now()}`,
                  tagEn: 'Health Tip',
                  tagUr: 'صحت کا مشورہ',
                  titleEn: '',
                  titleUr: '',
                  textEn: '',
                  textUr: ''
                }
              ])
            }
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t('addBanner')}</span>
          </Button>
          <Button
            size="sm"
            title={t('publishPublicSite')}
            aria-label={t('publishPublicSite')}
            className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
            onClick={handleSave}
            loading={isSaving}
            disabled={hasEmptyBanner}
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">{isSaving ? t('saving') : t('publishPublicSite')}</span>
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {banners.map((b, idx) => (
          <div
            key={b.id || idx}
            className="p-4 rounded-xl border border-[var(--border-hairline)] space-y-3 bg-slate-50/50 dark:bg-slate-900/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold brand-text">#{idx + 1}</span>
              <div className="flex items-center gap-1 flex-nowrap shrink-0">
                {banners.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveBanner(idx, -1)}
                      aria-label={t('moveUp')}
                      title={t('moveUp')}
                      className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === banners.length - 1}
                      onClick={() => moveBanner(idx, 1)}
                      aria-label={t('moveDown')}
                      title={t('moveDown')}
                      className="touch-target min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteIdx(idx)}
                      title={t('deleteBanner')}
                      aria-label={t('deleteBanner')}
                      className="touch-target min-w-[44px] min-h-[44px] px-0 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="hidden sm:inline">{t('deleteBanner')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <Field label={t('bannerTitleEn')}>
                <input
                  type="text"
                  dir="ltr"
                  value={b.titleEn || ''}
                  onChange={e =>
                    updateBanners(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, titleEn: e.target.value } : x))
                    )
                  }
                  className={inputClass}
                />
              </Field>
              <Field label={t('bannerTitleUr')}>
                <input
                  type="text"
                  dir="rtl"
                  value={b.titleUr || ''}
                  onChange={e =>
                    updateBanners(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, titleUr: e.target.value } : x))
                    )
                  }
                  className={`${inputClass} font-urdu-ui`}
                />
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <Field label={t('bannerTextEn')}>
                <textarea
                  rows={2}
                  dir="ltr"
                  value={b.textEn || ''}
                  onChange={e =>
                    updateBanners(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, textEn: e.target.value } : x))
                    )
                  }
                  className={inputClass}
                />
              </Field>
              <Field label={t('bannerTextUr')}>
                <textarea
                  rows={2}
                  dir="rtl"
                  value={b.textUr || ''}
                  onChange={e =>
                    updateBanners(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, textUr: e.target.value } : x))
                    )
                  }
                  className={`${inputClass} font-urdu-ui`}
                />
              </Field>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={deleteIdx !== null}
        onClose={() => setDeleteIdx(null)}
        onConfirm={() => {
          if (deleteIdx === null) return;
          updateBanners(prev => prev.filter((_, i) => i !== deleteIdx));
          setDeleteIdx(null);
        }}
        title={t('confirmDeleteBanner')}
        description={
          deleteIdx !== null
            ? banners[deleteIdx]?.titleEn || banners[deleteIdx]?.titleUr || `#${deleteIdx + 1}`
            : ''
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
      />
    </div>
  );
}

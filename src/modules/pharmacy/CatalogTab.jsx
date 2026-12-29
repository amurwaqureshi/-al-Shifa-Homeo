import React, { useMemo } from 'react';
import { BookOpen, Plus, Search } from 'lucide-react';
import { useClinic } from '../../context/ClinicContext.jsx';
import { Button, Badge, EmptyState, inputClass } from '../../design-system/primitives.jsx';

export default function CatalogTab({
  catalogNamesList,
  stockedNamesSet,
  catQuery,
  setCatQuery,
  pageSize,
  setPageSize,
  isReceptionist,
  onAddToInventory
}) {
  const { t } = useClinic();

  const filteredCatalog = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    return catalogNamesList.filter(n => !q || n.toLowerCase().includes(q));
  }, [catalogNamesList, catQuery]);

  return (
    <div>
      <div className="p-4 sm:px-6 border-b border-[var(--border-hairline)]">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="search"
            value={catQuery}
            onChange={e => setCatQuery(e.target.value)}
            placeholder={t('remedyName')}
            className={`${inputClass} ps-10`}
          />
        </div>
      </div>
      {filteredCatalog.length === 0 ? (
        <EmptyState icon={BookOpen} title={t('noResults')} />
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {filteredCatalog.slice(0, pageSize).map(name => {
            const isStocked = Boolean(stockedNamesSet?.has(name.trim().toLowerCase()));
            return (
              <div key={name} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white break-words">
                    {name}
                  </span>
                  {isStocked && <Badge tone="success">{t('alreadyInStock')}</Badge>}
                </div>
                {!isReceptionist && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="self-start sm:self-auto shrink-0"
                    onClick={() => onAddToInventory(name)}
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('addToInventory')}</span>
                  </Button>
                )}
              </div>
            );
          })}
          {filteredCatalog.length > pageSize && (
            <div className="p-4 text-center">
              <Button variant="secondary" size="sm" onClick={() => setPageSize(s => s + 25)}>
                {t('loadMore')} ({filteredCatalog.length - pageSize})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// OFFLINE-FIRST + ZERO-WASTE DELTA SYNC ENGINE (FIREBASE SPARK FREE PLAN)
// - Conflict-free per-token Last-Write-Wins merge for OPD `meta/queue`
// - 50-item bulk flush with poison-pill per-item fallback & 5000ms hard timeout
// - Append-only shared `/catalog/homeo_remedies_pk` updates via arrayUnion
// - Real-time single-document `users/{uid}/meta/queue` clinic pulse listener
// - Local-first atomic mutation staging before network commits
// ============================================================================
import {
  fb,
  firestore,
  COLLECTIONS,
  LS_KEYS,
  WRITE_TIMEOUT_MS,
  READ_TIMEOUT_MS,
  withTimeout,
  stripUndefined,
  loadActiveAuthSession,
  ensureRootUserDocument,
  normalizeDoctorSettings,
  saveUserLocalCache,
  loadSharedCatalogCache,
  saveSharedCatalogCache
} from './firebaseCore.js';

/**
 * Conflict-free per-token Last-Write-Wins merge for OPD `meta/queue`.
 * Prevents Receptionist's offline tokens from overwriting Doctor's live status changes (and vice versa).
 * Automatically renumbers conflicting same-day `tokenNo` if two offline devices issued the same number.
 */
export function mergeTokenQueues(remoteQueue, localQueue) {
  const remoteList = Array.isArray(remoteQueue) ? remoteQueue.filter(Boolean) : [];
  const localList = Array.isArray(localQueue) ? localQueue.filter(Boolean) : [];
  const byId = new Map();

  remoteList.forEach(item => {
    if (item?.id) byId.set(String(item.id), { ...item });
  });

  localList.forEach(item => {
    if (!item?.id) return;
    const key = String(item.id);
    const existing = byId.get(key);
    if (!existing) {
      byId.set(key, { ...item });
    } else {
      const localTs = Number(item.updatedAt || 0);
      const remoteTs = Number(existing.updatedAt || 0);
      if (localTs >= remoteTs) {
        byId.set(key, { ...existing, ...item });
      }
    }
  });

  // Resolve any same-day duplicate tokenNo across distinct token IDs (e.g. two offline devices both issued #5)
  const merged = Array.from(byId.values()).sort(
    (a, b) => Number(a.tokenNo || 0) - Number(b.tokenNo || 0) || Number(a.updatedAt || 0) - Number(b.updatedAt || 0)
  );
  const usedPerDay = new Map();
  const maxPerDay = new Map();
  merged.forEach(item => {
    const d = String(item.date || '');
    const n = Number(item.tokenNo || 0);
    if (n > (maxPerDay.get(d) || 0)) maxPerDay.set(d, n);
  });
  return merged.map(item => {
    const d = String(item.date || '');
    if (!usedPerDay.has(d)) usedPerDay.set(d, new Set());
    const used = usedPerDay.get(d);
    const n = Number(item.tokenNo || 0);
    if (n > 0 && used.has(n)) {
      const nextNo = (maxPerDay.get(d) || n) + 1;
      maxPerDay.set(d, nextNo);
      used.add(nextNo);
      return { ...item, tokenNo: nextNo };
    }
    if (n > 0) used.add(n);
    return item;
  });
}

/**
 * Fetches `/catalog/homeo_remedies_pk` in 1 Firestore Read if not cached locally
 * or if `forceRefresh` is requested.
 */
async function fetchSharedCatalogIfNeeded(forceRefresh = false) {
  const cached = loadSharedCatalogCache();
  if (!forceRefresh && cached.length > 0) return cached;
  if (!firestore || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return cached;
  }
  try {
    const snap = await firestore.collection('catalog').doc('homeo_remedies_pk').get();
    if (snap.exists) {
      const data = snap.data();
      const items = Array.isArray(data?.remedies) ? data.remedies : [];
      if (items.length > 0) {
        saveSharedCatalogCache(items);
        return items;
      }
    }
  } catch (e) {}
  return cached;
}

/**
 * Safely appends a brand-new remedy to the shared `/catalog/homeo_remedies_pk` document
 * using FieldValue.arrayUnion so existing remedies are NEVER overwritten or deleted.
 */
export async function appendRemedyToSharedCatalog(remedyName, potency = '30C') {
  const name = String(remedyName || '').trim();
  if (!name) return loadSharedCatalogCache();

  const existing = loadSharedCatalogCache();
  const alreadyPresent = existing.some(
    item => String(typeof item === 'string' ? item : item?.name || '').toLowerCase() === name.toLowerCase()
  );
  if (alreadyPresent) return existing;

  const entry = {
    name,
    potencies: Array.from(new Set([potency || '30C', '30C', '200C', '1M']))
  };
  const updatedLocal = [...existing, entry].sort((a, b) =>
    String(a.name || a).localeCompare(String(b.name || b))
  );
  saveSharedCatalogCache(updatedLocal);

  if (firestore && fb?.firestore?.FieldValue && navigator.onLine) {
    try {
      await firestore.collection('catalog').doc('homeo_remedies_pk').set(
        {
          remedies: fb.firestore.FieldValue.arrayUnion(entry),
          updatedAt: Date.now()
        },
        { merge: true }
      );
    } catch (e) {}
  }
  return updatedLocal;
}

export async function syncDeltaWithFirestore(uid, currentCache, userProfile = null, { forceFull = false, isOwner = true } = {}) {
  let catalogItems = currentCache?.catalogRemedies || [];
  try {
    catalogItems = await withTimeout(fetchSharedCatalogIfNeeded(), WRITE_TIMEOUT_MS, 'catalog_timeout');
  } catch {}
  if (!uid || !firestore || !navigator.onLine) {
    return {
      cache: { ...currentCache, catalogRemedies: catalogItems },
      reads: 0,
      writes: 0,
      status: 'offline'
    };
  }

  let readsCount = 0;
  let writesCount = 0;
  const updatedCache = {
    ...currentCache,
    patients: [...currentCache.patients],
    visits: [...currentCache.visits],
    medicines: [...currentCache.medicines],
    bills: [...currentCache.bills],
    rxTemplates: Array.isArray(currentCache.rxTemplates) ? [...currentCache.rxTemplates] : [],
    expenses: Array.isArray(currentCache.expenses) ? [...currentCache.expenses] : [],
    tokenQueue: Array.isArray(currentCache.tokenQueue) ? [...currentCache.tokenQueue] : [],
    catalogRemedies: catalogItems,
    pendingWrites: (currentCache.pendingWrites || []).filter(p => p && p.col && (p.col === 'meta' || p.id))
  };

  try {
    if (isOwner && (!userProfile?.uid || userProfile.uid === uid)) {
      try {
        await withTimeout(
          ensureRootUserDocument(
            userProfile || loadActiveAuthSession() || { uid, displayName: 'Doctor', email: '' }
          ),
          WRITE_TIMEOUT_MS,
          'root_doc_timeout'
        );
      } catch {}
    }

    // Resilient pendingWrites flush:
    // - 50-item chunks with strict 5s timeout
    // - Deep-sanitized (no undefined fields)
    // - Re-stamps updatedAt = flushNow so remote delta queries NEVER miss offline writes
    // - Per-token merge for meta/queue & collision check for newly created offline patients
    // - Automatic per-item fallback if a batch contains a poison-pill record
    const flushedKeys = new Set();
    const quarantinedKeys = new Set();
    if (updatedCache.pendingWrites.length > 0) {
      const flushNow = Date.now();
      const queueCopy = [...updatedCache.pendingWrites];

      // Pre-resolve meta/queue merge & offline new-patient ID collisions before chunking
      const idRemap = new Map();
      let runningMaxPatientNum = null;
      for (let idx = 0; idx < queueCopy.length; idx++) {
        const item = queueCopy[idx];
        if (!item) continue;

        // 1. Conflict-free per-token merge for queued meta/queue writes
        if (item.col === 'meta' && item.id === 'queue' && Array.isArray(item.data?.queue)) {
          try {
            const remoteQSnap = await withTimeout(
              firestore.collection('users').doc(uid).collection('meta').doc('queue').get(),
              WRITE_TIMEOUT_MS,
              'queue_merge_timeout'
            );
            const remoteQ = remoteQSnap.exists && Array.isArray(remoteQSnap.data()?.queue)
              ? remoteQSnap.data().queue
              : [];
            const mergedQ = mergeTokenQueues(remoteQ, item.data.queue);
            queueCopy[idx] = {
              ...item,
              data: { ...item.data, queue: mergedQ, updatedAt: flushNow, lastMutationAt: flushNow }
            };
          } catch {}
        }

        // 2. Offline newly-created patient SHC-XXXX collision protection
        if (item.col === 'patients' && item.isNew && item.id && !item.deleted) {
          try {
            const existingSnap = await withTimeout(
              firestore.collection('users').doc(uid).collection('patients').doc(String(item.id)).get(),
              WRITE_TIMEOUT_MS,
              'patient_collision_check_timeout'
            );
            if (existingSnap.exists) {
              const existingData = existingSnap.data() || {};
              const samePatient =
                Number(existingData.createdAt || 0) === Number(item.data?.createdAt || 0) ||
                String(existingData.name || '').trim().toLowerCase() === String(item.data?.name || '').trim().toLowerCase();
              if (!samePatient) {
                if (runningMaxPatientNum === null) {
                  const allPtSnap = await withTimeout(
                    firestore.collection('users').doc(uid).collection('patients').get(),
                    READ_TIMEOUT_MS,
                    'patient_seq_scan_timeout'
                  );
                  let maxNum = 0;
                  allPtSnap.forEach(d => {
                    const m = String(d.id || '').match(/(\d+)$/);
                    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
                  });
                  runningMaxPatientNum = maxNum;
                }
                runningMaxPatientNum += 1;
                const newId = `SHC-${String(runningMaxPatientNum).padStart(4, '0')}`;
                idRemap.set(String(item.id), newId);
                queueCopy[idx] = {
                  ...item,
                  _origKey: `${item.col}:${item.id}`,
                  id: newId,
                  data: { ...item.data, id: newId, updatedAt: flushNow }
                };
              }
            }
          } catch {}
        }
      }

      // Apply any remapped patient IDs to queued visits/bills/queue entries AND local updatedCache
      if (idRemap.size > 0) {
        for (let idx = 0; idx < queueCopy.length; idx++) {
          const item = queueCopy[idx];
          if (!item?.data) continue;
          if ((item.col === 'visits' || item.col === 'bills') && idRemap.has(String(item.data.patientId))) {
            const nextPid = idRemap.get(String(item.data.patientId));
            queueCopy[idx] = { ...item, data: { ...item.data, patientId: nextPid } };
          } else if (item.col === 'meta' && item.id === 'queue' && Array.isArray(item.data.queue)) {
            queueCopy[idx] = {
              ...item,
              data: {
                ...item.data,
                queue: item.data.queue.map(q =>
                  q && idRemap.has(String(q.patientId)) ? { ...q, patientId: idRemap.get(String(q.patientId)) } : q
                )
              }
            };
          }
        }
        updatedCache.patients = (updatedCache.patients || []).map(p =>
          p && idRemap.has(String(p.id)) ? { ...p, id: idRemap.get(String(p.id)) } : p
        );
        updatedCache.visits = (updatedCache.visits || []).map(v =>
          v && idRemap.has(String(v.patientId)) ? { ...v, patientId: idRemap.get(String(v.patientId)) } : v
        );
        updatedCache.bills = (updatedCache.bills || []).map(b =>
          b && idRemap.has(String(b.patientId)) ? { ...b, patientId: idRemap.get(String(b.patientId)) } : b
        );
        updatedCache.tokenQueue = (updatedCache.tokenQueue || []).map(q =>
          q && idRemap.has(String(q.patientId)) ? { ...q, patientId: idRemap.get(String(q.patientId)) } : q
        );
      }

      const chunks = [];
      for (let i = 0; i < queueCopy.length; i += 50) {
        chunks.push(queueCopy.slice(i, i + 50));
      }

      for (const chunk of chunks) {
        try {
          const batch = firestore.batch();
          let touchesQueue = false;
          chunk.forEach(item => {
            if (item.col === 'meta' && item.id === 'queue') touchesQueue = true;
            const ref =
              item.col === 'meta'
                ? firestore.collection('users').doc(uid).collection('meta').doc(item.id || 'settings')
                : firestore.collection('users').doc(uid).collection(item.col).doc(String(item.id));
            const cleanData = stripUndefined({
              ...(item.data || {}),
              updatedAt: flushNow,
              ...(item.col === 'meta' && item.id === 'queue' ? { lastMutationAt: flushNow } : {})
            });
            batch.set(ref, cleanData, { merge: true });
          });
          if (!touchesQueue) {
            const pulseRef = firestore.collection('users').doc(uid).collection('meta').doc('queue');
            batch.set(pulseRef, { lastMutationAt: flushNow }, { merge: true });
          }
          await withTimeout(batch.commit(), WRITE_TIMEOUT_MS, 'flush_batch_timeout');
          chunk.forEach(item => {
            writesCount += 1;
            flushedKeys.add(`${item.col}:${item.id}`);
            if (item._origKey) flushedKeys.add(item._origKey);
          });
        } catch (batchErr) {
          // If network timed out, stop flushing and keep remaining pendingWrites intact
          if (batchErr?.code === 'timeout' || batchErr?.code === 'unavailable') {
            throw batchErr;
          }
          // Non-network error (poison-pill item): fall back to item-by-item commit so 1 bad item never blocks the clinic!
          console.warn('Batch flush failed, falling back to per-item flush:', batchErr?.message || batchErr);
          for (const item of chunk) {
            try {
              const ref =
                item.col === 'meta'
                  ? firestore.collection('users').doc(uid).collection('meta').doc(item.id || 'settings')
                  : firestore.collection('users').doc(uid).collection(item.col).doc(String(item.id));
              const cleanData = stripUndefined({
                ...(item.data || {}),
                updatedAt: flushNow,
                ...(item.col === 'meta' && item.id === 'queue' ? { lastMutationAt: flushNow } : {})
              });
              await withTimeout(ref.set(cleanData, { merge: true }), WRITE_TIMEOUT_MS, 'flush_item_timeout');
              writesCount += 1;
              flushedKeys.add(`${item.col}:${item.id}`);
              if (item._origKey) flushedKeys.add(item._origKey);
            } catch (itemErr) {
              if (itemErr?.code === 'timeout' || itemErr?.code === 'unavailable') {
                throw itemErr;
              }
              // Permanently invalid / permission-denied item: quarantine so it never blocks future syncs
              console.error('Quarantining rejected pendingWrite:', item.col, item.id, itemErr?.message || itemErr);
              quarantinedKeys.add(`${item.col}:${item.id}`);
              if (item._origKey) quarantinedKeys.add(item._origKey);
            }
          }
          if (writesCount > 0) {
            try {
              await withTimeout(
                firestore.collection('users').doc(uid).collection('meta').doc('queue').set(
                  { lastMutationAt: flushNow },
                  { merge: true }
                ),
                WRITE_TIMEOUT_MS
              );
            } catch {}
          }
        }
      }

      updatedCache.pendingWrites = updatedCache.pendingWrites.filter(
        p => !flushedKeys.has(`${p.col}:${p.id}`) && !quarantinedKeys.has(`${p.col}:${p.id}`)
      );
      saveUserLocalCache(uid, updatedCache);
    }

    const syncStartedAt = Date.now();
    const localIsEmpty =
      updatedCache.patients.length === 0 &&
      updatedCache.visits.length === 0 &&
      updatedCache.medicines.length === 0;
    let needsOneTimeFull = false;
    try { needsOneTimeFull = localStorage.getItem(LS_KEYS.FULLSYNC_PREFIX + uid) !== '1'; } catch {}
    const since = forceFull || localIsEmpty || needsOneTimeFull ? 0 : Number(updatedCache.lastSyncAt || 0);
    // 60-second clock-skew safety buffer prevents missed delta records when clinic phones & PCs differ in system time
    const querySince = since > 0 ? Math.max(0, since - 60000) : 0;

    for (const colName of COLLECTIONS) {
      const colRef = firestore.collection('users').doc(uid).collection(colName);
      const q = querySince > 0 ? colRef.where('updatedAt', '>', querySince) : colRef;
      const snap = await withTimeout(q.get(), READ_TIMEOUT_MS, `sync_read_${colName}_timeout`);
      readsCount += snap.size;

      if (since === 0) {
        // Full sync: rebuild from authoritative Firestore snapshot (pruning any hard-deleted records)
        const pendingIds = new Set(
          (updatedCache.pendingWrites || []).filter(p => p.col === colName).map(p => String(p.id))
        );
        const mapById = new Map();
        updatedCache[colName].forEach(item => {
          if (item?.id && pendingIds.has(String(item.id))) {
            mapById.set(item.id, item);
          }
        });
        snap.forEach(docSnap => {
          const data = docSnap.data();
          const existing = mapById.get(docSnap.id);
          const incomingTs = Number(data?.updatedAt || 0);
          const existingTs = Number(existing?.updatedAt || 0);
          if (!existing || incomingTs >= existingTs) {
            mapById.set(docSnap.id, { ...data, id: docSnap.id });
          }
        });
        updatedCache[colName] = Array.from(mapById.values());
      } else if (!snap.empty) {
        const mapById = new Map(updatedCache[colName].map(item => [item.id, item]));
        snap.forEach(docSnap => {
          const data = docSnap.data();
          const existing = mapById.get(docSnap.id);
          const incomingTs = Number(data?.updatedAt || 0);
          const existingTs = Number(existing?.updatedAt || 0);
          if (!existing || incomingTs >= existingTs) {
            mapById.set(docSnap.id, { ...data, id: docSnap.id });
          }
        });
        updatedCache[colName] = Array.from(mapById.values());
      }
    }

    // Fetch single settings doc + templates + queue + pharmacy (+ expenses for owner only)
    const metaRef = firestore.collection('users').doc(uid).collection('meta');
    const [settingsSnap, templatesSnap, expensesSnap, queueSnap, pharmacySnap] = await withTimeout(
      Promise.all([
        metaRef.doc('settings').get(),
        metaRef.doc('templates').get(),
        isOwner ? metaRef.doc('expenses').get().catch(() => ({ exists: false })) : Promise.resolve({ exists: false }),
        metaRef.doc('queue').get(),
        metaRef.doc('pharmacy').get()
      ]),
      READ_TIMEOUT_MS,
      'sync_meta_timeout'
    );
    readsCount += isOwner ? 5 : 4;
    if (settingsSnap.exists) {
      updatedCache.settings = normalizeDoctorSettings({
        ...updatedCache.settings,
        ...settingsSnap.data()
      });
    }
    if (pharmacySnap.exists) {
      const phData = pharmacySnap.data() || {};
      const nextSettingsPatch = {};
      if (Array.isArray(phData.suppliers)) nextSettingsPatch.suppliers = phData.suppliers;
      if (Array.isArray(phData.stockOrders)) nextSettingsPatch.stockOrders = phData.stockOrders;
      if (Array.isArray(phData.hiddenDefaultSuppliers)) nextSettingsPatch.hiddenDefaultSuppliers = phData.hiddenDefaultSuppliers;
      if (Object.keys(nextSettingsPatch).length > 0) {
        updatedCache.settings = { ...updatedCache.settings, ...nextSettingsPatch };
      }
    }
    if (templatesSnap.exists) {
      const tplData = templatesSnap.data();
      if (Array.isArray(tplData?.templates)) {
        updatedCache.rxTemplates = tplData.templates;
      }
    }
    if (expensesSnap.exists) {
      const expData = expensesSnap.data();
      if (Array.isArray(expData?.expenses)) {
        updatedCache.expenses = expData.expenses;
      }
    }
    const qData = queueSnap.exists ? queueSnap.data() || {} : null;
    if (qData && Array.isArray(qData.queue)) {
      updatedCache.tokenQueue = qData.queue;
    } else if (Array.isArray(updatedCache.settings?.tokenQueue) && updatedCache.settings.tokenQueue.length > 0) {
      updatedCache.tokenQueue = updatedCache.settings.tokenQueue;
    }
    if (qData?.lastMutationAt || qData?.updatedAt) {
      updatedCache.lastPulseAt = Math.max(Number(qData.lastMutationAt || 0), Number(qData.updatedAt || 0));
    }
    // Evict any records permanently deleted from Trash on another clinic device (delta sync only).
    // During full sync (since === 0), Firestore snapshots are already authoritative.
    // During delta sync, NEVER evict a record that was re-created/updated AFTER the hard-delete timestamp `hd.at`
    // (e.g., after resetting patient sequence and registering a brand new SHC-0001!).
    if (since > 0 && qData && Array.isArray(qData.hardDeletes) && qData.hardDeletes.length > 0) {
      qData.hardDeletes.forEach(hd => {
        if (hd && COLLECTIONS.includes(hd.col) && hd.id) {
          const deletedAt = Number(hd.at || 0);
          updatedCache[hd.col] = (updatedCache[hd.col] || []).filter(item => {
            if (String(item?.id) !== String(hd.id)) return true;
            const itemTs = Math.max(Number(item?.updatedAt || 0), Number(item?.createdAt || 0));
            if (deletedAt > 0 && itemTs > deletedAt) return true;
            return false;
          });
        }
      });
    }

    updatedCache.lastSyncAt = Math.max(since, syncStartedAt - 1000);
    try { localStorage.setItem(LS_KEYS.FULLSYNC_PREFIX + uid, '1'); } catch {}
    saveUserLocalCache(uid, updatedCache);

    return { cache: updatedCache, reads: readsCount, writes: writesCount, status: 'synced' };
  } catch (err) {
    console.error('Firestore sync error:', err);
    saveUserLocalCache(uid, updatedCache);
    return { cache: updatedCache, reads: readsCount, writes: writesCount, status: 'offline', error: err?.message || String(err) };
  }
}

export async function commitAtomicMutations(uid, currentCache, mutations) {
  const now = Date.now();
  const nextCache = {
    ...currentCache,
    pendingWrites: [...(currentCache.pendingWrites || [])]
  };

  const stampedMutations = mutations.map(m => {
    if (!m.deleted) {
      const extra = m.col === 'meta' && m.id === 'queue' ? { lastMutationAt: now } : {};
      return { ...m, data: stripUndefined({ ...m.data, ...extra, updatedAt: now }) };
    }
    const existingItem = Array.isArray(currentCache?.[m.col])
      ? currentCache[m.col].find(x => String(x?.id) === String(m.id))
      : null;
    return {
      ...m,
      data: stripUndefined({
        ...(existingItem || {}),
        id: m.id,
        _deleted: true,
        deletedAt: now,
        updatedAt: now
      })
    };
  });

  stampedMutations.forEach(m => {
    if (m.col === 'meta') {
      if (m.id === 'templates') {
        nextCache.rxTemplates = Array.isArray(m.data?.templates) ? m.data.templates : [];
      } else if (m.id === 'expenses') {
        nextCache.expenses = Array.isArray(m.data?.expenses) ? m.data.expenses : [];
      } else if (m.id === 'queue') {
        if (Array.isArray(m.data?.queue)) nextCache.tokenQueue = m.data.queue;
      } else if (m.id === 'pharmacy') {
        nextCache.settings = normalizeDoctorSettings({
          ...nextCache.settings,
          ...(Array.isArray(m.data?.suppliers) ? { suppliers: m.data.suppliers } : {}),
          ...(Array.isArray(m.data?.stockOrders) ? { stockOrders: m.data.stockOrders } : {}),
          ...(Array.isArray(m.data?.hiddenDefaultSuppliers) ? { hiddenDefaultSuppliers: m.data.hiddenDefaultSuppliers } : {})
        });
      } else {
        nextCache.settings = normalizeDoctorSettings({ ...nextCache.settings, ...m.data });
      }
      return;
    }
    const list = [...(nextCache[m.col] || [])];
    const idx = list.findIndex(x => x.id === m.id);
    if (m.deleted) {
      if (idx !== -1) list[idx] = { ...list[idx], ...m.data, _deleted: true };
      else list.push({ ...m.data, id: m.id, _deleted: true });
    } else if (idx !== -1) {
      list[idx] = m.data;
    } else {
      list.push(m.data);
    }
    nextCache[m.col] = list;
  });

  // TRUE LOCAL-FIRST GUARANTEE:
  // Always stage mutations in pendingWrites & persist to localStorage BEFORE touching the network.
  // Even if the tab closes or internet dies mid-request, ZERO data is ever lost!
  const mutationKeys = new Set(stampedMutations.map(m => `${m.col}:${m.id}`));
  stampedMutations.forEach(m => {
    nextCache.pendingWrites = nextCache.pendingWrites.filter(
      p => !(p.col === m.col && p.id === m.id)
    );
    nextCache.pendingWrites.push(m);
  });
  saveUserLocalCache(uid, nextCache);

  if (!uid || !firestore || !navigator.onLine) {
    return { cache: nextCache, writes: 0, status: 'queued-offline' };
  }

  try {
    const chunks = [];
    for (let i = 0; i < stampedMutations.length; i += 50) {
      chunks.push(stampedMutations.slice(i, i + 50));
    }
    for (const chunk of chunks) {
      const batch = firestore.batch();
      let touchesQueue = false;
      chunk.forEach(m => {
        if (m.col === 'meta' && m.id === 'queue') touchesQueue = true;
        const ref =
          m.col === 'meta'
            ? firestore.collection('users').doc(uid).collection('meta').doc(m.id || 'settings')
            : firestore.collection('users').doc(uid).collection(m.col).doc(String(m.id));
        batch.set(ref, m.data, { merge: true });
      });
      // Stamp 1-document real-time clinic pulse on meta/queue so other connected clinic devices pull the delta immediately
      if (!touchesQueue) {
        const pulseRef = firestore.collection('users').doc(uid).collection('meta').doc('queue');
        batch.set(pulseRef, { lastMutationAt: now }, { merge: true });
      }
      // Strict 5-second timeout: if weak internet hangs, gracefully fall back to offline queue immediately!
      await withTimeout(batch.commit(), WRITE_TIMEOUT_MS, 'commit_write_timeout');
    }
    // Committed cleanly to Firestore: clear these staged items from pendingWrites
    nextCache.pendingWrites = nextCache.pendingWrites.filter(
      p => !mutationKeys.has(`${p.col}:${p.id}`)
    );
    saveUserLocalCache(uid, nextCache);
    return { cache: nextCache, writes: stampedMutations.length, status: 'synced', pulseAt: now };
  } catch (err) {
    console.warn('Firestore commit queued offline:', err?.message || err);
    return {
      cache: nextCache,
      writes: 0,
      status: 'queued-offline',
      timedOut: err?.code === 'timeout'
    };
  }
}

/**
 * Subscribes to the single lightweight `users/{uid}/meta/queue` document for:
 * 1. Instant real-time OPD Token Queue updates across receptionist & doctor screens (1 doc listener)
 * 2. Instant delta-sync pulse notification whenever any staff member creates/updates a record
 */
export function subscribeToClinicPulse(uid, onPulse) {
  if (!uid || !firestore) return () => {};
  try {
    let isInitial = true;
    const ref = firestore.collection('users').doc(uid).collection('meta').doc('queue');
    return ref.onSnapshot(
      docSnap => {
        const initial = isInitial;
        isInitial = false;
        if (!docSnap.exists) {
          onPulse({ queue: null, updatedAt: 0, lastMutationAt: 0, isInitial: initial });
          return;
        }
        const data = docSnap.data() || {};
        onPulse({
          queue: Array.isArray(data.queue) ? data.queue : null,
          updatedAt: Number(data.updatedAt || 0),
          lastMutationAt: Math.max(Number(data.lastMutationAt || 0), Number(data.updatedAt || 0)),
          isInitial: initial
        });
      },
      () => {}
    );
  } catch {
    return () => {};
  }
}

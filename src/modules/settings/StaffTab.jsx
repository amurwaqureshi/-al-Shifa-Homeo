import React, { useState, useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { MASTER_OWNER_EMAIL } from '../../services/firebase.js';
import {
  Button,
  Badge,
  Field,
  FullScreenForm,
  ConfirmDialog,
  inputClass
} from '../../design-system/primitives.jsx';

export default function StaffTab({
  user,
  settings,
  staffAccounts,
  updateSettings,
  showToast,
  t
}) {
  const [staffOpen, setStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', role: 'receptionist' });
  const [confirmStaffDelete, setConfirmStaffDelete] = useState(null);
  const [pendingRoleChange, setPendingRoleChange] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const initialSnapshotRef = useRef('');

  const isDirty = staffOpen && JSON.stringify(staffForm) !== initialSnapshotRef.current;

  const openAddStaff = () => {
    const next = { name: '', email: '', role: 'receptionist' };
    initialSnapshotRef.current = JSON.stringify(next);
    setStaffForm(next);
    setStaffOpen(true);
  };

  const rawStaffList = Array.isArray(settings?.staffAccounts)
    ? settings.staffAccounts.filter(Boolean)
    : (staffAccounts || []).filter(Boolean);

  const activeStaff = (staffAccounts || []).filter(s => s && !s._deleted);

  const handleAddStaff = async e => {
    e.preventDefault();
    if (isSaving) return;
    const normalizedEmail = staffForm.email.trim().toLowerCase();
    if (!normalizedEmail) return;
    const isDuplicate =
      normalizedEmail === MASTER_OWNER_EMAIL ||
      activeStaff.some(s => String(s.email || '').trim().toLowerCase() === normalizedEmail);
    if (isDuplicate) {
      showToast(t('duplicateEmailError'), 'error');
      return;
    }
    setIsSaving(true);
    try {
      const now = Date.now();
      const next = [
        ...rawStaffList,
        {
          id: `staff_${now}`,
          name: staffForm.name.trim() || staffForm.email.trim(),
          email: normalizedEmail,
          role: staffForm.role,
          updatedAt: now
        }
      ];
      await updateSettings({ staffAccounts: next });
      setStaffOpen(false);
      setStaffForm({ name: '', email: '', role: 'receptionist' });
      showToast(t('save'));
    } catch {
      showToast(t('actionFailed'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveStaff = async staffId => {
    const now = Date.now();
    const next = rawStaffList.map(s =>
      s.id === staffId ? { ...s, _deleted: true, deletedAt: now, updatedAt: now } : s
    );
    await updateSettings({ staffAccounts: next });
  };

  const filteredStaff = activeStaff.filter(
    s =>
      String(s.email || '').trim().toLowerCase() !==
      String(user?.email || '').trim().toLowerCase()
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          size="sm"
          title={t('addStaffMember')}
          aria-label={t('addStaffMember')}
          className="min-w-[44px] min-h-[44px] !px-0 sm:!px-3.5"
          onClick={openAddStaff}
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">{t('addStaffMember')}</span>
        </Button>
      </div>
      <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
        {user?.email && (
          <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/40">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {user.displayName || settings?.doc1Name}
                </span>
                <Badge tone="success">{t('ownerLocked')}</Badge>
              </div>
              <div className="text-xs text-slate-500 truncate">{user.email}</div>
            </div>
          </div>
        )}
        {filteredStaff.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 text-center">{t('noResults')}</p>
        ) : (
          filteredStaff.map(s => (
            <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {s.name}
                  </span>
                  <Badge tone="brand">{t(`role_${s.role}`)}</Badge>
                </div>
                <div className="text-xs text-slate-500 truncate">{s.email}</div>
              </div>
              <div className="flex items-center gap-2 flex-nowrap shrink-0 w-full sm:w-auto">
                <select
                  aria-label={t('editStaffRole')}
                  value={
                    s.role === 'owner_doctor'
                      ? 'owner_doctor'
                      : s.role === 'doctor'
                      ? 'doctor'
                      : 'receptionist'
                  }
                  onChange={e => {
                    const nextRole = e.target.value;
                    if (nextRole !== (s.role || 'receptionist')) {
                      setPendingRoleChange({ staff: s, nextRole });
                    }
                  }}
                  className="flex-1 sm:flex-none min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-sm font-semibold"
                >
                  <option value="receptionist">{t('role_receptionist')}</option>
                  <option value="doctor">{t('role_doctor')}</option>
                  <option value="owner_doctor">{t('role_owner_doctor')}</option>
                </select>
                <button
                  type="button"
                  onClick={() => setConfirmStaffDelete(s)}
                  title={t('delete')}
                  aria-label={t('delete')}
                  className="touch-target min-w-[44px] min-h-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Staff FullScreenForm */}
      <FullScreenForm
        open={staffOpen}
        onClose={() => setStaffOpen(false)}
        title={t('addStaffMember')}
        isDirty={isDirty}
        footer={({ requestClose }) => (
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isSaving}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form="add-staff-form"
              loading={isSaving}
              disabled={!staffForm.name.trim() || !staffForm.email.trim()}
            >
              {isSaving ? t('saving') : t('save')}
            </Button>
          </>
        )}
      >
        <form id="add-staff-form" onSubmit={handleAddStaff} className="space-y-4">
          <Field label={t('staffName')}>
            <input
              type="text"
              required
              autoComplete="name"
              enterKeyHint="next"
              value={staffForm.name}
              onChange={e => setStaffForm(f => ({ ...f, name: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('staffEmail')}>
            <input
              type="email"
              required
              dir="ltr"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              value={staffForm.email}
              onChange={e => setStaffForm(f => ({ ...f, email: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label={t('staffRole')}>
            <select
              value={staffForm.role}
              onChange={e => setStaffForm(f => ({ ...f, role: e.target.value }))}
              className={inputClass}
            >
              <option value="receptionist">{t('role_receptionist')}</option>
              <option value="doctor">{t('role_doctor')}</option>
              <option value="owner_doctor">{t('role_owner_doctor')}</option>
            </select>
          </Field>
        </form>
      </FullScreenForm>

      {/* Confirm Staff Delete */}
      <ConfirmDialog
        open={Boolean(confirmStaffDelete)}
        onClose={() => setConfirmStaffDelete(null)}
        onConfirm={async () => {
          if (!confirmStaffDelete || isSaving) return;
          setIsSaving(true);
          try {
            await handleRemoveStaff(confirmStaffDelete.id);
            setConfirmStaffDelete(null);
            showToast(t('deleteSuccess'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmDelete')}
        description={
          confirmStaffDelete ? `${confirmStaffDelete.name} (${confirmStaffDelete.email})` : ''
        }
        requireTypedText={confirmStaffDelete?.email || ''}
        typePromptLabel={t('typeToConfirm')}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />

      {/* Confirm Staff Role Change with Clear Permission Impact */}
      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        onClose={() => setPendingRoleChange(null)}
        onConfirm={async () => {
          if (!pendingRoleChange || isSaving) return;
          setIsSaving(true);
          try {
            const { staff, nextRole } = pendingRoleChange;
            const next = rawStaffList.map(x =>
              x.id === staff.id ? { ...x, role: nextRole, updatedAt: Date.now() } : x
            );
            await updateSettings({ staffAccounts: next });
            setPendingRoleChange(null);
            showToast(t('roleUpdated'));
          } catch {
            showToast(t('actionFailed'), 'error');
          } finally {
            setIsSaving(false);
          }
        }}
        title={t('confirmRoleChangeTitle')}
        description={
          pendingRoleChange
            ? `${pendingRoleChange.staff.name} (${t(`role_${pendingRoleChange.staff.role || 'receptionist'}`)} → ${t(`role_${pendingRoleChange.nextRole}`)}): ${
                pendingRoleChange.nextRole === 'receptionist'
                  ? t('roleDowngradeImpactMsg')
                  : t('roleUpgradeImpactMsg')
              }`
            : ''
        }
        confirmLabel={t('confirmRoleChangeBtn')}
        cancelLabel={t('cancel')}
        loading={isSaving}
      />
    </div>
  );
}

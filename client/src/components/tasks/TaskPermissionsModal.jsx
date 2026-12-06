import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, RotateCcw, Save, Settings, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';

const GREEN = 'var(--color-primary)';
const roles = ['admin', 'member', 'viewer'];
const permissionFields = [
  ['canViewBoard', 'View task board'],
  ['canCreateTicket', 'Create tickets'],
  ['canEditOwnTicket', 'Edit tickets they reported'],
  ['canEditAssignedTicket', 'Edit tickets assigned to them'],
  ['canEditAnyTicket', 'Edit any ticket'],
  ['canDeleteOwnTicket', 'Delete tickets they reported'],
  ['canDeleteAnyTicket', 'Delete any ticket'],
  ['canAssignTicket', 'Assign tickets'],
  ['canChangePriority', 'Change ticket priority'],
  ['canChangeStatus', 'Change ticket status'],
  ['canManageWorkflow', 'Manage workflow columns'],
  ['canManageSprint', 'Manage sprints'],
  ['canManageBoard', 'Manage board settings'],
  ['canComment', 'Comment on tickets'],
  ['canDeleteOwnComment', 'Delete their own comments'],
  ['canDeleteAnyComment', 'Delete any comment'],
  ['canEditOwnComment', 'Edit their own comments'],
  ['canEditAnyComment', 'Edit any comment'],
  ['canUploadAttachment', 'Upload attachments'],
];

const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to save task permissions.';

const getId = (value) => value?._id?.toString() || value?.toString() || '';

const getMemberRoleMap = (members, memberRoles, ownerId) => {
  const assignments = new Map(
    memberRoles.map((assignment) => [getId(assignment.userId), assignment.role])
  );
  return Object.fromEntries(
    members
      .map((member) => [getId(member), member])
      .filter(([memberId]) => memberId && memberId !== ownerId)
      .map(([memberId]) => [memberId, assignments.get(memberId) || 'member'])
  );
};

const TaskPermissionsModal = ({ groupId, group, onClose }) => {
  const { isDark } = useTheme();
  const [rolePermissions, setRolePermissions] = useState(null);
  const [memberRoles, setMemberRoles] = useState({});
  const [activeRole, setActiveRole] = useState('member');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const members = useMemo(() => group?.members || [], [group?.members]);
  const ownerId = getId(group?.createdBy);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    taskService.getBoardSettings(groupId)
      .then((settings) => {
        if (!active) return;
        setRolePermissions(settings.rolePermissions);
        setMemberRoles(getMemberRoleMap(members, settings.memberRoles || [], ownerId));
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => { active = false; };
  }, [groupId, members, ownerId]);

  const saveSettings = async () => {
    if (!rolePermissions || isSaving) return;
    setIsSaving(true);
    setSaved(false);
    setError('');
    try {
      const memberRoleAssignments = Object.entries(memberRoles)
        .map(([userId, role]) => ({ userId, role }));
      const updatedSettings = await taskService.updateBoardSettings(groupId, {
        rolePermissions,
        memberRoles: memberRoleAssignments,
      });
      setRolePermissions(updatedSettings.rolePermissions);
      setMemberRoles(getMemberRoleMap(members, updatedSettings.memberRoles || [], ownerId));
      setSaved(true);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const restoreDefaults = async () => {
    if (isRestoring || isSaving) return;
    if (!window.confirm('Restore default role permissions and clear custom member roles?')) return;
    setIsRestoring(true);
    setError('');
    setSaved(false);
    try {
      const defaults = await taskService.restoreDefaultBoardSettings(groupId);
      setRolePermissions(defaults.rolePermissions);
      setMemberRoles(getMemberRoleMap(members, defaults.memberRoles || [], ownerId));
      setSaved(true);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsRestoring(false);
    }
  };

  const isDarkMode = isDark;
  const textColor = isDarkMode ? '#f3f4f6' : '#17211a';
  const mutedColor = isDarkMode ? '#9ca3af' : '#64748b';
  const borderColor = isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const surface = isDarkMode ? '#171717' : '#fff';
  const subtleSurface = isDarkMode ? 'rgba(255,255,255,0.04)' : '#f7f7f7';

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-2 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-permissions-title"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <header className="flex items-start justify-between gap-4 border-b px-4 py-3 sm:px-6" style={{ borderColor }}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="rounded-xl p-2" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>
              <Settings className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="task-permissions-title" className="truncate text-base font-bold">Board permissions</h2>
              <p className="text-xs" style={{ color: mutedColor }}>Set role access and member assignments.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close board permissions" className="shrink-0 rounded-lg border p-2" style={{ borderColor }}>
            <X className="h-4 w-4" />
          </button>
        </header>

        {error && (
          <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm sm:mx-6" style={{ color: '#dc2626', borderColor: '#dc262655', background: '#dc262610' }}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="flex min-h-[300px] flex-1 items-center justify-center gap-3" style={{ color: mutedColor }}>
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: GREEN }} />
            <span className="text-sm">Loading board permissions…</span>
          </div>
        ) : rolePermissions ? (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Role permissions</h3>
                <div className="flex gap-1 rounded-lg p-1" style={{ background: subtleSurface }}>
                  {roles.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setActiveRole(role)}
                      className="rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition"
                      style={{
                        color: activeRole === role ? textColor : mutedColor,
                        background: activeRole === role ? surface : 'transparent',
                        boxShadow: activeRole === role ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                      }}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {permissionFields.map(([permission, label]) => (
                  <label
                    key={permission}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-xs font-medium"
                    style={{ borderColor, background: subtleSurface }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(rolePermissions[activeRole]?.[permission])}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setRolePermissions((current) => ({
                          ...current,
                          [activeRole]: { ...current[activeRole], [permission]: checked },
                        }));
                        setSaved(false);
                      }}
                      className="h-4 w-4 shrink-0 rounded"
                      style={{ accentColor: GREEN }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </section>

            <section>
              <h3 className="mb-1 text-sm font-bold">Member roles</h3>
              <p className="mb-3 text-xs" style={{ color: mutedColor }}>
                Group owner permissions are fixed. New members default to the Member role.
              </p>
              <div className="space-y-2">
                {members.map((member) => {
                  const memberId = getId(member);
                  if (!memberId) return null;
                  const isOwner = memberId === ownerId;
                  return (
                    <div
                      key={memberId}
                      className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                      style={{ borderColor, background: subtleSurface }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: 'var(--color-primary-background)' }}>
                          {(member?.name || '?').charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">{member?.name || 'Group member'}</p>
                          {member?.email && <p className="truncate text-[10px]" style={{ color: mutedColor }}>{member.email}</p>}
                        </div>
                      </div>
                      {isOwner ? (
                        <span className="rounded-md px-2.5 py-1.5 text-xs font-semibold" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>Owner</span>
                      ) : (
                        <select
                          value={memberRoles[memberId] || 'member'}
                          onChange={(event) => {
                            setMemberRoles((current) => ({ ...current, [memberId]: event.target.value }));
                            setSaved(false);
                          }}
                          aria-label={`Task role for ${member?.name || 'group member'}`}
                          className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize outline-none"
                          style={{ color: textColor, background: surface, borderColor }}
                        >
                          {roles.map((role) => <option key={role} value={role}>{role}</option>)}
                        </select>
                      )}
                    </div>
                  );
                })}
                {members.length === 0 && (
                  <p className="rounded-lg border p-4 text-center text-xs" style={{ color: mutedColor, borderColor }}>
                    No group members were found.
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : null}

        <footer className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-6" style={{ borderColor }}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden text-xs font-medium sm:inline" style={{ color: saved ? GREEN : mutedColor }}>
              {saved ? 'Changes saved' : 'Only the group owner can change these settings.'}
            </span>
            <button
              type="button"
              onClick={restoreDefaults}
              disabled={isLoading || isSaving || isRestoring || !rolePermissions}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50"
              style={{ color: textColor, borderColor }}
            >
              {isRestoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              Restore defaults
            </button>
          </div>
          <button
            type="button"
            onClick={saveSettings}
            disabled={isLoading || isSaving || isRestoring || !rolePermissions}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            style={{ background: 'var(--color-primary-background)' }}
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save settings
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
};

export default TaskPermissionsModal;

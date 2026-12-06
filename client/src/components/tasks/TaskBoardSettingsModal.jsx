import { useEffect, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Loader2, Plus, Save, Settings, Trash2, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';

const GREEN = 'var(--color-primary)';
const normalizeStatusColor = (color) => {
  const normalized = color?.toLowerCase();
  if (normalized === '#388250') return '#111111';
  if (normalized === '#22c55e' || normalized === '#16a34a') return '#6b7280';
  return color || '#64748b';
};
const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to save board settings.';

const createStatusId = (name, statuses) => {
  const baseId = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '').slice(0, 36) || 'new_status';
  let statusId = baseId;
  let suffix = 2;
  while (statuses.some((status) => status.statusId === statusId)) {
    statusId = `${baseId}_${suffix}`;
    suffix += 1;
  }
  return statusId;
};

const TaskBoardSettingsModal = ({
  groupId,
  board,
  canManageBoard,
  canManageWorkflow,
  onClose,
  onBoardUpdated,
}) => {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState(canManageBoard ? 'board' : 'workflow');
  const [name, setName] = useState(board.name || '');
  const [keyPrefix, setKeyPrefix] = useState(board.keyPrefix || '');
  const [statuses, setStatuses] = useState(() =>
    (board.workflowStatuses || []).map((status) => ({
      ...status,
      color: normalizeStatusColor(status.color),
    }))
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const surface = isDark ? '#171717' : '#ffffff';
  const subtleSurface = isDark ? 'rgba(255,255,255,0.04)' : '#f7f7f7';
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const textColor = isDark ? '#f3f4f6' : '#17211a';
  const fieldStyle = { color: textColor, background: surface, borderColor };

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

  const saveBoard = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setError('');
    setSaved(false);
    try {
      const updatedBoard = await taskService.updateBoardProfile(groupId, { name, keyPrefix });
      onBoardUpdated(updatedBoard);
      setName(updatedBoard.name);
      setKeyPrefix(updatedBoard.keyPrefix);
      setSaved(true);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const saveWorkflow = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setError('');
    setSaved(false);
    try {
      const updatedBoard = await taskService.updateWorkflowStatuses(groupId, statuses);
      onBoardUpdated(updatedBoard);
      setStatuses(updatedBoard.workflowStatuses);
      setSaved(true);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const moveStatus = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= statuses.length) return;
    setStatuses((current) => {
      const updated = [...current];
      [updated[index], updated[nextIndex]] = [updated[nextIndex], updated[index]];
      return updated;
    });
    setSaved(false);
  };

  const addStatus = () => {
    if (statuses.length >= 20) return;
    const nameForStatus = 'New status';
    setStatuses((current) => [...current, {
      statusId: createStatusId(nameForStatus, current),
      name: nameForStatus,
      color: '#64748b',
      wipLimit: null,
      isActive: true,
    }]);
    setSaved(false);
  };

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-board-settings-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <header className="flex items-center justify-between gap-3 border-b px-5 py-4 sm:px-6" style={{ borderColor }}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="rounded-xl p-2" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>
              <Settings className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="task-board-settings-title" className="truncate text-base font-bold">Board settings</h2>
              <p className="text-xs" style={{ color: mutedColor }}>Configure project details and workflow columns.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close board settings" className="rounded-lg border p-2" style={{ borderColor }}>
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex gap-1 border-b px-4 pt-3 sm:px-6" style={{ borderColor }}>
          {canManageBoard && (
            <button
              type="button"
              onClick={() => { setActiveTab('board'); setError(''); setSaved(false); }}
              className="rounded-t-lg px-3 py-2 text-xs font-semibold"
              style={{ color: activeTab === 'board' ? GREEN : mutedColor, borderBottom: activeTab === 'board' ? `2px solid ${GREEN}` : '2px solid transparent' }}
            >
              Project
            </button>
          )}
          {canManageWorkflow && (
            <button
              type="button"
              onClick={() => { setActiveTab('workflow'); setError(''); setSaved(false); }}
              className="rounded-t-lg px-3 py-2 text-xs font-semibold"
              style={{ color: activeTab === 'workflow' ? GREEN : mutedColor, borderBottom: activeTab === 'workflow' ? `2px solid ${GREEN}` : '2px solid transparent' }}
            >
              Workflow
            </button>
          )}
        </div>

        {error && (
          <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm sm:mx-6" style={{ color: '#dc2626', borderColor: '#dc262655', background: '#dc262610' }}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {activeTab === 'board' && canManageBoard ? (
            <form id="task-board-profile-form" onSubmit={saveBoard} className="space-y-4">
              <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                Project name
                <input
                  value={name}
                  onChange={(event) => { setName(event.target.value); setSaved(false); }}
                  maxLength={120}
                  required
                  className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2"
                  style={{ ...fieldStyle, '--tw-ring-color': 'var(--color-primary-ring)' }}
                />
              </label>
              <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                Ticket key prefix
                <input
                  value={keyPrefix}
                  onChange={(event) => { setKeyPrefix(event.target.value.toUpperCase()); setSaved(false); }}
                  maxLength={10}
                  minLength={2}
                  pattern="[A-Z0-9]{2,10}"
                  required
                  className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm uppercase outline-none focus:ring-2"
                  style={{ ...fieldStyle, '--tw-ring-color': 'var(--color-primary-ring)' }}
                />
                <span className="mt-1 block font-normal">
                  Existing ticket keys stay unchanged. The prefix can only be changed before the first ticket is created.
                </span>
              </label>
            </form>
          ) : activeTab === 'workflow' && canManageWorkflow ? (
            <div className="space-y-3">
              <p className="text-xs" style={{ color: mutedColor }}>
                Reorder, rename, color, or deactivate columns. A column with tickets must be emptied before it can be removed or deactivated.
              </p>
              {statuses.map((status, index) => (
                <div key={status.statusId} className="grid items-center gap-2 rounded-xl border p-3 sm:grid-cols-[auto_minmax(0,1fr)_80px_auto_auto_auto]" style={{ borderColor, background: subtleSurface }}>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => moveStatus(index, -1)} disabled={index === 0} aria-label={`Move ${status.name} up`} className="rounded-md p-1.5 disabled:opacity-30">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => moveStatus(index, 1)} disabled={index === statuses.length - 1} aria-label={`Move ${status.name} down`} className="rounded-md p-1.5 disabled:opacity-30">
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    value={status.name}
                    onChange={(event) => {
                      const nameValue = event.target.value;
                      setStatuses((current) => current.map((item, itemIndex) => itemIndex === index
                        ? { ...item, name: nameValue }
                        : item));
                      setSaved(false);
                    }}
                    maxLength={40}
                    aria-label={`Name for ${status.name} workflow column`}
                    className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none"
                    style={fieldStyle}
                  />
                  <label className="text-[10px] font-semibold" style={{ color: mutedColor }}>
                    WIP limit
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      step="1"
                      value={status.wipLimit ?? ''}
                      onChange={(event) => {
                        const value = event.target.value;
                        setStatuses((current) => current.map((item, itemIndex) => itemIndex === index
                          ? { ...item, wipLimit: value ? Number(value) : null }
                          : item));
                        setSaved(false);
                      }}
                      aria-label={`WIP limit for ${status.name}`}
                      placeholder="None"
                      className="mt-1 w-full rounded-lg border px-2 py-2 text-xs outline-none"
                      style={fieldStyle}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs" style={{ color: mutedColor }}>
                    <input
                      type="color"
                      value={status.color || '#64748b'}
                      onChange={(event) => {
                        const color = event.target.value;
                        setStatuses((current) => current.map((item, itemIndex) => itemIndex === index
                          ? { ...item, color }
                          : item));
                        setSaved(false);
                      }}
                      aria-label={`Color for ${status.name}`}
                      className="h-8 w-10 cursor-pointer rounded border p-0.5"
                      style={{ borderColor, background: surface }}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs" style={{ color: mutedColor }}>
                    <input
                      type="checkbox"
                      checked={status.isActive}
                      onChange={(event) => {
                        const isActive = event.target.checked;
                        setStatuses((current) => current.map((item, itemIndex) => itemIndex === index
                          ? { ...item, isActive }
                          : item));
                        setSaved(false);
                      }}
                      aria-label={`Active ${status.name} workflow column`}
                      style={{ accentColor: GREEN }}
                    />
                    Active
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setStatuses((current) => current.filter((_, itemIndex) => itemIndex !== index));
                      setSaved(false);
                    }}
                    aria-label={`Remove ${status.name} workflow column`}
                    className="rounded-md p-2 text-red-500 transition hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <p className="col-span-full text-[10px]" style={{ color: mutedColor }}>
                    ID: {status.statusId}
                  </p>
                </div>
              ))}
              <button
                type="button"
                onClick={addStatus}
                disabled={statuses.length >= 20}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50"
                style={{ color: textColor, borderColor }}
              >
                <Plus className="h-3.5 w-3.5" /> Add column
              </button>
            </div>
          ) : null}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-6" style={{ borderColor }}>
          <span className="text-xs" style={{ color: saved ? GREEN : mutedColor }}>
            {saved ? 'Changes saved' : 'Changes apply to everyone in this group.'}
          </span>
          <button
            type={activeTab === 'board' ? 'submit' : 'button'}
            form={activeTab === 'board' ? 'task-board-profile-form' : undefined}
            onClick={activeTab === 'workflow' ? saveWorkflow : undefined}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            style={{ background: 'var(--color-primary-background)' }}
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save changes
          </button>
        </footer>
      </section>
    </div>
  );
};

export default TaskBoardSettingsModal;

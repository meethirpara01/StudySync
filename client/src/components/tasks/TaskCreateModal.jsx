import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, Plus, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';

const priorities = ['highest', 'high', 'medium', 'low', 'lowest'];
const issueTypes = ['task', 'bug', 'story', 'epic'];
const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to create this ticket.';
const getId = (value) => value?._id?.toString() || value?.toString() || '';

const TaskCreateModal = ({
  groupId,
  members,
  statuses,
  sprints,
  permissions,
  initialStatusId,
  onClose,
  onCreated,
}) => {
  const { isDark } = useTheme();
  const [form, setForm] = useState({
    title: '',
    description: '',
    issueType: 'task',
    priority: 'medium',
    statusId: initialStatusId || statuses[0]?.statusId || '',
    assigneeId: '',
    labels: '',
    dueDate: '',
    startDate: '',
    estimatedEffort: '',
    actualEffort: '',
    sprintId: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const textColor = isDark ? '#f3f4f6' : '#17211a';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const surface = isDark ? '#171717' : '#fff';
  const fieldStyle = { color: textColor, background: surface, borderColor };
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSaving, onClose]);

  const submit = async (event) => {
    event.preventDefault();
    if (!form.title.trim() || isSaving) return;
    setIsSaving(true);
    setError('');
    const data = {
      title: form.title.trim(),
      description: form.description,
      issueType: form.issueType,
      labels: form.labels.split(',').map((label) => label.trim()).filter(Boolean),
      dueDate: form.dueDate || null,
      startDate: form.startDate || null,
      estimatedEffort: form.estimatedEffort === '' ? null : Number(form.estimatedEffort),
      actualEffort: form.actualEffort === '' ? null : Number(form.actualEffort),
    };
    if (permissions.canChangePriority) data.priority = form.priority;
    if (permissions.canChangeStatus && form.statusId) data.statusId = form.statusId;
    if (permissions.canAssignTicket) data.assigneeId = form.assigneeId || null;
    if (permissions.canManageSprint) data.sprintId = form.sprintId || null;

    try {
      const task = await taskService.createTask(groupId, data);
      onCreated(task);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = 'w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2';
  const ringStyle = { ...fieldStyle, '--tw-ring-color': 'var(--color-primary-ring)' };
  const selectMembers = members.map((member) => {
    const id = getId(member);
    return id ? {
      id,
      name: member?.name || member?.username || member?.email || `Member ${id.slice(-6)}`,
    } : null;
  }).filter(Boolean);

  return createPortal(
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-task-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <header className="flex items-center justify-between gap-3 border-b px-5 py-4" style={{ borderColor }}>
          <div>
            <h2 id="create-task-title" className="text-base font-bold">Create ticket</h2>
            <p className="mt-0.5 text-xs" style={{ color: mutedColor }}>Add details, ownership, and scheduling.</p>
          </div>
          <button type="button" onClick={onClose} disabled={isSaving} aria-label="Close create ticket" className="rounded-lg border p-2 disabled:opacity-50" style={{ borderColor }}>
            <X className="h-4 w-4" />
          </button>
        </header>
        <form onSubmit={submit} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-500">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
            Summary
            <input autoFocus value={form.title} onChange={(event) => update('title', event.target.value)} maxLength={200} required placeholder="What needs to be done?" className={`${inputClass} mt-1.5`} style={ringStyle} />
          </label>
          <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
            Description
            <textarea value={form.description} onChange={(event) => update('description', event.target.value)} maxLength={20000} rows={4} placeholder="Add context and acceptance criteria…" className={`${inputClass} mt-1.5 resize-y`} style={ringStyle} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold" style={{ color: mutedColor }}>
              Type
              <select value={form.issueType} onChange={(event) => update('issueType', event.target.value)} className={`${inputClass} mt-1.5 capitalize`} style={fieldStyle}>
                {issueTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            {permissions.canChangePriority && (
              <label className="text-xs font-semibold" style={{ color: mutedColor }}>
                Priority
                <select value={form.priority} onChange={(event) => update('priority', event.target.value)} className={`${inputClass} mt-1.5 capitalize`} style={fieldStyle}>
                  {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                </select>
              </label>
            )}
            {permissions.canChangeStatus && (
              <label className="text-xs font-semibold" style={{ color: mutedColor }}>
                Initial status
                <select value={form.statusId} onChange={(event) => update('statusId', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle}>
                  {statuses.map((status) => <option key={status.statusId} value={status.statusId}>{status.name}</option>)}
                </select>
              </label>
            )}
            {permissions.canAssignTicket && (
              <label className="text-xs font-semibold" style={{ color: mutedColor }}>
                Assignee
                <select value={form.assigneeId} onChange={(event) => update('assigneeId', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle}>
                  <option value="">Unassigned</option>
                  {selectMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </label>
            )}
            {permissions.canManageSprint && (
              <label className="text-xs font-semibold" style={{ color: mutedColor }}>
                Sprint
                <select value={form.sprintId} onChange={(event) => update('sprintId', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle}>
                  <option value="">No sprint</option>
                  {sprints.filter((sprint) => sprint.status !== 'completed').map((sprint) => (
                    <option key={sprint._id} value={sprint._id}>{sprint.name}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-xs font-semibold" style={{ color: mutedColor }}>
              Labels
              <input value={form.labels} onChange={(event) => update('labels', event.target.value)} maxLength={400} placeholder="comma, separated, labels" className={`${inputClass} mt-1.5`} style={fieldStyle} />
            </label>
            <label className="text-xs font-semibold" style={{ color: mutedColor }}>
              Due date
              <input type="date" value={form.dueDate} onChange={(event) => update('dueDate', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle} />
            </label>
            <label className="text-xs font-semibold" style={{ color: mutedColor }}>
              Start date
              <input type="date" value={form.startDate} onChange={(event) => update('startDate', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle} />
            </label>
            <label className="text-xs font-semibold" style={{ color: mutedColor }}>
              Estimated effort
              <input type="number" min="0" max="100000" step="0.5" value={form.estimatedEffort} onChange={(event) => update('estimatedEffort', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle} />
            </label>
            <label className="text-xs font-semibold" style={{ color: mutedColor }}>
              Actual effort
              <input type="number" min="0" max="100000" step="0.5" value={form.actualEffort} onChange={(event) => update('actualEffort', event.target.value)} className={`${inputClass} mt-1.5`} style={fieldStyle} />
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t pt-4" style={{ borderColor }}>
            <button type="button" onClick={onClose} disabled={isSaving} className="rounded-lg border px-3.5 py-2 text-xs font-semibold disabled:opacity-50" style={{ borderColor }}>
              Cancel
            </button>
            <button type="submit" disabled={!form.title.trim() || isSaving} className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ background: 'var(--color-primary-background)' }}>
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create ticket
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body
  );
};

export default TaskCreateModal;

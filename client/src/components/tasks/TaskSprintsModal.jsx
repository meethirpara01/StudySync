import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CalendarDays, Check, Loader2, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';
import socket from '../../sockets/socketClient';

const GREEN = 'var(--color-primary)';
const emptyForm = { name: '', goal: '', startDate: '', endDate: '' };
const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to update sprints.';

const formatDate = (date) => (date ? new Date(date).toLocaleDateString() : 'Not set');

const TaskSprintsModal = ({ groupId, canManageSprint, onClose }) => {
  const { isDark } = useTheme();
  const [sprints, setSprints] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingSprintId, setEditingSprintId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [workingSprintId, setWorkingSprintId] = useState(null);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [expandedSprintId, setExpandedSprintId] = useState(null);
  const [incompleteTasks, setIncompleteTasks] = useState({});
  const [loadingSprintId, setLoadingSprintId] = useState(null);
  const [movingTaskId, setMovingTaskId] = useState(null);

  const loadSprints = useCallback(async () => {
    try {
      const result = await taskService.listSprints(groupId);
      setSprints(result);
      setError('');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsLoading(false);
    }
  }, [groupId]);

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
    loadSprints();
    const handleSprintsUpdated = ({ groupId: eventGroupId } = {}) => {
      if (String(eventGroupId) === groupId) loadSprints();
    };
    socket.on('task:sprints:updated', handleSprintsUpdated);
    return () => socket.off('task:sprints:updated', handleSprintsUpdated);
  }, [groupId, loadSprints]);

  const startCreate = () => {
    setForm(emptyForm);
    setEditingSprintId(null);
    setShowForm(true);
    setError('');
  };

  const startEdit = (sprint) => {
    setForm({
      name: sprint.name || '',
      goal: sprint.goal || '',
      startDate: sprint.startDate ? new Date(sprint.startDate).toISOString().slice(0, 10) : '',
      endDate: sprint.endDate ? new Date(sprint.endDate).toISOString().slice(0, 10) : '',
    });
    setEditingSprintId(sprint._id);
    setShowForm(true);
    setError('');
  };

  const saveSprint = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || isSaving) return;
    setIsSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        goal: form.goal,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
      };
      if (editingSprintId) {
        await taskService.updateSprint(editingSprintId, payload);
      } else {
        await taskService.createSprint(groupId, payload);
      }
      setForm(emptyForm);
      setEditingSprintId(null);
      setShowForm(false);
      await loadSprints();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  const runSprintAction = async (sprint, action) => {
    setWorkingSprintId(sprint._id);
    setError('');
    try {
      if (action === 'start') await taskService.startSprint(sprint._id);
      if (action === 'complete') await taskService.completeSprint(sprint._id);
      if (action === 'delete') await taskService.deleteSprint(sprint._id);
      await loadSprints();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setWorkingSprintId(null);
    }
  };

  const toggleIncompleteTasks = async (sprint) => {
    if (expandedSprintId === sprint._id) {
      setExpandedSprintId(null);
      return;
    }
    setExpandedSprintId(sprint._id);
    if (incompleteTasks[sprint._id]) return;
    setLoadingSprintId(sprint._id);
    setError('');
    try {
      const tasks = [];
      let cursor = null;
      do {
        const result = await taskService.listTasks(groupId, {
          sprintId: sprint._id,
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        tasks.push(...result.tasks);
        cursor = result.nextCursor;
      } while (cursor);
      setIncompleteTasks((current) => ({
        ...current,
        [sprint._id]: tasks.filter((task) => task.statusId !== 'done'),
      }));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setExpandedSprintId(null);
    } finally {
      setLoadingSprintId(null);
    }
  };

  const moveIncompleteTask = async (task, sprintId) => {
    if (!canManageSprint || movingTaskId) return;
    setMovingTaskId(task._id);
    setError('');
    try {
      if (sprintId) {
        await taskService.updateTask(task._id, { sprintId });
      } else {
        await taskService.moveTaskToBacklog(task._id);
      }
      setIncompleteTasks((current) => ({
        ...current,
        [task.sprintId?._id || task.sprintId]: (current[task.sprintId?._id || task.sprintId] || [])
          .filter((item) => item._id !== task._id),
      }));
      await loadSprints();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setMovingTaskId(null);
    }
  };

  const textColor = isDark ? '#f3f4f6' : '#17211a';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const surface = isDark ? '#171717' : '#fff';
  const subtleSurface = isDark ? 'rgba(255,255,255,0.04)' : '#f7f7f7';
  const statusColors = { planned: '#64748b', active: GREEN, completed: '#2563eb' };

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
        aria-labelledby="task-sprints-title"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <header className="flex items-start justify-between gap-4 border-b px-4 py-3 sm:px-6" style={{ borderColor }}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="rounded-xl p-2" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="task-sprints-title" className="truncate text-base font-bold">Sprints</h2>
              <p className="text-xs" style={{ color: mutedColor }}>Plan work and track sprint progress.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close sprints" className="shrink-0 rounded-lg border p-2" style={{ borderColor }}>
            <X className="h-4 w-4" />
          </button>
        </header>

        {error && (
          <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm sm:mx-6" style={{ color: '#dc2626', borderColor: '#dc262655', background: '#dc262610' }}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
          {canManageSprint && !showForm && (
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white"
              style={{ background: 'var(--color-primary-background)' }}
            >
              <Plus className="h-4 w-4" /> Create sprint
            </button>
          )}

          {canManageSprint && showForm && (
            <form onSubmit={saveSprint} className="space-y-3 rounded-xl border p-4" style={{ borderColor, background: subtleSurface }}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold">{editingSprintId ? 'Edit sprint' : 'New sprint'}</h3>
                <button
                  type="button"
                  aria-label="Cancel sprint editing"
                  onClick={() => { setShowForm(false); setEditingSprintId(null); }}
                  className="rounded p-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Sprint name"
                maxLength={100}
                required
                aria-label="Sprint name"
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
                style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
              />
              <textarea
                value={form.goal}
                onChange={(event) => setForm((current) => ({ ...current, goal: event.target.value }))}
                placeholder="Sprint goal (optional)"
                maxLength={2000}
                rows={2}
                aria-label="Sprint goal"
                className="w-full resize-y rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
                style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold" style={{ color: mutedColor }}>
                  Start date
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ color: textColor, background: surface, borderColor }}
                  />
                </label>
                <label className="text-xs font-semibold" style={{ color: mutedColor }}>
                  End date
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ color: textColor, background: surface, borderColor }}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setEditingSprintId(null); }}
                  className="rounded-lg border px-3 py-2 text-xs font-semibold"
                  style={{ borderColor }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!form.name.trim() || isSaving}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  style={{ background: 'var(--color-primary-background)' }}
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {editingSprintId ? 'Save sprint' : 'Create sprint'}
                </button>
              </div>
            </form>
          )}

          {isLoading ? (
            <div className="flex justify-center gap-2 py-10 text-sm" style={{ color: mutedColor }}>
              <Loader2 className="h-4 w-4 animate-spin" style={{ color: GREEN }} />
              Loading sprints…
            </div>
          ) : sprints.length > 0 ? sprints.map((sprint) => (
            <article key={sprint._id} className="rounded-xl border p-4" style={{ borderColor, background: subtleSurface }}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold">{sprint.name}</h3>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold capitalize" style={{ color: statusColors[sprint.status], background: `${statusColors[sprint.status]}18` }}>
                      {sprint.status}
                    </span>
                  </div>
                  {sprint.goal && <p className="mt-1 break-words text-xs leading-5" style={{ color: mutedColor }}>{sprint.goal}</p>}
                  <p className="mt-2 text-[11px]" style={{ color: mutedColor }}>
                    {formatDate(sprint.startDate)} – {formatDate(sprint.endDate)} · {sprint.taskCount || 0} tickets
                    {sprint.status === 'completed' && ` · ${sprint.completedTaskCount || 0} completed`}
                  </p>
                </div>
                {canManageSprint && (
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {sprint.status === 'planned' && (
                      <>
                        <button type="button" onClick={() => startEdit(sprint)} aria-label={`Edit ${sprint.name}`} className="rounded-lg border p-2" style={{ borderColor }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => runSprintAction(sprint, 'start')}
                          disabled={workingSprintId === sprint._id}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-white disabled:opacity-60"
                          style={{ background: 'var(--color-primary-background)' }}
                        >
                          {workingSprintId === sprint._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                          Start
                        </button>
                        <button
                          type="button"
                          onClick={() => runSprintAction(sprint, 'delete')}
                          disabled={workingSprintId === sprint._id || sprint.taskCount > 0}
                          title={sprint.taskCount > 0 ? 'Unassign all tickets before deleting this sprint' : 'Delete sprint'}
                          aria-label={`Delete ${sprint.name}`}
                          className="rounded-lg border p-2 text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                          style={{ borderColor }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    {sprint.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => runSprintAction(sprint, 'complete')}
                        disabled={workingSprintId === sprint._id}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-white disabled:opacity-60"
                        style={{ background: 'var(--color-primary-background)' }}
                      >
                        {workingSprintId === sprint._id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Complete
                      </button>
                    )}
                  </div>
                )}
              </div>
              {sprint.status === 'completed' &&
                (sprint.taskCount || 0) > (sprint.completedTaskCount || 0) &&
                canManageSprint && (
                  <div className="mt-3 border-t pt-3" style={{ borderColor }}>
                    <button
                      type="button"
                      onClick={() => toggleIncompleteTasks(sprint)}
                      className="text-xs font-semibold"
                      style={{ color: GREEN }}
                    >
                      {expandedSprintId === sprint._id ? 'Hide' : 'Review'} incomplete tickets
                      {' '}({sprint.taskCount - (sprint.completedTaskCount || 0)})
                    </button>
                    {expandedSprintId === sprint._id && (
                      <div className="mt-3 space-y-2">
                        {loadingSprintId === sprint._id ? (
                          <p className="flex items-center gap-2 text-xs" style={{ color: mutedColor }}>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading tickets…
                          </p>
                        ) : (incompleteTasks[sprint._id] || []).length > 0 ? (
                          incompleteTasks[sprint._id].map((task) => (
                            <div key={task._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2" style={{ borderColor, background: surface }}>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold" style={{ color: GREEN }}>{task.ticketKey}</p>
                                <p className="truncate text-xs">{task.title}</p>
                              </div>
                              <select
                                value={sprint._id}
                                onChange={(event) => moveIncompleteTask(task, event.target.value)}
                                disabled={movingTaskId === task._id}
                                aria-label={`Move ${task.ticketKey} out of completed sprint`}
                                className="max-w-[200px] rounded-lg border px-2 py-1.5 text-[11px] outline-none disabled:opacity-60"
                                style={{ color: textColor, background: surface, borderColor }}
                              >
                                <option value={sprint._id} disabled>Choose destination…</option>
                                <option value="">Backlog (no sprint)</option>
                                {sprints.filter((option) => option._id !== sprint._id && option.status !== 'completed').map((option) => (
                                  <option key={option._id} value={option._id}>{option.name}</option>
                                ))}
                              </select>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs" style={{ color: mutedColor }}>No incomplete tickets remain.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
            </article>
          )) : (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm" style={{ color: mutedColor, borderColor }}>
              No sprints yet.
            </div>
          )}
        </div>
        {!canManageSprint && (
          <footer className="flex items-center gap-2 border-t px-4 py-3 text-xs" style={{ color: mutedColor, borderColor }}>
            <CalendarDays className="h-4 w-4" />
            Sprint management is restricted by your task-board permissions.
          </footer>
        )}
      </section>
    </div>,
    document.body
  );
};

export default TaskSprintsModal;

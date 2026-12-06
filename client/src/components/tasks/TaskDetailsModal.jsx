import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import {
  Activity,
  AlertCircle,
  Check,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';
import socket from '../../sockets/socketClient';

const GREEN = 'var(--color-primary)';
const priorities = ['highest', 'high', 'medium', 'low', 'lowest'];
const priorityColors = {
  highest: '#dc2626',
  high: '#ea580c',
  medium: '#ca8a04',
  low: '#2563eb',
  lowest: '#64748b',
};

const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Something went wrong. Please try again.';

const getId = (value) => value?._id?.toString() || value?.toString() || '';

const toDateInput = (value) => value ? new Date(value).toISOString().slice(0, 10) : '';

const taskToForm = (task) => ({
  title: task.title || '',
  description: task.description || '',
  issueType: task.issueType || 'task',
  priority: task.priority || 'medium',
  assigneeId: getId(task.assigneeId),
  labels: (task.labels || []).join(', '),
  dueDate: toDateInput(task.dueDate),
  startDate: toDateInput(task.startDate),
  estimatedEffort: task.estimatedEffort ?? '',
  actualEffort: task.actualEffort ?? '',
});

const TaskDetailsModal = ({
  groupId,
  task: initialTask,
  permissions,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
}) => {
  const { isDark } = useTheme();
  const { user } = useSelector((state) => state.auth);
  const { currentGroup } = useSelector((state) => state.groups);
  const [task, setTask] = useState(initialTask);
  const [comments, setComments] = useState([]);
  const [sprints, setSprints] = useState([]);
  const [subtasks, setSubtasks] = useState([]);
  const [openedSubtask, setOpenedSubtask] = useState(null);
  const [commentCursor, setCommentCursor] = useState(null);
  const [activities, setActivities] = useState([]);
  const [activityCursor, setActivityCursor] = useState(null);
  const [loadingError, setLoadingError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(() => taskToForm(initialTask));
  const [commentBody, setCommentBody] = useState('');
  const [commentMentions, setCommentMentions] = useState([]);
  const [commentError, setCommentError] = useState('');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [editingCommentMentions, setEditingCommentMentions] = useState([]);
  const [isSendingComment, setIsSendingComment] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [subtaskError, setSubtaskError] = useState('');
  const [isCreatingSubtask, setIsCreatingSubtask] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [isUpdatingSprint, setIsUpdatingSprint] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [actionError, setActionError] = useState('');
  const [activePanel, setActivePanel] = useState('comments');

  const userId = getId(user);
  const isReporter = getId(task.reporterId) === userId;
  const isAssignee = getId(task.assigneeId) === userId;
  const canEdit = permissions.canEditAnyTicket ||
    (permissions.canEditOwnTicket && isReporter) ||
    (permissions.canEditAssignedTicket && isAssignee);
  const canDelete = permissions.canDeleteAnyTicket ||
    (permissions.canDeleteOwnTicket && isReporter);
  const groupMembers = currentGroup?._id === groupId ? currentGroup.members || [] : [];
  const canDeleteComment = (comment) =>
    permissions.canDeleteAnyComment ||
    (permissions.canDeleteOwnComment && getId(comment.authorId) === userId);
  const canEditComment = (comment) =>
    permissions.canEditAnyComment ||
    (permissions.canEditOwnComment && getId(comment.authorId) === userId);
  const mentionMembers = groupMembers.map((member) => {
    const id = getId(member);
    return id ? {
      id,
      name: member?.name || member?.username || member?.email || `Member ${id.slice(-6)}`,
    } : null;
  }).filter(Boolean);

  const renderMentionPicker = (selectedIds, updateSelected) => (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <select
        value=""
        onChange={(event) => {
          const memberId = event.target.value;
          if (memberId && !selectedIds.includes(memberId)) {
            updateSelected([...selectedIds, memberId]);
          }
        }}
        aria-label="Mention a group member"
        className="max-w-[220px] rounded-lg border px-2.5 py-1.5 text-xs outline-none"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <option value="">Mention a member…</option>
        {mentionMembers.map((member) => (
          <option key={member.id} value={member.id}>{member.name}</option>
        ))}
      </select>
      {selectedIds.map((memberId) => {
        const member = mentionMembers.find((item) => item.id === memberId);
        return (
          <button
            key={memberId}
            type="button"
            onClick={() => updateSelected(selectedIds.filter((id) => id !== memberId))}
            className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
            style={{ color: GREEN, background: 'var(--color-primary-tint)' }}
            aria-label={`Remove mention for ${member?.name || 'member'}`}
          >
            @{member?.name || `Member ${memberId.slice(-6)}`} ×
          </button>
        );
      })}
    </div>
  );

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadingError('');

    Promise.all([
      taskService.getTask(initialTask._id, { signal: controller.signal }),
      taskService.listComments(initialTask._id, { limit: 100, signal: controller.signal }),
      taskService.listActivity(initialTask._id, { limit: 100, signal: controller.signal }),
      taskService.listSprints(groupId, { signal: controller.signal }),
      taskService.listTasks(groupId, {
        parentTaskId: initialTask._id,
        limit: 100,
        signal: controller.signal,
      }),
    ])
      .then(([taskResult, commentResult, activityResult, sprintResult, subtaskResult]) => {
        if (controller.signal.aborted) return;
        const freshTask = taskResult.task;
        setTask(freshTask);
        setForm(taskToForm(freshTask));
        setComments(commentResult.comments);
        setCommentCursor(commentResult.nextCursor);
        setActivities(activityResult.activities);
        setActivityCursor(activityResult.nextCursor);
        setSprints(sprintResult);
        setSubtasks(subtaskResult.tasks);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadingError(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [groupId, initialTask._id]);

  useEffect(() => {
    setTask(initialTask);
    if (!isEditing) {
      setForm(taskToForm(initialTask));
    }
  }, [initialTask, isEditing]);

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
    const refreshActivity = () => {
      taskService.listActivity(initialTask._id, { limit: 100 })
        .then((result) => {
          setActivities(result.activities);
          setActivityCursor(result.nextCursor);
        })
        .catch((error) => setActionError(getErrorMessage(error)));
    };
    const handleCommentCreated = ({ groupId: eventGroupId, taskId, comment } = {}) => {
      if (String(eventGroupId) !== groupId || taskId !== initialTask._id || !comment?._id) return;
      setComments((current) => current.some((item) => item._id === comment._id)
        ? current
        : [comment, ...current]);
      refreshActivity();
    };
    const handleSubtaskCreated = ({ groupId: eventGroupId, task: createdTask } = {}) => {
      if (String(eventGroupId) !== groupId ||
        getId(createdTask?.parentTaskId) !== initialTask._id) return;
      setSubtasks((current) => current.some((item) => item._id === createdTask._id)
        ? current
        : [createdTask, ...current]);
    };
    const handleCommentDeleted = ({ groupId: eventGroupId, taskId, commentId } = {}) => {
      if (String(eventGroupId) !== groupId || taskId !== initialTask._id || !commentId) return;
      setComments((current) => current.filter((item) => item._id !== commentId));
      refreshActivity();
    };
    const handleCommentUpdated = ({ groupId: eventGroupId, taskId, comment } = {}) => {
      if (String(eventGroupId) !== groupId || taskId !== initialTask._id || !comment?._id) return;
      setComments((current) => current.map((item) =>
        item._id === comment._id ? comment : item
      ));
      refreshActivity();
    };
    const handleTaskUpdated = ({ groupId: eventGroupId, task } = {}) => {
      if (String(eventGroupId) !== groupId || !task?._id) return;
      if (task._id === initialTask._id) {
        setTask(task);
        onTaskUpdated(task);
        refreshActivity();
      }
      setSubtasks((current) => {
        if (getId(task.parentTaskId) !== initialTask._id) {
          return current.filter((item) => item._id !== task._id);
        }
        return current.some((item) => item._id === task._id)
          ? current.map((item) => item._id === task._id ? task : item)
          : [task, ...current];
      });
    };
    const handleTaskDeleted = ({ groupId: eventGroupId, taskId, parentTaskId } = {}) => {
      if (String(eventGroupId) !== groupId || getId(parentTaskId) !== initialTask._id) return;
      setSubtasks((current) => current.filter((item) => item._id !== taskId));
    };
    const handleSprintsUpdated = ({ groupId: eventGroupId } = {}) => {
      if (String(eventGroupId) !== groupId) return;
      taskService.listSprints(groupId)
        .then(setSprints)
        .catch((error) => setActionError(getErrorMessage(error)));
    };

    socket.on('task:comment:created', handleCommentCreated);
    socket.on('task:created', handleSubtaskCreated);
    socket.on('task:comment:deleted', handleCommentDeleted);
    socket.on('task:comment:updated', handleCommentUpdated);
    socket.on('task:updated', handleTaskUpdated);
    socket.on('task:deleted', handleTaskDeleted);
    socket.on('task:sprints:updated', handleSprintsUpdated);
    return () => {
      socket.off('task:comment:created', handleCommentCreated);
      socket.off('task:created', handleSubtaskCreated);
      socket.off('task:comment:deleted', handleCommentDeleted);
      socket.off('task:comment:updated', handleCommentUpdated);
      socket.off('task:updated', handleTaskUpdated);
      socket.off('task:deleted', handleTaskDeleted);
      socket.off('task:sprints:updated', handleSprintsUpdated);
    };
  }, [groupId, initialTask._id, onTaskUpdated]);

  const refreshActivity = async () => {
    const result = await taskService.listActivity(task._id, { limit: 100 });
    setActivities(result.activities);
    setActivityCursor(result.nextCursor);
  };

  const loadMore = async () => {
    const cursor = activePanel === 'comments' ? commentCursor : activityCursor;
    if (!cursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setActionError('');
    try {
      if (activePanel === 'comments') {
        const result = await taskService.listComments(task._id, { limit: 100, cursor });
        setComments((current) => [...current, ...result.comments]);
        setCommentCursor(result.nextCursor);
      } else {
        const result = await taskService.listActivity(task._id, { limit: 100, cursor });
        setActivities((current) => [...current, ...result.activities]);
        setActivityCursor(result.nextCursor);
      }
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const saveTask = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    const updates = {};
    if (form.title.trim() !== task.title) updates.title = form.title.trim();
    if (form.description !== (task.description || '')) updates.description = form.description;
    if (form.issueType !== task.issueType) updates.issueType = form.issueType;
    if (permissions.canChangePriority && form.priority !== task.priority) {
      updates.priority = form.priority;
    }
    if (permissions.canAssignTicket && form.assigneeId !== getId(task.assigneeId)) {
      updates.assigneeId = form.assigneeId || null;
    }
    const labels = form.labels.split(',').map((label) => label.trim()).filter(Boolean);
    if (JSON.stringify(labels) !== JSON.stringify(task.labels || [])) updates.labels = labels;
    if (form.dueDate !== toDateInput(task.dueDate)) updates.dueDate = form.dueDate || null;
    if (form.startDate !== toDateInput(task.startDate)) updates.startDate = form.startDate || null;
    if (String(form.estimatedEffort) !== String(task.estimatedEffort ?? '')) {
      updates.estimatedEffort = form.estimatedEffort === '' ? null : form.estimatedEffort;
    }
    if (String(form.actualEffort) !== String(task.actualEffort ?? '')) {
      updates.actualEffort = form.actualEffort === '' ? null : form.actualEffort;
    }
    if (!Object.keys(updates).length) {
      setIsEditing(false);
      return;
    }

    setIsSaving(true);
    setActionError('');
    let saved = false;
    try {
      const updatedTask = await taskService.updateTask(task._id, updates);
      setTask(updatedTask);
      setForm(taskToForm(updatedTask));
      setIsEditing(false);
      onTaskUpdated(updatedTask);
      saved = true;
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
    if (saved) {
      try {
        await refreshActivity();
      } catch (error) {
        setActionError(getErrorMessage(error));
      }
    }
  };

  const sendComment = async (event) => {
    event.preventDefault();
    if (!commentBody.trim() || isSendingComment) return;
    setIsSendingComment(true);
    setCommentError('');
    let created = false;
    try {
      const comment = await taskService.addComment(task._id, commentBody.trim(), commentMentions);
      setComments((current) => current.some((item) => item._id === comment._id)
        ? current
        : [comment, ...current]);
      setCommentBody('');
      setCommentMentions([]);
      created = true;
    } catch (error) {
      setCommentError(getErrorMessage(error));
    } finally {
      setIsSendingComment(false);
    }
    if (created) {
      try {
        await refreshActivity();
      } catch (error) {
        setActionError(getErrorMessage(error));
      }
    }
  };

  const startCommentEdit = (comment) => {
    setEditingCommentId(comment._id);
    setEditingCommentBody(comment.body);
    setEditingCommentMentions((comment.mentions || []).map(getId).filter(Boolean));
    setActionError('');
  };

  const cancelCommentEdit = () => {
    setEditingCommentId(null);
    setEditingCommentBody('');
    setEditingCommentMentions([]);
  };

  const saveCommentEdit = async (commentId) => {
    if (!editingCommentBody.trim()) return;
    setActionError('');
    try {
      const updatedComment = await taskService.updateComment(
        task._id,
        commentId,
        editingCommentBody.trim(),
        editingCommentMentions
      );
      setComments((current) => current.map((comment) =>
        comment._id === commentId ? updatedComment : comment
      ));
      cancelCommentEdit();
      await refreshActivity();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const createSubtask = async (event) => {
    event.preventDefault();
    const title = subtaskTitle.trim();
    if (!title || isCreatingSubtask) return;
    setIsCreatingSubtask(true);
    setSubtaskError('');
    try {
      const createdTask = await taskService.createTask(groupId, {
        title,
        issueType: 'subtask',
        parentTaskId: task._id,
      });
      setSubtasks((current) => current.some((item) => item._id === createdTask._id)
        ? current
        : [createdTask, ...current]);
      setSubtaskTitle('');
    } catch (error) {
      setSubtaskError(getErrorMessage(error));
    } finally {
      setIsCreatingSubtask(false);
    }
  };

  const removeComment = async (commentId) => {
    setActionError('');
    try {
      await taskService.deleteComment(task._id, commentId);
      setComments((current) => current.filter((comment) => comment._id !== commentId));
    } catch (error) {
      setActionError(getErrorMessage(error));
      return;
    }
    try {
      await refreshActivity();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const changeSprint = async (sprintId) => {
    if (isUpdatingSprint || !permissions.canManageSprint) return;
    setIsUpdatingSprint(true);
    setActionError('');
    let updated = false;
    try {
      const updatedTask = await taskService.updateTask(task._id, { sprintId: sprintId || null });
      setTask(updatedTask);
      onTaskUpdated(updatedTask);
      updated = true;
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsUpdatingSprint(false);
    }
    if (updated) {
      try {
        await refreshActivity();
      } catch (error) {
        setActionError(getErrorMessage(error));
      }
    }
  };

  const deleteTicket = async () => {
    if (!canDelete || isDeleting) return;
    if (!window.confirm(`Delete ${task.ticketKey}? This ticket will be removed from the board.`)) return;
    setIsDeleting(true);
    setActionError('');
    try {
      await taskService.deleteTask(task._id);
      onTaskDeleted(task._id);
    } catch (error) {
      setActionError(getErrorMessage(error));
      setIsDeleting(false);
    }
  };

  const uploadAttachment = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || isUploadingAttachment) return;
    setIsUploadingAttachment(true);
    setActionError('');
    try {
      const result = await taskService.uploadTaskAttachment(task._id, file);
      setTask(result.task);
      onTaskUpdated(result.task);
      await refreshActivity();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const removeAttachment = async (fileId) => {
    setActionError('');
    try {
      const result = await taskService.removeTaskAttachment(task._id, fileId);
      setTask(result.task);
      onTaskUpdated(result.task);
      await refreshActivity();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const textColor = isDark ? '#f3f4f6' : '#17211a';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const surface = isDark ? '#171717' : '#fff';
  const subtleSurface = isDark ? 'rgba(255,255,255,0.04)' : '#f7f7f7';

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-2 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-details-title"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <header className="flex items-start justify-between gap-4 border-b px-4 py-3 sm:px-6" style={{ borderColor }}>
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-wide" style={{ color: GREEN }}>{task.ticketKey}</p>
            <h2 id="task-details-title" className="mt-1 truncate text-lg font-bold sm:text-xl">
              {task.title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canDelete && (
              <button
                type="button"
                onClick={deleteTicket}
                disabled={isDeleting}
                aria-label={`Delete ${task.ticketKey}`}
                title="Delete ticket"
                className="rounded-lg border p-2 text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
                style={{ borderColor }}
              >
                {isDeleting
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <Trash2 className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket details"
              className="rounded-lg border p-2 transition hover:opacity-70"
              style={{ borderColor }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {(loadingError || actionError) && (
          <div role="alert" className="mx-4 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm sm:mx-6" style={{ color: '#dc2626', borderColor: '#dc262655', background: '#dc262610' }}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{loadingError || actionError}</span>
          </div>
        )}

        {isLoading ? (
          <div className="flex min-h-[280px] flex-1 items-center justify-center gap-3" style={{ color: mutedColor }}>
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: GREEN }} />
            <span className="text-sm">Loading ticket details…</span>
          </div>
        ) : loadingError ? (
          <div className="flex min-h-[180px] flex-1 items-center justify-center p-6 text-center text-sm" style={{ color: mutedColor }}>
            Ticket information could not be loaded.
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1.05fr)_minmax(320px,0.95fr)] md:overflow-hidden">
            <div className="border-b p-4 sm:p-6 md:overflow-y-auto md:border-b-0 md:border-r" style={{ borderColor }}>
              <div className="mb-5 flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold">Ticket details</h3>
                {canEdit && !isEditing && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition hover:opacity-75"
                    style={{ color: textColor, borderColor }}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                )}
              </div>

              {isEditing ? (
                <form onSubmit={saveTask} className="space-y-4">
                  <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                    Title
                    <input
                      autoFocus
                      value={form.title}
                      maxLength={200}
                      onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                      className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2"
                      style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
                    />
                  </label>
                  <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                    Description
                    <textarea
                      value={form.description}
                      maxLength={20000}
                      rows={7}
                      onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                      className="mt-1.5 w-full resize-y rounded-lg border px-3 py-2.5 text-sm leading-6 outline-none focus:ring-2"
                      style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
                    />
                  </label>
                  <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                    Issue type
                    <select
                      value={form.issueType}
                      onChange={(event) => setForm((current) => ({ ...current, issueType: event.target.value }))}
                      className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm capitalize outline-none"
                      style={{ color: textColor, background: surface, borderColor }}
                    >
                      {['task', 'bug', 'story', 'epic', 'subtask']
                        .filter((issueType) => issueType !== 'subtask' || task.issueType === 'subtask')
                        .map((issueType) => (
                        <option key={issueType} value={issueType}>{issueType}</option>
                        ))}
                    </select>
                  </label>
                  {permissions.canChangePriority && (
                    <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                      Priority
                      <select
                        value={form.priority}
                        onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}
                        className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                        style={{ color: textColor, background: surface, borderColor }}
                      >
                        {priorities.map((priority) => (
                          <option key={priority} value={priority}>{priority}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {permissions.canAssignTicket && (
                    <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                      Assignee
                      <select
                        value={form.assigneeId}
                        onChange={(event) => setForm((current) => ({ ...current, assigneeId: event.target.value }))}
                        className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                        style={{ color: textColor, background: surface, borderColor }}
                      >
                        <option value="">Unassigned</option>
                        {groupMembers.map((member) => {
                          const memberId = getId(member);
                          if (!memberId) return null;
                          return (
                            <option key={memberId} value={memberId}>
                              {member?.name || member?.email || `Member ${memberId.slice(-6)}`}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  )}
                  <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                    Labels
                    <input
                      value={form.labels}
                      onChange={(event) => setForm((current) => ({ ...current, labels: event.target.value }))}
                      maxLength={820}
                      placeholder="Add labels separated by commas"
                      className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2"
                      style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                      Start date
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
                        className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                        style={{ color: textColor, background: surface, borderColor }}
                      />
                    </label>
                    <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                      Due date
                      <input
                        type="date"
                        value={form.dueDate}
                        onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))}
                        className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                        style={{ color: textColor, background: surface, borderColor }}
                      />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                      Estimated effort
                      <input
                        type="number"
                        min="0"
                        max="100000"
                        step="any"
                        value={form.estimatedEffort}
                        onChange={(event) => setForm((current) => ({ ...current, estimatedEffort: event.target.value }))}
                        className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                        style={{ color: textColor, background: surface, borderColor }}
                      />
                    </label>
                    <label className="block text-xs font-semibold" style={{ color: mutedColor }}>
                      Actual effort
                      <input
                        type="number"
                        min="0"
                        max="100000"
                        step="any"
                        value={form.actualEffort}
                        onChange={(event) => setForm((current) => ({ ...current, actualEffort: event.target.value }))}
                        className="mt-1.5 w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                        style={{ color: textColor, background: surface, borderColor }}
                      />
                    </label>
                  </div>
                  {actionError && <p role="alert" className="text-sm text-red-500">{actionError}</p>}
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setForm(taskToForm(task));
                        setIsEditing(false);
                        setActionError('');
                      }}
                      className="rounded-lg border px-3 py-2 text-xs font-semibold"
                      style={{ borderColor }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving || !form.title.trim()}
                      className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                      style={{ background: 'var(--color-primary-background)' }}
                    >
                      {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save changes
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6" style={{ color: task.description ? textColor : mutedColor }}>
                    {task.description || 'No description has been added.'}
                  </p>
                  <section className="mt-5 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h4 className="text-xs font-bold">Attachments ({task.attachments?.length || 0})</h4>
                      {permissions.canUploadAttachment && (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition hover:opacity-75" style={{ borderColor }}>
                          {isUploadingAttachment
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <Plus className="h-3.5 w-3.5" />}
                          {isUploadingAttachment ? 'Uploading…' : 'Add file'}
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                            onChange={uploadAttachment}
                            disabled={isUploadingAttachment}
                            aria-label="Upload ticket attachment"
                            className="sr-only"
                          />
                        </label>
                      )}
                    </div>
                    <div className="space-y-2">
                      {(task.attachments || []).map((attachment) => {
                        const canRemove = permissions.canDeleteAnyTicket ||
                          (permissions.canUploadAttachment && getId(attachment.uploadedBy) === userId);
                        return (
                          <div key={attachment.fileId} className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-2" style={{ borderColor, background: surface }}>
                            <a
                              href={attachment.url}
                              download={attachment.name}
                              className="min-w-0 truncate text-xs font-semibold hover:underline"
                              style={{ color: GREEN }}
                            >
                              {attachment.name}
                              <span className="ml-1.5 font-normal" style={{ color: mutedColor }}>
                                ({Math.max(1, Math.round(attachment.size / 1024))} KB)
                              </span>
                            </a>
                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => removeAttachment(attachment.fileId)}
                                aria-label={`Remove ${attachment.name}`}
                                className="shrink-0 rounded-md p-1.5 text-red-500 transition hover:bg-red-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {!task.attachments?.length && (
                        <p className="text-xs" style={{ color: mutedColor }}>
                          No files attached. PDF and common image files up to 10 MB are supported.
                        </p>
                      )}
                    </div>
                  </section>
                  {task.parentTaskId && (
                    <section className="mt-3 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Parent ticket</p>
                      <p className="mt-1 text-sm font-semibold">
                        {task.parentTaskId.ticketKey} · {task.parentTaskId.title}
                      </p>
                    </section>
                  )}
                  {task.issueType !== 'subtask' && (
                    <section className="mt-3 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold">Subtasks ({subtasks.length})</h4>
                      </div>
                      {permissions.canCreateTicket && (
                        <form onSubmit={createSubtask} className="mb-3 flex gap-2">
                          <input
                            value={subtaskTitle}
                            onChange={(event) => setSubtaskTitle(event.target.value)}
                            maxLength={200}
                            placeholder="Add a subtask…"
                            aria-label="New subtask title"
                            className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-xs outline-none focus:ring-2"
                            style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
                          />
                          <button
                            type="submit"
                            disabled={!subtaskTitle.trim() || isCreatingSubtask}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                            style={{ background: 'var(--color-primary-background)' }}
                          >
                            {isCreatingSubtask ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                            Add
                          </button>
                        </form>
                      )}
                      {subtaskError && <p role="alert" className="mb-2 text-xs text-red-500">{subtaskError}</p>}
                      <div className="space-y-1.5">
                        {subtasks.map((subtask) => (
                          <button
                            key={subtask._id}
                            type="button"
                            onClick={() => setOpenedSubtask(subtask)}
                            className="flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition hover:opacity-75"
                            style={{ borderColor, background: surface }}
                          >
                            <span className="shrink-0 font-bold" style={{ color: GREEN }}>{subtask.ticketKey}</span>
                            <span className="min-w-0 flex-1 truncate font-medium">{subtask.title}</span>
                            <span className="shrink-0 capitalize" style={{ color: mutedColor }}>
                              {subtask.statusId.replaceAll('_', ' ')}
                            </span>
                          </button>
                        ))}
                        {subtasks.length === 0 && (
                          <p className="text-xs" style={{ color: mutedColor }}>No subtasks yet.</p>
                        )}
                      </div>
                    </section>
                  )}
                  <dl className="mt-6 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Status</dt>
                      <dd className="mt-1 text-sm font-semibold">{task.statusId.replaceAll('_', ' ')}</dd>
                    </div>
                    <div className="rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Priority</dt>
                      <dd className="mt-1 text-sm font-semibold capitalize" style={{ color: priorityColors[task.priority] || textColor }}>{task.priority}</dd>
                    </div>
                    <div className="rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Type</dt>
                      <dd className="mt-1 text-sm font-semibold capitalize">{task.issueType}</dd>
                    </div>
                    <div className="rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Reporter</dt>
                      <dd className="mt-1 truncate text-sm font-semibold">{task.reporterId?.name || 'Group member'}</dd>
                    </div>
                    <div className="col-span-2 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Assignee</dt>
                      <dd className="mt-1 truncate text-sm font-semibold">{task.assigneeId?.name || 'Unassigned'}</dd>
                    </div>
                    <div className="col-span-2 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Sprint</dt>
                      {permissions.canManageSprint ? (
                        <select
                          value={getId(task.sprintId)}
                          onChange={(event) => changeSprint(event.target.value)}
                          disabled={isUpdatingSprint}
                          aria-label="Assign ticket to sprint"
                          className="mt-1.5 w-full rounded-lg border px-2.5 py-2 text-sm outline-none disabled:opacity-60"
                          style={{ color: textColor, background: surface, borderColor }}
                        >
                          <option value="">No sprint</option>
                          {sprints.map((sprint) => (
                            <option key={sprint._id} value={sprint._id} disabled={sprint.status === 'completed'}>
                              {sprint.name}{sprint.status === 'completed' ? ' (completed)' : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <dd className="mt-1 text-sm font-semibold">{task.sprintId?.name || 'No sprint assigned'}</dd>
                      )}
                    </div>
                    <div className="col-span-2 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Schedule</dt>
                      <dd className="mt-1 text-sm font-semibold">
                        {task.startDate ? `Starts ${new Date(task.startDate).toLocaleDateString()}` : 'No start date'}
                        {' · '}
                        {task.dueDate ? `Due ${new Date(task.dueDate).toLocaleDateString()}` : 'No due date'}
                      </dd>
                    </div>
                    {(task.estimatedEffort != null || task.actualEffort != null) && (
                      <div className="col-span-2 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Effort</dt>
                        <dd className="mt-1 text-sm font-semibold">
                          Estimated {task.estimatedEffort ?? '—'} · Actual {task.actualEffort ?? '—'}
                        </dd>
                      </div>
                    )}
                    {task.labels?.length > 0 && (
                      <div className="col-span-2 rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>Labels</dt>
                        <dd className="mt-2 flex flex-wrap gap-1.5">
                          {task.labels.map((label) => (
                            <span key={label} className="rounded-md px-2 py-1 text-[11px] font-semibold" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>
                              {label}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                  </dl>
                </>
              )}
            </div>

            <div className="flex min-h-[420px] min-w-0 flex-col p-4 sm:p-6 md:min-h-0 md:overflow-hidden">
              <div className="mb-4 flex gap-1 rounded-lg p-1" style={{ background: subtleSurface }}>
                <button
                  type="button"
                  onClick={() => setActivePanel('comments')}
                  className="flex flex-1 items-center justify-center gap-2 rounded-md px-2 py-2 text-xs font-semibold transition"
                  style={{
                    color: activePanel === 'comments' ? textColor : mutedColor,
                    background: activePanel === 'comments' ? surface : 'transparent',
                    boxShadow: activePanel === 'comments' ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                  }}
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Comments ({comments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel('activity')}
                  className="flex flex-1 items-center justify-center gap-2 rounded-md px-2 py-2 text-xs font-semibold transition"
                  style={{
                    color: activePanel === 'activity' ? textColor : mutedColor,
                    background: activePanel === 'activity' ? surface : 'transparent',
                    boxShadow: activePanel === 'activity' ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                  }}
                >
                  <Activity className="h-3.5 w-3.5" /> Activity
                </button>
              </div>

              {activePanel === 'comments' ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  {permissions.canComment && (
                    <form onSubmit={sendComment} className="mb-3">
                      <textarea
                        value={commentBody}
                        onChange={(event) => setCommentBody(event.target.value)}
                        maxLength={5000}
                        rows={3}
                        placeholder="Write a comment…"
                        aria-label="Write a ticket comment"
                        className="w-full resize-y rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2"
                        style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
                      />
                      {renderMentionPicker(commentMentions, setCommentMentions)}
                      <div className="mt-2 flex items-center justify-between gap-3">
                        {commentError
                          ? <p role="alert" className="text-xs text-red-500">{commentError}</p>
                          : <span className="text-[11px]" style={{ color: mutedColor }}>Up to 5,000 characters</span>}
                        <button
                          type="submit"
                          disabled={!commentBody.trim() || isSendingComment}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                          style={{ background: 'var(--color-primary-background)' }}
                        >
                          {isSendingComment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          Comment
                        </button>
                      </div>
                    </form>
                  )}
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                    {comments.map((comment) => (
                      <article key={comment._id} className="rounded-lg border p-3" style={{ borderColor, background: subtleSurface }}>
                        <div className="mb-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">{comment.authorId?.name || 'Group member'}</p>
                            <time className="text-[10px]" style={{ color: mutedColor }}>
                              {new Date(comment.createdAt).toLocaleString()}
                            </time>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {canEditComment(comment) && editingCommentId !== comment._id && (
                              <button
                                type="button"
                                onClick={() => startCommentEdit(comment)}
                                aria-label="Edit comment"
                                className="rounded-md p-1.5 transition hover:bg-black/5"
                                style={{ color: mutedColor }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteComment(comment) && (
                              <button
                                type="button"
                                onClick={() => removeComment(comment._id)}
                                aria-label="Delete comment"
                                className="rounded-md p-1.5 text-red-500 transition hover:bg-red-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {editingCommentId === comment._id ? (
                          <div className="space-y-2">
                            <textarea
                              value={editingCommentBody}
                              onChange={(event) => setEditingCommentBody(event.target.value)}
                              maxLength={5000}
                              rows={3}
                              aria-label="Edit ticket comment"
                              className="w-full resize-y rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
                              style={{ color: textColor, background: surface, borderColor, '--tw-ring-color': 'var(--color-primary-ring)' }}
                            />
                            {renderMentionPicker(editingCommentMentions, setEditingCommentMentions)}
                            <div className="flex justify-end gap-2">
                              <button type="button" onClick={cancelCommentEdit} className="rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold" style={{ borderColor }}>
                                Cancel
                              </button>
                              <button type="button" onClick={() => saveCommentEdit(comment._id)} disabled={!editingCommentBody.trim()} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"                               style={{ background: 'var(--color-primary-background)' }}>
                                <Check className="h-3 w-3" /> Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="whitespace-pre-wrap break-words text-sm leading-5">{comment.body}</p>
                            {comment.mentions?.length > 0 && (
                              <p className="mt-2 text-[10px]" style={{ color: GREEN }}>
                                Mentioned: {comment.mentions.map((member) => member.name || 'Group member').join(', ')}
                              </p>
                            )}
                          </>
                        )}
                      </article>
                    ))}
                    {comments.length === 0 && (
                      <p className="py-8 text-center text-sm" style={{ color: mutedColor }}>
                        No comments yet. Start the discussion.
                      </p>
                    )}
                    {commentCursor && (
                      <button
                        type="button"
                        onClick={loadMore}
                        disabled={isLoadingMore}
                        className="w-full rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-60"
                        style={{ color: textColor, borderColor }}
                      >
                        {isLoadingMore ? 'Loading…' : 'Load older comments'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
                  {activities.map((activity) => (
                    <div key={activity._id} className="relative flex gap-3">
                      <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>
                        <Activity className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 border-b pb-3" style={{ borderColor }}>
                        <p className="text-xs leading-5">
                          <span className="font-bold">{activity.actorId?.name || 'Group member'}</span>
                          {' '}
                          {activity.action === 'ticket_created' && 'created this ticket'}
                          {activity.action === 'ticket_deleted' && 'deleted this ticket'}
                          {activity.action === 'comment_added' && 'added a comment'}
                          {activity.action === 'comment_deleted' && 'deleted a comment'}
                          {activity.action === 'attachment_added' && 'attached a file'}
                          {activity.action === 'attachment_removed' && 'removed an attachment'}
                          {activity.action === 'ticket_updated' && 'updated ticket details'}
                        </p>
                        {activity.changes?.length > 0 && (
                          <ul className="mt-1.5 space-y-1">
                            {activity.changes.map((change, index) => (
                              <li key={`${change.field}-${index}`} className="break-words text-[11px]" style={{ color: mutedColor }}>
                                <span className="font-semibold capitalize">{change.field.replaceAll(/([A-Z])/g, ' $1').replaceAll('_', ' ')}</span>
                                {': '}
                                <span>{change.fromValue || '—'}</span>
                                {' → '}
                                <span>{change.toValue || '—'}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        <time className="mt-1 block text-[10px]" style={{ color: mutedColor }}>
                          {new Date(activity.createdAt).toLocaleString()}
                        </time>
                      </div>
                    </div>
                  ))}
                  {activities.length === 0 && (
                    <p className="py-8 text-center text-sm" style={{ color: mutedColor }}>
                      Activity will appear here as the ticket changes.
                    </p>
                  )}
                  {activityCursor && (
                    <button
                      type="button"
                      onClick={loadMore}
                      disabled={isLoadingMore}
                      className="w-full rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-60"
                      style={{ color: textColor, borderColor }}
                    >
                      {isLoadingMore ? 'Loading…' : 'Load older activity'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
      {openedSubtask && (
        <TaskDetailsModal
          key={openedSubtask._id}
          groupId={groupId}
          task={openedSubtask}
          permissions={permissions}
          onClose={() => setOpenedSubtask(null)}
          onTaskUpdated={(updatedSubtask) => {
            setSubtasks((current) => current.map((item) =>
              item._id === updatedSubtask._id ? updatedSubtask : item
            ));
            setOpenedSubtask(updatedSubtask);
          }}
          onTaskDeleted={(deletedTaskId) => {
            setSubtasks((current) => current.filter((item) => item._id !== deletedTaskId));
            setOpenedSubtask(null);
          }}
        />
      )}
    </div>,
    document.body
  );
};

export default TaskDetailsModal;

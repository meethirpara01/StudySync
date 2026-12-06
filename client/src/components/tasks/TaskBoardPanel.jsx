import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Bug,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Filter,
  GripVertical,
  Inbox,
  LayoutList,
  Layers,
  Loader2,
  ListTodo,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  UserRound,
  X,
} from 'lucide-react';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';
import socket from '../../sockets/socketClient';
import TaskDetailsModal from './TaskDetailsModal';
import TaskPermissionsModal from './TaskPermissionsModal';
import TaskBoardSettingsModal from './TaskBoardSettingsModal';
import TaskReportsModal from './TaskReportsModal';
import TaskSprintsModal from './TaskSprintsModal';
import TaskCreateModal from './TaskCreateModal';
import TaskNotificationsPopover from './TaskNotificationsPopover';

const GREEN = 'var(--color-primary)';
const priorityOrder = ['highest', 'high', 'medium', 'low', 'lowest'];
const priorityColors = {
  highest: '#dc2626',
  high: '#ea580c',
  medium: '#ca8a04',
  low: '#2563eb',
  lowest: '#64748b',
};
const issueTypeVisuals = {
  task: { icon: CheckCircle2, color: '#2563eb' },
  bug: { icon: Bug, color: '#dc2626' },
  story: { icon: BookOpen, color: 'var(--color-primary)' },
  epic: { icon: Layers, color: '#7c3aed' },
  subtask: { icon: ListTodo, color: '#0f766e' },
};
const statusColor = (color) => (
  ['#388250', '#22c55e', '#16a34a'].includes(color?.toLowerCase())
    ? GREEN
    : color || GREEN
);

const SortableTaskCard = ({ id, disabled, style, onOpen, ticketKey, children }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  return (
    <article
      ref={setNodeRef}
      className="cursor-pointer rounded-lg border p-3 shadow-sm transition hover:shadow-md"
      tabIndex={0}
      aria-label={`Open ${ticketKey} details`}
      onClick={(event) => {
        if (event.target.closest('button, input, select, textarea, a, [role="button"]')) return;
        onOpen();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        onOpen();
      }}
      style={{
        ...style,
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      }}
    >
      {children({ attributes, listeners })}
    </article>
  );
};

const SortableTaskRow = ({
  id,
  disabled,
  className,
  style,
  tabIndex,
  ariaLabel,
  onClick,
  onKeyDown,
  children,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  return (
    <tr
      ref={setNodeRef}
      className={className}
      tabIndex={tabIndex}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={{
        ...style,
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
      }}
    >
      {children({ attributes, listeners })}
    </tr>
  );
};

const DroppableStatusColumn = ({ id, disabled, className, style, ariaLabel, children }) => {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      className={`${className}${isOver && !disabled ? ' ring-2 ring-primary' : ''}`}
      style={style}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
};

const DroppableEndZone = ({ id, disabled, children }) => {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      className={`mt-2 rounded-lg border border-dashed px-3 py-3 text-center text-xs transition ${
        isOver && !disabled ? 'border-primary bg-primary/10 text-primary' : 'text-slate-500'
      }`}
    >
      {children}
    </div>
  );
};

const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Something went wrong. Please try again.';

const TaskBoardPanel = ({ groupId }) => {
  const { isDark } = useTheme();
  const { currentGroup } = useSelector((state) => state.groups);
  const { user } = useSelector((state) => state.auth);
  const [board, setBoard] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [statusCounts, setStatusCounts] = useState([]);
  const [sprints, setSprints] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState('board');
  const [sortBy, setSortBy] = useState('position');
  const [filters, setFilters] = useState({
    statusId: '',
    priority: '',
    issueType: '',
    assigneeId: '',
    reporterId: '',
    sprintId: '',
    dueDate: '',
    label: '',
  });
  const [title, setTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createStatusId, setCreateStatusId] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [actionError, setActionError] = useState('');
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [bulkStatusId, setBulkStatusId] = useState('');
  const [bulkSprintId, setBulkSprintId] = useState('');
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [showPermissions, setShowPermissions] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [showSprints, setShowSprints] = useState(false);
  const [showBoardSettings, setShowBoardSettings] = useState(false);
  const loadedGroupIdRef = useRef(null);
  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const taskQuery = useMemo(() => {
    const queryFilters = { ...filters };
    if (viewMode === 'backlog') queryFilters.backlogOnly = true;
    if (viewMode === 'my-tasks') queryFilters.assigneeId = 'me';
    const query = { ...queryFilters, sortBy, includeStatusCounts: true, limit: 100 };
    if (searchQuery.trim()) query.q = searchQuery.trim();
    Object.keys(query).forEach((key) => {
      if (typeof query[key] === 'string') query[key] = query[key].trim();
      if (query[key] === '') delete query[key];
    });
    return query;
  }, [filters, searchQuery, sortBy, viewMode]);

  useEffect(() => {
    setSelectedTaskIds([]);
    setBulkStatusId('');
    setBulkSprintId('');
  }, [taskQuery]);

  const handleTaskUpdated = useCallback((updatedTask) => {
    setTasks((currentTasks) => currentTasks.map((item) =>
      item._id === updatedTask._id ? updatedTask : item
    ));
    setSelectedTask(updatedTask);
    setReloadKey((key) => key + 1);
  }, []);

  const handleTaskDeleted = useCallback((taskId) => {
    setTasks((currentTasks) => currentTasks.filter((item) => item._id !== taskId));
    setSelectedTask(null);
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const isInitialLoad = loadedGroupIdRef.current !== groupId;
    if (isInitialLoad) {
      loadedGroupIdRef.current = groupId;
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setLoadError('');

    Promise.all([
      taskService.getBoard(groupId, { signal: controller.signal }),
      taskService.listTasks(groupId, { ...taskQuery, signal: controller.signal }),
    ])
      .then(([boardData, taskData]) => {
        if (controller.signal.aborted) return;
        setBoard(boardData);
        setTasks(taskData.tasks);
        setStatusCounts(taskData.statusCounts || []);
        setNextCursor(taskData.nextCursor);
        setPermissions(taskData.permissions || boardData.permissions || {});
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (isInitialLoad) setLoadError(getErrorMessage(error));
        else setActionError(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => controller.abort();
  }, [groupId, reloadKey, taskQuery]);

  useEffect(() => {
    const controller = new AbortController();
    taskService.listSprints(groupId, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setSprints(result);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setActionError(getErrorMessage(error));
      });
    return () => controller.abort();
  }, [groupId]);

  useEffect(() => {
    const handleAccessDenied = ({ groupId: deniedGroupId } = {}) => {
      if (String(deniedGroupId) !== groupId) return;
      setTasks([]);
      setBoard(null);
      setLoadError('You no longer have permission to view this task board.');
    };
    const joinBoard = () => {
      socket.emit('task:join-board', groupId, (result) => {
        if (!result?.ok) handleAccessDenied({ groupId });
      });
    };
    socket.on('connect', joinBoard);
    socket.on('task:access-denied', handleAccessDenied);
    if (socket.connected) joinBoard();
    return () => {
      socket.off('connect', joinBoard);
      socket.off('task:access-denied', handleAccessDenied);
      if (socket.connected) socket.emit('task:leave-board', groupId);
    };
  }, [groupId]);

  useEffect(() => {
    const timeout = setTimeout(() => setSearchQuery(searchText), 250);
    return () => clearTimeout(timeout);
  }, [searchText]);

  useEffect(() => {
    const handleTaskCreated = ({ groupId: eventGroupId, task } = {}) => {
      if (String(eventGroupId) !== groupId || !task?._id) return;
      setTasks((currentTasks) => currentTasks.some((item) => item._id === task._id)
        ? currentTasks
        : [task, ...currentTasks]);
      setReloadKey((key) => key + 1);
    };
    const handleTaskUpdated = ({ groupId: eventGroupId, task } = {}) => {
      if (String(eventGroupId) !== groupId || !task?._id) return;
      setTasks((currentTasks) => currentTasks.map((item) =>
        item._id === task._id ? task : item
      ));
      setSelectedTask((currentTask) =>
        currentTask?._id === task._id ? task : currentTask
      );
      setReloadKey((key) => key + 1);
    };
    const handleTaskDeleted = ({ groupId: eventGroupId, taskId } = {}) => {
      if (String(eventGroupId) !== groupId || !taskId) return;
      setTasks((currentTasks) => currentTasks.filter((task) => task._id !== taskId));
      setSelectedTask((currentTask) => currentTask?._id === taskId ? null : currentTask);
      setReloadKey((key) => key + 1);
    };
    const handlePermissionsUpdated = ({ groupId: eventGroupId, actorId } = {}) => {
      if (String(eventGroupId) === groupId && actorId !== user?._id) {
        setReloadKey((key) => key + 1);
      }
    };
    const handleSprintsUpdated = ({ groupId: eventGroupId } = {}) => {
      if (String(eventGroupId) !== groupId) return;
      taskService.listSprints(groupId)
        .then(setSprints)
        .catch((error) => setActionError(getErrorMessage(error)));
      setReloadKey((key) => key + 1);
    };
    const handleBoardUpdated = ({ groupId: eventGroupId, board: updatedBoard } = {}) => {
      if (String(eventGroupId) !== groupId || !updatedBoard) return;
      setBoard(updatedBoard);
      setPermissions(updatedBoard.permissions || {});
      setReloadKey((key) => key + 1);
    };
    const handleSocketReconnect = () => setReloadKey((key) => key + 1);

    socket.on('task:created', handleTaskCreated);
    socket.on('task:updated', handleTaskUpdated);
    socket.on('task:deleted', handleTaskDeleted);
    socket.on('task:permissions:updated', handlePermissionsUpdated);
    socket.on('task:sprints:updated', handleSprintsUpdated);
    socket.on('task:board:updated', handleBoardUpdated);
    socket.on('connect', handleSocketReconnect);

    return () => {
      socket.off('task:created', handleTaskCreated);
      socket.off('task:updated', handleTaskUpdated);
      socket.off('task:deleted', handleTaskDeleted);
      socket.off('task:permissions:updated', handlePermissionsUpdated);
      socket.off('task:sprints:updated', handleSprintsUpdated);
      socket.off('task:board:updated', handleBoardUpdated);
      socket.off('connect', handleSocketReconnect);
    };
  }, [groupId, user?._id]);

  const loadMoreTasks = async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setActionError('');
    try {
      const result = await taskService.listTasks(groupId, {
        ...taskQuery,
        limit: 100,
        cursor: nextCursor,
      });
      setTasks((currentTasks) => [...currentTasks, ...result.tasks]);
      setNextCursor(result.nextCursor);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const moveTask = async (task, statusId, beforeTaskId = null, forceReorder = false) => {
    if (
      isMoving ||
      !permissions.canChangeStatus ||
      !statusId ||
      (task.statusId === statusId && !beforeTaskId && !forceReorder)
    ) return;

    const previousTasks = tasks;
    setIsMoving(true);
    setActionError('');
    if (task.statusId !== statusId) {
      setTasks((currentTasks) => currentTasks.map((item) =>
        item._id === task._id ? { ...item, statusId } : item
      ));
    }

    try {
      const updatedTask = await taskService.moveTask(task._id, { statusId, beforeTaskId });
      setTasks((currentTasks) => currentTasks.map((item) =>
        item._id === task._id ? updatedTask : item
      ));
      setReloadKey((key) => key + 1);
    } catch (error) {
      setTasks(previousTasks);
      setActionError(getErrorMessage(error));
    } finally {
      setIsMoving(false);
    }
  };

  const handleTaskDragEnd = ({ active, over }) => {
    setDraggedTaskId(null);
    if (!over || !permissions.canChangeStatus || sortBy !== 'position') return;
    if (String(active.id) === String(over.id)) return;
    const task = tasks.find((item) => item._id === String(active.id));
    if (!task) return;
    const targetTask = tasks.find((item) => item._id === String(over.id));
    const targetStatus = statuses.find((item) => item.statusId === String(over.id));
    const statusId = targetTask?.statusId || targetStatus?.statusId || task.statusId;
    const beforeTaskId = targetTask && targetTask._id !== task._id ? targetTask._id : null;
    moveTask(task, statusId, beforeTaskId, true);
  };

  const applyTaskUpdates = async (updates, taskIds = selectedTaskIds, clearSelection = true) => {
    if (!taskIds.length || isBulkUpdating) return;
    setIsBulkUpdating(true);
    setActionError('');
    try {
      const result = await taskService.bulkUpdateTasks(groupId, { taskIds, ...updates });
      const updatedTasks = result.tasks || [];
      const updatedById = new Map(updatedTasks.map((task) => [task._id, task]));
      setTasks((currentTasks) => currentTasks.map((task) => updatedById.get(task._id) || task));
      if (clearSelection) {
        setSelectedTaskIds([]);
        setBulkStatusId('');
        setBulkSprintId('');
      }
      setReloadKey((key) => key + 1);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const applyBulkUpdates = () => {
    const updates = {};
    if (bulkStatusId) updates.statusId = bulkStatusId;
    if (bulkSprintId) updates.sprintId = bulkSprintId === 'none' ? null : bulkSprintId;
    if (Object.keys(updates).length) applyTaskUpdates(updates);
  };

  const createTicket = async (event) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || isCreating) return;

    setIsCreating(true);
    setCreateError('');
    try {
      const task = await taskService.createTask(groupId, { title: trimmedTitle });
      setTasks((currentTasks) => currentTasks.some((item) => item._id === task._id)
        ? currentTasks
        : [task, ...currentTasks]);
      setTitle('');
      setReloadKey((key) => key + 1);
    } catch (error) {
      setCreateError(getErrorMessage(error));
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreatedTask = (task) => {
    setTasks((currentTasks) => currentTasks.some((item) => item._id === task._id)
      ? currentTasks
      : [task, ...currentTasks]);
    setCreateError('');
    setShowCreateModal(false);
    setCreateStatusId('');
    setReloadKey((key) => key + 1);
  };

  const openNotificationTask = async (taskId) => {
    try {
      const result = await taskService.getTask(taskId);
      setSelectedTask(result.task);
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const surface = isDark ? '#171717' : '#ffffff';
  const subtleSurface = isDark ? 'rgba(255,255,255,0.035)' : '#f7f7f7';
  const borderColor = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.1)';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const textColor = isDark ? '#f3f4f6' : '#17211a';
  const statuses = board?.workflowStatuses?.filter((status) => status.isActive) || [];
  const groupMembers = currentGroup?._id === groupId ? currentGroup.members || [] : [];
  const activeFilterCount =
    Object.values(filters).filter((value) => value.trim()).length + (searchQuery.trim() ? 1 : 0);
  const filtersActive = activeFilterCount > 0;
  const canBulkUpdate = viewMode === 'backlog' &&
    (permissions.canChangeStatus || permissions.canManageSprint);
  const filterInputStyle = {
    color: textColor,
    background: surface,
    borderColor,
    '--tw-ring-color': 'var(--color-primary-ring)',
  };
  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const sortedTasks = useMemo(() => {
    const items = [...tasks];
    const priorityRank = (task) => priorityOrder.indexOf(task.priority);
    const compareDates = (left, right) => {
      if (!left) return right ? 1 : 0;
      if (!right) return -1;
      return new Date(left).getTime() - new Date(right).getTime();
    };
    items.sort((left, right) => {
      if (sortBy === 'priority') {
        return priorityRank(left) - priorityRank(right) || (left.position || 0) - (right.position || 0);
      }
      if (sortBy === 'dueDate') {
        return compareDates(left.dueDate, right.dueDate) || (left.position || 0) - (right.position || 0);
      }
      if (sortBy === 'createdAt') {
        return new Date(right.createdAt || 0) - new Date(left.createdAt || 0);
      }
      if (sortBy === 'updatedAt') {
        return new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0);
      }
      return (left.position || 0) - (right.position || 0);
    });
    return items;
  }, [tasks, sortBy]);
  const draggedTask = tasks.find((task) => task._id === draggedTaskId);

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center gap-3" style={{ color: mutedColor }}>
        <Loader2 className="h-5 w-5 animate-spin" style={{ color: GREEN }} />
        <span className="text-sm font-medium">Loading task board…</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertCircle className="h-8 w-8 text-red-500" />
        <p className="max-w-md text-sm" style={{ color: mutedColor }}>{loadError}</p>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white"
          style={{ background: 'var(--color-primary-background)' }}
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  return (
    <section
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ background: isDark ? '#1a1a1a' : '#fff', color: textColor }}
      aria-label="Group task board"
    >
      <header
        className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6"
        style={{ borderColor }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-xl p-2" style={{ color: GREEN, background: 'var(--color-primary-tint)' }}>
            <ClipboardList className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold">{board?.name || 'Tasks'}</h2>
            <p className="text-xs" style={{ color: mutedColor }}>
              {board?.keyPrefix} · {tasks.length} {tasks.length === 1 ? 'ticket' : 'tickets'}
              {permissions.canChangeStatus && sortBy === 'position'
                ? ' · Drag cards to move them'
                : ''}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:max-w-xl">
          <TaskNotificationsPopover
            groupId={groupId}
            userId={user?._id}
            onSelectTask={openNotificationTask}
          />
          {permissions.canCreateTicket && (
            <button
              type="button"
              onClick={() => {
                setCreateStatusId('');
                setShowCreateModal(true);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white"
              style={{ background: 'var(--color-primary-background)' }}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create ticket</span>
            </button>
          )}
          {permissions.canCreateTicket && (
            <form onSubmit={createTicket} className="flex min-w-[180px] flex-1 gap-2">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                placeholder="Add a task…"
                aria-label="New task title"
                className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm outline-none transition focus:ring-2"
                style={{
                  color: textColor,
                  background: surface,
                  borderColor,
                  '--tw-ring-color': 'var(--color-primary-ring)',
                }}
              />
              <button
                type="submit"
                disabled={!title.trim() || isCreating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
                style={{ background: 'var(--color-primary-background)' }}
              >
                {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span className="hidden sm:inline">Add task</span>
              </button>
            </form>
          )}
          <button
            type="button"
            onClick={() => setShowSprints(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:opacity-75"
            style={{ color: textColor, borderColor, background: surface }}
          >
            <CalendarDays className="h-4 w-4" />
            <span className="hidden sm:inline">Sprints</span>
          </button>
          <button
            type="button"
            onClick={() => setShowReports(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:opacity-75"
            style={{ color: textColor, borderColor, background: surface }}
          >
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Reports</span>
          </button>
          {permissions.canManagePermissions && (
            <button
              type="button"
              onClick={() => setShowPermissions(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:opacity-75"
              style={{ color: textColor, borderColor, background: surface }}
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Permissions</span>
            </button>
          )}
          {(permissions.canManageBoard || permissions.canManageWorkflow) && (
            <button
              type="button"
              onClick={() => setShowBoardSettings(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:opacity-75"
              style={{ color: textColor, borderColor, background: surface }}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Board settings</span>
            </button>
          )}
        </div>
      </header>

      <nav className="flex items-center gap-1 overflow-x-auto border-b px-4 py-2 sm:px-6" style={{ borderColor }} aria-label="Task views">
        {[
          { id: 'board', label: 'Board', icon: <ClipboardList className="h-4 w-4" /> },
          { id: 'backlog', label: 'Backlog', icon: <Inbox className="h-4 w-4" /> },
          { id: 'list', label: 'List', icon: <LayoutList className="h-4 w-4" /> },
          { id: 'my-tasks', label: 'My tasks', icon: <UserRound className="h-4 w-4" /> },
        ].map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setViewMode(id)}
            aria-pressed={viewMode === id}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition"
            style={{
              color: viewMode === id ? GREEN : mutedColor,
              background: viewMode === id ? 'var(--color-primary-tint)' : 'transparent',
            }}
          >
            {icon}
            {label}
          </button>
        ))}
      </nav>

      <div className="space-y-3 border-b px-4 py-3 sm:px-6" style={{ borderColor }}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[190px] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: mutedColor }} />
            <input
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              maxLength={100}
              placeholder="Search tickets…"
              aria-label="Search tickets"
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none transition focus:ring-2"
              style={filterInputStyle}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowFilters((visible) => !visible)}
            aria-expanded={showFilters}
            className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition hover:opacity-80"
            style={{
              color: filtersActive ? GREEN : textColor,
              borderColor: filtersActive ? 'var(--color-primary-ring)' : borderColor,
              background: surface,
            }}
          >
            <Filter className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && (
              <span className="rounded-full px-1.5 py-0.5 text-[10px] text-white" style={{ background: 'var(--color-primary-background)' }}>
                {activeFilterCount}
              </span>
            )}
          </button>
          <label className="flex items-center gap-2 text-xs font-medium" style={{ color: mutedColor }}>
            Sort
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              aria-label="Sort tickets"
              className="rounded-lg border px-2.5 py-2 text-xs outline-none"
              style={filterInputStyle}
            >
              <option value="position">Manual order</option>
              <option value="priority">Priority</option>
              <option value="dueDate">Due date</option>
              <option value="createdAt">Created date</option>
              <option value="updatedAt">Updated date</option>
            </select>
          </label>
          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setSearchQuery('');
                setFilters({
                  statusId: '',
                  priority: '',
                  issueType: '',
                  assigneeId: '',
                  reporterId: '',
                  sprintId: '',
                  dueDate: '',
                  label: '',
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold transition hover:opacity-75"
              style={{ color: mutedColor }}
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
          {isRefreshing && (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs" style={{ color: mutedColor }}>
              <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: GREEN }} />
              Updating
            </span>
          )}
        </div>
        {showFilters && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-8">
            <select
              value={filters.statusId}
              onChange={(event) => updateFilter('statusId', event.target.value)}
              aria-label="Filter by status"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">All statuses</option>
              {statuses.map((status) => (
                <option key={status.statusId} value={status.statusId}>{status.name}</option>
              ))}
            </select>
            <select
              value={filters.priority}
              onChange={(event) => updateFilter('priority', event.target.value)}
              aria-label="Filter by priority"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">All priorities</option>
              {priorityOrder.map((priority) => (
                <option key={priority} value={priority}>{priority}</option>
              ))}
            </select>
            <select
              value={filters.issueType}
              onChange={(event) => updateFilter('issueType', event.target.value)}
              aria-label="Filter by issue type"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">All issue types</option>
              {['task', 'bug', 'story', 'epic', 'subtask'].map((issueType) => (
                <option key={issueType} value={issueType}>{issueType}</option>
              ))}
            </select>
            <select
              value={filters.assigneeId}
              onChange={(event) => updateFilter('assigneeId', event.target.value)}
              aria-label="Filter by assignee"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">All assignees</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
              {groupMembers.map((member) => {
                const memberId = member?._id?.toString() || member?.toString() || '';
                if (!memberId) return null;
                const memberName = member?.name || member?.username || member?.email;
                return (
                  <option key={memberId} value={memberId}>
                    {memberName || `Member ${memberId.slice(-6)}`}
                  </option>
                );
              })}
            </select>
            <select
              value={filters.reporterId}
              onChange={(event) => updateFilter('reporterId', event.target.value)}
              aria-label="Filter by reporter"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">All reporters</option>
              {groupMembers.map((member) => {
                const memberId = member?._id?.toString() || member?.toString() || '';
                if (!memberId) return null;
                const memberName = member?.name || member?.username || member?.email;
                return <option key={memberId} value={memberId}>{memberName || `Member ${memberId.slice(-6)}`}</option>;
              })}
            </select>
            <select
              value={filters.sprintId}
              onChange={(event) => updateFilter('sprintId', event.target.value)}
              aria-label="Filter by sprint"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">All sprints</option>
              <option value="none">No sprint</option>
              {sprints.map((sprint) => (
                <option key={sprint._id} value={sprint._id}>
                  {sprint.name} ({sprint.status})
                </option>
              ))}
            </select>
            <select
              value={filters.dueDate}
              onChange={(event) => updateFilter('dueDate', event.target.value)}
              aria-label="Filter by due date"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            >
              <option value="">Any due date</option>
              <option value="overdue">Overdue</option>
              <option value="upcoming">Due in 7 days</option>
              <option value="none">No due date</option>
            </select>
            <input
              value={filters.label}
              onChange={(event) => updateFilter('label', event.target.value)}
              maxLength={40}
              placeholder="Filter by label"
              aria-label="Filter by label"
              className="min-w-0 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
              style={filterInputStyle}
            />
          </div>
        )}
      </div>

      {(createError || actionError) && (
        <div
          role="alert"
          className="mx-4 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm sm:mx-6"
          style={{ color: '#dc2626', borderColor: '#dc262655', background: '#dc262610' }}
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{createError || actionError}</span>
          <button
            type="button"
            className="ml-auto font-bold"
            onClick={() => { setCreateError(''); setActionError(''); }}
            aria-label="Dismiss task error"
          >
            ×
          </button>
        </div>
      )}

      <DndContext
        sensors={dndSensors}
        collisionDetection={closestCorners}
        onDragStart={({ active }) => setDraggedTaskId(String(active.id))}
        onDragCancel={() => setDraggedTaskId(null)}
        onDragEnd={handleTaskDragEnd}
      >
      <div className={`min-h-0 flex-1 p-3 sm:p-5 ${viewMode === 'board' ? 'flex gap-3 overflow-x-auto overflow-y-hidden sm:gap-4' : 'overflow-auto'}`}>
        {viewMode === 'board' ? (
          statuses.map((status) => {
            const columnTasks = sortedTasks.filter((task) => task.statusId === status.statusId);
              const totalColumnTasks = statusCounts.find((item) => item._id === status.statusId)?.count
                ?? columnTasks.length;
              const atWipLimit = status.wipLimit && totalColumnTasks >= status.wipLimit;
            return (
              <DroppableStatusColumn
                key={status.statusId}
                id={status.statusId}
                disabled={!permissions.canChangeStatus || sortBy !== 'position'}
                className="flex h-full w-[min(84vw,360px)] min-w-[270px] shrink-0 flex-col overflow-hidden rounded-xl border sm:w-[340px]"
                style={{ background: subtleSurface, borderColor }}
                ariaLabel={`${status.name} column`}
              >
                <div className="flex items-center justify-between gap-2 border-b px-3 py-3" style={{ borderColor }}>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: statusColor(status.color) }} />
                    <h3 className="truncate text-sm font-bold">{status.name}</h3>
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold tabular-nums"
                      style={{
                        color: atWipLimit ? '#dc2626' : mutedColor,
                        background: atWipLimit ? '#dc262618' : (isDark ? 'rgba(255,255,255,0.06)' : '#e9eeea'),
                      }}
                      title={status.wipLimit ? `${totalColumnTasks} of ${status.wipLimit} WIP tickets` : `${totalColumnTasks} tickets`}
                    >
                      {status.wipLimit ? `${totalColumnTasks}/${status.wipLimit}` : totalColumnTasks}
                    </span>
                  </div>
                  {permissions.canCreateTicket && (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateStatusId(status.statusId);
                        setShowCreateModal(true);
                      }}
                      disabled={Boolean(atWipLimit)}
                      aria-label={`Add ticket to ${status.name}`}
                      title={atWipLimit ? 'Work-in-progress limit reached' : `Add ticket to ${status.name}`}
                      className="rounded-md p-1.5 transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
                      style={{ color: GREEN }}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
                  <SortableContext
                    items={columnTasks.map((task) => task._id)}
                    strategy={verticalListSortingStrategy}
                  >
                  {columnTasks.map((task) => {
                    const priorityColor = priorityColors[task.priority] || mutedColor;
                    const issueType = issueTypeVisuals[task.issueType] || issueTypeVisuals.task;
                    const issueTypeTint = issueType.color === GREEN
                      ? 'var(--color-primary-tint)'
                      : `${issueType.color}18`;
                    const IssueIcon = issueType.icon;
                    return (
                      <SortableTaskCard
                        key={task._id}
                        id={task._id}
                        disabled={!permissions.canChangeStatus || sortBy !== 'position' || isMoving}
                        ticketKey={task.ticketKey}
                        onOpen={() => setSelectedTask(task)}
                        style={{ background: surface, borderColor }}
                      >
                      {({ attributes, listeners }) => (
                      <div>
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1">
                            {permissions.canChangeStatus && sortBy === 'position' && (
                              <button
                                type="button"
                                {...attributes}
                                {...listeners}
                                aria-label={`Reorder ${task.ticketKey}`}
                                className="rounded p-0.5 text-slate-400 hover:bg-black/5 hover:text-primary"
                              >
                                <GripVertical className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedTask(task)}
                              aria-label={`Open ${task.ticketKey} details`}
                              className="text-[11px] font-semibold tracking-wide hover:underline"
                              style={{ color: GREEN }}
                            >
                              {task.ticketKey}
                            </button>
                          </div>
                          <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold capitalize" style={{ color: priorityColor }}>
                            {priorityOrder.indexOf(task.priority) <= 1
                              ? <ArrowUp className="h-3 w-3" />
                              : priorityOrder.indexOf(task.priority) >= 3
                                ? <ArrowDown className="h-3 w-3" />
                                : null}
                            {task.priority}
                          </span>
                        </div>
                        <h4 className="break-words text-sm font-semibold leading-5">{task.title}</h4>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
                              style={{ color: issueType.color, background: issueTypeTint }}
                              title={`${task.issueType} issue`}
                            >
                              <IssueIcon className="h-3 w-3" aria-hidden="true" />
                              {task.issueType}
                            </span>
                            {task.sprintId?.name && (
                              <span className="max-w-[115px] truncate rounded-md px-2 py-1 text-[10px] font-semibold" style={{ color: GREEN, background: 'var(--color-primary-tint)' }} title={task.sprintId.name}>
                                {task.sprintId.name}
                              </span>
                            )}
                          </div>
                          {permissions.canChangeStatus && (
                            <select
                              value={task.statusId}
                              onChange={(event) => moveTask(task, event.target.value)}
                              disabled={isMoving}
                              aria-label={`Move ${task.ticketKey} to another status`}
                              className="max-w-[135px] rounded-md border px-1.5 py-1 text-[11px] outline-none disabled:opacity-60"
                              style={{ color: textColor, background: surface, borderColor }}
                            >
                              {statuses.map((option) => (
                                <option key={option.statusId} value={option.statusId}>{option.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                      )}
                      </SortableTaskCard>
                    );
                  })}
                  </SortableContext>
                  {columnTasks.length === 0 && (
                    <div className="rounded-lg border border-dashed px-3 py-6 text-center text-xs" style={{ color: mutedColor, borderColor }}>
                      {filtersActive ? 'No matching tickets' : 'Drop a ticket here'}
                    </div>
                  )}
                </div>
              </DroppableStatusColumn>
            );
          })
        ) : (
          <div className="min-w-[760px] overflow-hidden rounded-xl border" style={{ borderColor, background: surface }}>
            {canBulkUpdate && (
              <div
                className="flex flex-wrap items-center gap-2 border-b px-4 py-3"
                style={{ borderColor, background: subtleSurface }}
              >
                <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: textColor }}>
                  <input
                    type="checkbox"
                    checked={sortedTasks.length > 0 && sortedTasks.every((task) => selectedTaskIds.includes(task._id))}
                    onChange={(event) => setSelectedTaskIds(event.target.checked
                      ? sortedTasks.map((task) => task._id)
                      : [])}
                    aria-label="Select all visible backlog tickets"
                    className="accent-primary"
                  />
                  Select visible
                </label>
                <span className="mr-auto text-xs" style={{ color: mutedColor }}>
                  {selectedTaskIds.length} selected
                </span>
                {permissions.canChangeStatus && (
                  <select
                    value={bulkStatusId}
                    onChange={(event) => setBulkStatusId(event.target.value)}
                    aria-label="Set selected ticket status"
                    className="rounded-lg border px-2.5 py-2 text-xs outline-none"
                    style={filterInputStyle}
                  >
                    <option value="">Set status…</option>
                    {statuses.map((status) => (
                      <option key={status.statusId} value={status.statusId}>{status.name}</option>
                    ))}
                  </select>
                )}
                {permissions.canManageSprint && (
                  <select
                    value={bulkSprintId}
                    onChange={(event) => setBulkSprintId(event.target.value)}
                    aria-label="Assign selected tickets to a sprint"
                    className="rounded-lg border px-2.5 py-2 text-xs outline-none"
                    style={filterInputStyle}
                  >
                    <option value="">Set sprint…</option>
                    {sprints.filter((sprint) => sprint.status !== 'completed').map((sprint) => (
                      <option key={sprint._id} value={sprint._id}>
                        {sprint.name} ({sprint.status})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={applyBulkUpdates}
                  disabled={!selectedTaskIds.length || (!bulkStatusId && !bulkSprintId) || isBulkUpdating}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ background: 'var(--color-primary-background)' }}
                >
                  {isBulkUpdating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Apply
                </button>
              </div>
            )}
            <table className="w-full border-collapse text-left text-xs">
              <thead style={{ background: subtleSurface, color: mutedColor }}>
                <tr>
                  {canBulkUpdate && <th className="w-10 px-3 py-3" aria-label="Select ticket" />}
                  <th className="px-4 py-3 font-semibold">Ticket</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Assignee</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Due date</th>
                  <th className="px-4 py-3 font-semibold">Sprint</th>
                  {permissions.canCreateTicket && <th className="px-4 py-3 text-right font-semibold">Action</th>}
                </tr>
              </thead>
              <tbody>
                <SortableContext
                  items={sortedTasks.map((task) => task._id)}
                  strategy={verticalListSortingStrategy}
                >
                {sortedTasks.map((task) => (
                  <SortableTaskRow
                    key={task._id}
                    id={task._id}
                    disabled={viewMode !== 'backlog' || sortBy !== 'position' ||
                      !permissions.canChangeStatus || isMoving}
                    className="cursor-pointer border-t transition hover:bg-black/[0.025]"
                    tabIndex={0}
                    ariaLabel={`Open ${task.ticketKey} details`}
                    onClick={(event) => {
                      if (event.target.closest('button, input, select, textarea, a, [role="button"]')) return;
                      setSelectedTask(task);
                    }}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                      event.preventDefault();
                      setSelectedTask(task);
                    }}
                    style={{ borderColor }}
                  >
                  {({ attributes, listeners }) => (
                  <>
                    {canBulkUpdate && (
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(task._id)}
                          onChange={(event) => setSelectedTaskIds((current) => event.target.checked
                            ? [...current, task._id]
                            : current.filter((id) => id !== task._id))}
                          aria-label={`Select ${task.ticketKey}`}
                          className="accent-primary"
                        />
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {viewMode === 'backlog' && sortBy === 'position' && permissions.canChangeStatus && (
                          <button
                            type="button"
                            {...attributes}
                            {...listeners}
                            aria-label={`Reorder ${task.ticketKey}`}
                            className="rounded p-0.5 text-slate-400 hover:bg-black/5 hover:text-primary"
                          >
                            <GripVertical className="h-4 w-4" />
                          </button>
                        )}
                        <button type="button" onClick={() => setSelectedTask(task)} className="font-semibold hover:underline" style={{ color: GREEN }}>
                          {task.ticketKey}
                        </button>
                      </div>
                      <p className="mt-1 max-w-[360px] truncate text-sm font-medium" style={{ color: textColor }}>{task.title}</p>
                    </td>
                    <td className="px-4 py-3">
                      {permissions.canChangeStatus ? (
                        <select
                          value={task.statusId}
                          onChange={(event) => moveTask(task, event.target.value)}
                          disabled={isMoving || isBulkUpdating}
                          aria-label={`Move ${task.ticketKey} to another status`}
                          className="max-w-[160px] rounded-md border px-2 py-1.5 text-xs outline-none"
                          style={{ color: textColor, background: surface, borderColor }}
                        >
                          {statuses.map((status) => (
                            <option key={status.statusId} value={status.statusId}>{status.name}</option>
                          ))}
                        </select>
                      ) : statuses.find((status) => status.statusId === task.statusId)?.name || task.statusId}
                    </td>
                    <td className="px-4 py-3">{task.assigneeId?.name || 'Unassigned'}</td>
                    <td className="px-4 py-3 capitalize">{task.priority}</td>
                    <td className="px-4 py-3">{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3">
                      {permissions.canManageSprint ? (
                        <select
                          value={task.sprintId?._id || 'none'}
                          onChange={(event) => applyTaskUpdates(
                            { sprintId: event.target.value === 'none' ? null : event.target.value },
                            [task._id],
                            false
                          )}
                          disabled={isBulkUpdating}
                          aria-label={`Set sprint for ${task.ticketKey}`}
                          className="max-w-[180px] rounded-md border px-2 py-1.5 text-xs outline-none"
                          style={{ color: textColor, background: surface, borderColor }}
                        >
                          <option value="none">No sprint</option>
                          {sprints.filter((sprint) => sprint.status !== 'completed').map((sprint) => (
                            <option key={sprint._id} value={sprint._id}>{sprint.name}</option>
                          ))}
                        </select>
                      ) : task.sprintId?.name || '—'}
                    </td>
                    {permissions.canCreateTicket && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setCreateStatusId(viewMode === 'backlog' && statuses.some((status) => status.statusId === 'backlog')
                              ? 'backlog'
                              : '');
                            setShowCreateModal(true);
                          }}
                          className="rounded-md p-1.5"
                          style={{ color: GREEN }}
                          aria-label="Create ticket"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </>
                  )}
                  </SortableTaskRow>
                ))}
                </SortableContext>
                {sortedTasks.length === 0 && (
                  <tr>
                    <td
                      colSpan={6 + Number(canBulkUpdate) + Number(permissions.canCreateTicket)}
                      className="px-4 py-12 text-center"
                      style={{ color: mutedColor }}
                    >
                      No tickets match this view.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {viewMode === 'backlog' && sortedTasks.length > 0 && (
              <DroppableEndZone
                id="task-backlog-end"
                disabled={!permissions.canChangeStatus || sortBy !== 'position' || isMoving}
              >
                Drop to the end of the backlog
              </DroppableEndZone>
            )}
          </div>
        )}
        {viewMode === 'board' && statuses.length === 0 && (
          <div className="flex flex-1 items-center justify-center text-sm" style={{ color: mutedColor }}>
            This board has no active workflow columns.
          </div>
        )}
      </div>
      <DragOverlay>
        {draggedTask && (
          <div
            className="rounded-lg border px-4 py-3 text-sm shadow-xl"
            style={{ color: textColor, background: surface, borderColor }}
          >
            <span className="mr-2 font-semibold" style={{ color: GREEN }}>{draggedTask.ticketKey}</span>
            {draggedTask.title}
          </div>
        )}
      </DragOverlay>
      </DndContext>
      {nextCursor && (
        <div className="flex justify-center border-t px-4 py-2.5" style={{ borderColor }}>
          <button
            type="button"
            onClick={loadMoreTasks}
            disabled={isLoadingMore || isRefreshing}
            className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition hover:opacity-80 disabled:opacity-60"
            style={{ color: textColor, borderColor, background: surface }}
          >
            {isLoadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isLoadingMore ? 'Loading…' : 'Load more tickets'}
          </button>
        </div>
      )}
      {selectedTask && (
        <TaskDetailsModal
          key={selectedTask._id}
          groupId={groupId}
          task={selectedTask}
          permissions={permissions}
          onClose={() => setSelectedTask(null)}
          onTaskUpdated={handleTaskUpdated}
          onTaskDeleted={handleTaskDeleted}
        />
      )}
      {showCreateModal && (
        <TaskCreateModal
          groupId={groupId}
          members={groupMembers}
          statuses={statuses}
          sprints={sprints}
          permissions={permissions}
          initialStatusId={createStatusId}
          onClose={() => {
            setShowCreateModal(false);
            setCreateStatusId('');
          }}
          onCreated={handleCreatedTask}
        />
      )}
      {showPermissions && (
        <TaskPermissionsModal
          groupId={groupId}
          group={currentGroup?._id === groupId ? currentGroup : null}
          onClose={() => setShowPermissions(false)}
        />
      )}
      {showBoardSettings && board && (
        <TaskBoardSettingsModal
          groupId={groupId}
          board={board}
          canManageBoard={permissions.canManageBoard}
          canManageWorkflow={permissions.canManageWorkflow}
          onClose={() => setShowBoardSettings(false)}
          onBoardUpdated={(updatedBoard) => {
            setBoard(updatedBoard);
            setPermissions(updatedBoard.permissions || {});
            setReloadKey((key) => key + 1);
          }}
        />
      )}
      {showSprints && (
        <TaskSprintsModal
          groupId={groupId}
          canManageSprint={permissions.canManageSprint}
          onClose={() => setShowSprints(false)}
        />
      )}
      {showReports && (
        <TaskReportsModal
          groupId={groupId}
          board={board}
          sprints={sprints}
          refreshKey={reloadKey}
          onClose={() => setShowReports(false)}
        />
      )}
    </section>
  );
};

export default TaskBoardPanel;

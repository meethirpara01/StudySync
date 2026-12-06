import { useEffect, useState } from 'react';
import { AlertCircle, BarChart3, Loader2, RefreshCw, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';

const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to load task reports.';
const statusColor = (color) => (
  ['#388250', '#22c55e', '#16a34a'].includes(color?.toLowerCase())
    ? 'var(--color-primary)'
    : color || 'var(--color-primary)'
);

const TaskReportsModal = ({ groupId, board, sprints, refreshKey, onClose }) => {
  const { isDark } = useTheme();
  const [selectedSprintId, setSelectedSprintId] = useState('');
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const surface = isDark ? '#171717' : '#ffffff';
  const subtleSurface = isDark ? 'rgba(255,255,255,0.035)' : '#f7f7f7';
  const borderColor = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.1)';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';
  const textColor = isDark ? '#f3f4f6' : '#17211a';

  useEffect(() => {
    const controller = new AbortController();
    taskService.getTaskReport(groupId, {
      params: selectedSprintId ? { sprintId: selectedSprintId } : {},
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setReport(result);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [groupId, selectedSprintId, reloadKey, refreshKey]);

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

  const summary = report?.summary || {
    total: 0,
    completed: 0,
    open: 0,
    inProgress: 0,
    overdue: 0,
    unassigned: 0,
    completionRate: 0,
  };
  const summaryCards = [
    { label: 'Total tickets', value: summary.total, color: 'var(--color-primary)' },
    { label: 'Completed', value: summary.completed, color: 'var(--color-primary)' },
    { label: 'In progress', value: summary.inProgress, color: 'var(--color-primary)' },
    { label: 'Open', value: summary.open, color: '#2563eb' },
    { label: 'Overdue', value: summary.overdue, color: '#dc2626' },
    { label: 'Unassigned', value: summary.unassigned, color: '#ca8a04' },
  ];

  const renderBreakdown = (title, items, colorForItem = () => 'var(--color-primary)') => {
    const maxCount = Math.max(...items.map((item) => item.count), 0);
    return (
      <section
        className="min-w-0 rounded-xl border p-4"
        style={{ borderColor, background: subtleSurface }}
      >
        <h3 className="mb-4 text-sm font-bold">{title}</h3>
        {items.length === 0 ? (
          <p className="text-xs" style={{ color: mutedColor }}>No data available.</p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const width = maxCount ? (item.count / maxCount) * 100 : 0;
              const color = colorForItem(item);
              return (
                <div key={item.name || item.statusId}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate capitalize" style={{ color: textColor }}>{item.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums" style={{ color: mutedColor }}>
                      {item.count}
                    </span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full"
                    style={{ background: isDark ? 'rgba(255,255,255,0.08)' : '#e5e9e6' }}
                    role="img"
                    aria-label={`${item.name}: ${item.count}`}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${width}%`, background: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-reports-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ color: textColor, background: surface, borderColor }}
      >
        <header className="flex items-center justify-between gap-3 border-b px-5 py-4 sm:px-6" style={{ borderColor }}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="rounded-xl p-2" style={{ color: 'var(--color-primary)', background: 'var(--color-primary-tint)' }}>
              <BarChart3 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="task-reports-title" className="truncate text-base font-bold">Task reports</h2>
              <p className="text-xs" style={{ color: mutedColor }}>
                {board?.name || 'Task board'} · Workload and progress overview
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 transition hover:opacity-70"
            aria-label="Close task reports"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold">Board overview</h3>
              <p className="mt-0.5 text-xs" style={{ color: mutedColor }}>
                {report?.sprint ? `Filtered to ${report.sprint.name}` : 'All active tickets on this board'}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium" style={{ color: mutedColor }}>
              Sprint
              <select
                value={selectedSprintId}
                onChange={(event) => {
                  setSelectedSprintId(event.target.value);
                  setIsLoading(true);
                  setError('');
                }}
                aria-label="Filter reports by sprint"
                className="max-w-[230px] rounded-lg border px-3 py-2 text-sm outline-none"
                style={{ color: textColor, background: surface, borderColor }}
              >
                <option value="">All board tickets</option>
                {sprints.map((sprint) => (
                  <option key={sprint._id} value={sprint._id}>
                    {sprint.name} ({sprint.status})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {report?.sprint?.goal && (
            <div className="rounded-xl border px-4 py-3" style={{ borderColor, background: subtleSurface }}>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--color-primary)' }}>
                Sprint goal
              </p>
              <p className="text-sm">{report.sprint.goal}</p>
            </div>
          )}

          {report?.sprint && (
            <section className="rounded-xl border p-4" style={{ borderColor, background: subtleSurface }}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold">Sprint completion progress</h3>
                <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--color-primary)' }}>
                  {report.sprint.completed}/{report.sprint.total} · {report.sprint.completionRate}%
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full" style={{ background: isDark ? 'rgba(255,255,255,0.08)' : '#e5e9e6' }}>
                <div className="h-full rounded-full" style={{ width: `${report.sprint.completionRate}%`, background: 'var(--color-primary-background)' }} />
              </div>
            </section>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-500">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setError('');
                  setReloadKey((key) => key + 1);
                }}
                className="ml-auto inline-flex items-center gap-1 font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="flex min-h-56 items-center justify-center gap-2 text-sm" style={{ color: mutedColor }}>
              <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--color-primary)' }} />
              Loading report…
            </div>
          ) : !error && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {summaryCards.map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border p-4"
                    style={{ borderColor, background: subtleSurface }}
                  >
                    <p className="text-xs font-medium" style={{ color: mutedColor }}>{card.label}</p>
                    <p className="mt-2 text-2xl font-bold tabular-nums" style={{ color: card.color }}>
                      {card.value}
                    </p>
                  </div>
                ))}
              </div>

              <section className="rounded-xl border p-4" style={{ borderColor, background: subtleSurface }}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold">Completion rate</h3>
                  <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--color-primary)' }}>
                    {summary.completionRate}%
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full" style={{ background: isDark ? 'rgba(255,255,255,0.08)' : '#e5e9e6' }}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${summary.completionRate}%`, background: 'var(--color-primary-background)' }}
                  />
                </div>
              </section>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {renderBreakdown('By status', report?.statuses || [], (item) => statusColor(item.color))}
                {renderBreakdown('By priority', report?.priorities || [], (item) => ({
                  highest: '#dc2626',
                  high: '#ea580c',
                  medium: '#ca8a04',
                  low: '#2563eb',
                  lowest: '#64748b',
                })[item.name] || 'var(--color-primary)')}
                {renderBreakdown('By issue type', report?.issueTypes || [])}
                {renderBreakdown('By assignee', report?.assignees || [])}
              </div>

              <section className="rounded-xl border p-4" style={{ borderColor, background: subtleSurface }}>
                <h3 className="mb-3 text-sm font-bold">Recently completed</h3>
                {report?.recentlyCompleted?.length ? (
                  <div className="space-y-2">
                    {report.recentlyCompleted.map((task) => (
                      <div key={task._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2" style={{ borderColor, background: surface }}>
                        <div className="min-w-0">
                          <span className="mr-2 text-[10px] font-bold" style={{ color: 'var(--color-primary)' }}>{task.ticketKey}</span>
                          <span className="text-xs font-medium">{task.title}</span>
                        </div>
                        <span className="text-[10px]" style={{ color: mutedColor }}>
                          {task.assigneeId?.name || 'Unassigned'} · {new Date(task.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: mutedColor }}>No completed tickets yet.</p>
                )}
              </section>

              {summary.total === 0 && (
                <p className="text-center text-xs" style={{ color: mutedColor }}>
                  No tickets are available for this report.
                </p>
              )}
            </>
          )}
          <p className="text-[11px]" style={{ color: mutedColor }}>
            Reports exclude deleted tickets. Overdue counts tickets past their due date that are not done.
          </p>
        </div>
      </section>
    </div>
  );
};

export default TaskReportsModal;

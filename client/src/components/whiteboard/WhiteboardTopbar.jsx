import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Redo2,
  RefreshCw,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';

const WhiteboardTopbar = ({
  board,
  groupName,
  presence,
  currentUserId,
  isDark,
  connectionStatus,
  isError,
  onBack,
  onTitleSave,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRetryConnection,
  showProperties,
  onToggleProperties,
  onExportAll,
  onExportSelection,
}) => {
  const [title, setTitle] = useState(board.title);
  const [isSavingTitle, setIsSavingTitle] = useState(false);

  useEffect(() => {
    setTitle(board.title);
  }, [board.title]);

  const saveTitle = async () => {
    const nextTitle = title.trim();
    if (!nextTitle || nextTitle === board.title || isSavingTitle) {
      setTitle(board.title);
      return;
    }
    setIsSavingTitle(true);
    try {
      await onTitleSave(nextTitle);
    } catch {
      setTitle(board.title);
    } finally {
      setIsSavingTitle(false);
    }
  };

  const connectionLabel = {
    connecting: 'Connecting',
    syncing: 'Syncing',
    connected: 'All changes synced',
    offline: 'Offline · edits saved locally',
    error: 'Connection error',
  }[connectionStatus] || 'Connecting';

  return (
    <header className="z-20 flex min-h-16 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-[#0F0F0F] sm:px-5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to study group"
        title="Back to study group"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {groupName || 'Study group'} / Whiteboard
        </p>
        <input
          aria-label="Whiteboard title"
          value={title}
          maxLength={120}
          disabled={isSavingTitle}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={saveTitle}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              setTitle(board.title);
              event.currentTarget.blur();
            }
          }}
          className="w-full max-w-sm border-0 bg-transparent p-0 text-base font-semibold text-gray-900 outline-none focus:ring-0 dark:text-white"
        />
      </div>

      <div className="hidden items-center gap-2 xl:flex" aria-label="Collaborators">
        {presence.slice(0, 4).map((person) => (
          <div
            key={person.id}
            className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border-2 text-xs font-bold"
            style={{
              backgroundColor: isDark ? '#F2F2F2' : '#0C0C0C',
              color: isDark ? '#0C0C0C' : '#FFFFFF',
              borderColor: isDark ? '#0C0C0C' : '#FFFFFF',
            }}
            title={`${person.name}${person.id === currentUserId ? ' (you)' : ''}`}
          >
            {person.avatar
              ? <img src={person.avatar} alt="" className="h-full w-full object-cover" />
              : person.name?.slice(0, 1).toUpperCase()}
          </div>
        ))}
        {presence.length > 4 && (
          <span className="text-xs text-gray-500">+{presence.length - 4}</span>
        )}
      </div>

      <div className="hidden items-center gap-2 lg:flex">
        <span className={`h-2 w-2 rounded-full ${connectionStatus === 'connected' ? (isDark ? 'bg-white' : 'bg-black') : connectionStatus === 'offline' || connectionStatus === 'error' ? 'bg-red-500' : 'bg-amber-400'}`} />
        <span className={`max-w-40 truncate text-xs ${isError ? 'text-red-500' : 'text-gray-500 dark:text-gray-400'}`}>
          {connectionLabel}
        </span>
        {connectionStatus === 'connected' && <Check className={`h-4 w-4 ${isDark ? 'text-white' : 'text-black'}`} />}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {(connectionStatus === 'offline' || connectionStatus === 'error') && (
          <button
            type="button"
            aria-label="Reconnect whiteboard"
            title="Reconnect whiteboard"
            onClick={onRetryConnection}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-black hover:bg-gray-100 dark:text-white dark:hover:bg-gray-800"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          aria-label="Toggle properties panel"
          aria-pressed={showProperties}
          title="Properties"
          onClick={onToggleProperties}
          className={`flex h-9 w-9 items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 ${showProperties ? 'text-black dark:text-white' : 'text-gray-600 dark:text-gray-300'}`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Undo your latest whiteboard edit"
          title={canUndo ? 'Undo' : 'Undo is available after an edit syncs'}
          disabled={!canUndo}
          onClick={onUndo}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Redo your latest undone edit"
          title={canRedo ? 'Redo' : 'Redo is available after undoing an edit'}
          disabled={!canRedo}
          onClick={onRedo}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <div className="relative group">
          <button
            type="button"
            title="Export whiteboard"
            aria-label="Export whiteboard"
            className="flex h-9 items-center gap-2 rounded-lg bg-black px-3 text-sm font-semibold text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Export</span>
          </button>
          <div className="absolute right-0 top-full z-30 hidden min-w-48 rounded-lg border border-gray-200 bg-white p-1 shadow-xl group-focus-within:block group-hover:block dark:border-gray-700 dark:bg-[#0F0F0F]">
            <button type="button" onClick={onExportAll} className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800">
              Export full board as PNG
            </button>
            <button type="button" onClick={onExportSelection} className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800">
              Export selected objects as PNG
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

export default WhiteboardTopbar;

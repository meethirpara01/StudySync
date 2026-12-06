import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import taskService from '../../services/taskService';
import socket from '../../sockets/socketClient';

const GREEN = 'var(--color-primary)';
const getId = (value) => value?._id?.toString() || value?.toString() || '';
const getErrorMessage = (error) =>
  error.response?.data?.message || error.message || 'Unable to load notifications.';

const TaskNotificationsPopover = ({ groupId, userId, onSelectTask }) => {
  const { isDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [error, setError] = useState('');
  const seenNotificationIds = useRef(new Set());
  const surface = isDark ? '#171717' : '#fff';
  const subtleSurface = isDark ? 'rgba(255,255,255,0.04)' : '#f7f7f7';
  const borderColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const textColor = isDark ? '#f3f4f6' : '#17211a';
  const mutedColor = isDark ? '#9ca3af' : '#64748b';

  const loadNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await taskService.listNotifications(groupId);
      const loadedNotifications = result.notifications || [];
      loadedNotifications.forEach((notification) => seenNotificationIds.current.add(notification._id));
      setNotifications(loadedNotifications);
      setUnreadCount(result.unreadCount || 0);
      setError('');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    loadNotifications();
    const handleNotification = ({ notification } = {}) => {
      if (!notification || getId(notification.recipientId) !== userId) return;
      if (seenNotificationIds.current.has(notification._id)) return;
      seenNotificationIds.current.add(notification._id);
      setNotifications((current) => [notification, ...current].slice(0, 30));
      if (!notification.readAt) setUnreadCount((count) => count + 1);
    };
    const handleReconnect = () => loadNotifications();
    socket.on('task:notification', handleNotification);
    socket.on('connect', handleReconnect);
    return () => {
      socket.off('task:notification', handleNotification);
      socket.off('connect', handleReconnect);
    };
  }, [loadNotifications, userId]);

  const markAllRead = async () => {
    if (!unreadCount || isMarkingAll) return;
    setIsMarkingAll(true);
    setError('');
    try {
      await taskService.markAllNotificationsRead(groupId);
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt || readAt })));
      setUnreadCount(0);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsMarkingAll(false);
    }
  };

  const openNotification = async (notification) => {
    setError('');
    if (!notification.readAt) {
      try {
        await taskService.markNotificationRead(groupId, notification._id);
        setNotifications((current) => current.map((item) => item._id === notification._id
          ? { ...item, readAt: new Date().toISOString() }
          : item));
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch (requestError) {
        setError(getErrorMessage(requestError));
        return;
      }
    }
    const taskId = getId(notification.taskId);
    if (taskId) onSelectTask(taskId);
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={isOpen}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition hover:opacity-75"
        style={{ color: textColor, borderColor, background: surface }}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full px-1 text-[9px] font-bold leading-4 text-white" style={{ background: '#dc2626' }}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <section
          className="absolute right-0 top-full z-[90] mt-2 flex max-h-[min(70vh,520px)] w-[min(90vw,380px)] flex-col overflow-hidden rounded-xl border shadow-xl"
          style={{ color: textColor, background: surface, borderColor }}
          aria-label="Task notifications"
        >
          <header className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor }}>
            <div>
              <h3 className="text-sm font-bold">Notifications</h3>
              <p className="text-[10px]" style={{ color: mutedColor }}>{unreadCount} unread</p>
            </div>
            <button
              type="button"
              onClick={markAllRead}
              disabled={!unreadCount || isMarkingAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold disabled:opacity-50"
              style={{ color: GREEN }}
            >
              {isMarkingAll ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCheck className="h-3 w-3" />}
              Mark all read
            </button>
          </header>
          {error && <p role="alert" className="px-4 py-2 text-[11px] text-red-500">{error}</p>}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 p-8 text-xs" style={{ color: mutedColor }}>
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: GREEN }} />
                Loading…
              </div>
            ) : notifications.length ? notifications.map((notification) => (
              <button
                key={notification._id}
                type="button"
                onClick={() => openNotification(notification)}
                className="block w-full border-b px-4 py-3 text-left transition hover:opacity-80"
                style={{
                  borderColor,
                  background: notification.readAt ? surface : subtleSurface,
                }}
              >
                <span className="flex items-start gap-2">
                  {!notification.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--color-primary)' }} />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs leading-5">{notification.message}</span>
                    <span className="mt-1 block truncate text-[10px] font-medium" style={{ color: mutedColor }}>
                      {notification.taskId?.ticketKey ? `${notification.taskId.ticketKey} · ` : ''}
                      {new Date(notification.createdAt).toLocaleString()}
                    </span>
                  </span>
                </span>
              </button>
            )) : (
              <p className="p-8 text-center text-xs" style={{ color: mutedColor }}>
                No task notifications yet.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default TaskNotificationsPopover;

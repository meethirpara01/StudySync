import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  getGroupById,
  reset,
  acceptInvite,
  declineInvite,
  reviewJoinRequest,
  leaveGroup,
  setCurrentGroup,
} from '../features/groups/groupSlice';
import { getGroupMessages, addMessage, updateMessage, reset as resetChat } from '../features/chat/chatSlice';
import ChatWindow from '../components/chat/ChatWindow';
import AIAssistantPanel from '../components/ai/AIAssistantPanel';
import NotesEditor from '../components/notes/NotesEditor';
import socket from '../sockets/socketClient';
import { Users, MessageSquare, Sparkles, FileText, PenTool, ClipboardList, Loader2, ArrowLeft, ChevronRight, UserPlus, Check, LogOut, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';
import WhiteboardPanel from '../components/whiteboard/WhiteboardPanel';
import TaskBoardPanel from '../components/tasks/TaskBoardPanel';

const GREEN = 'var(--color-primary)';

const GroupPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { isDark } = useTheme();
  
  // Initialize activeTab from localStorage, default to 'chat'
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return localStorage.getItem(`activeTab_${id}`) || 'chat';
    } catch {
      return 'chat';
    }
  });
  const [copied, setCopied] = useState(false);
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [selectedNewAdmin, setSelectedNewAdmin] = useState('');
  const [leaveActionError, setLeaveActionError] = useState('');
  const [isLeaving, setIsLeaving] = useState(false);
  const [processingRequestId, setProcessingRequestId] = useState(null);
  const [requestActionError, setRequestActionError] = useState('');
  const [isAcceptingInvite, setIsAcceptingInvite] = useState(false);
  const [isDecliningInvite, setIsDecliningInvite] = useState(false);
  const [inviteActionError, setInviteActionError] = useState('');

  const { user } = useSelector((state) => state.auth);
  const { currentGroup, isLoading: groupLoading } = useSelector((state) => state.groups);

  const currentGroupMatchesRoute = currentGroup?._id === id;
  const isMember = currentGroupMatchesRoute && currentGroup?.members?.some((member) =>
    member?._id === user?._id || member === user?._id
  );
  const isAdmin = currentGroupMatchesRoute && (currentGroup?.createdBy?._id === user?._id || currentGroup?.createdBy === user?._id);
  const pendingJoinRequests = currentGroup?.joinRequests?.filter((request) => request.status === 'pending') || [];
  const adminCandidates = currentGroup?.members?.filter((member) => (member?._id || member) !== user?._id) || [];

  const onInvite = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    dispatch(setCurrentGroup(null));
    dispatch(resetChat());
    dispatch(getGroupById(id));

    return () => {
      socket.emit('leave_group', id);
      socket.disconnect();
      dispatch(reset());
      dispatch(resetChat());
    };
  }, [id, dispatch]);

  useEffect(() => {
    if (!currentGroupMatchesRoute || (!isMember && !isAdmin)) return undefined;

    dispatch(getGroupMessages(id));
    socket.connect();

    const handleReceiveMessage = (message) => dispatch(addMessage(message));
    const handleMessageUpdated = (updatedMessage) => dispatch(updateMessage(updatedMessage));
    const handleAccessRevoked = ({ groupId } = {}) => {
      if (groupId !== id) return;
      dispatch(resetChat());
      dispatch(setCurrentGroup(null));
      navigate('/dashboard', { replace: true });
    };

    socket.on('receive_message', handleReceiveMessage);
    socket.on('message_updated', handleMessageUpdated);
    socket.on('group_access_revoked', handleAccessRevoked);
    socket.on('group_access_denied', handleAccessRevoked);
    socket.emit('join_group', id, (result) => {
      if (!result?.ok) handleAccessRevoked({ groupId: id });
    });

    return () => {
      socket.emit('leave_group', id);
      socket.off('receive_message', handleReceiveMessage);
      socket.off('message_updated', handleMessageUpdated);
      socket.off('group_access_revoked', handleAccessRevoked);
      socket.off('group_access_denied', handleAccessRevoked);
      socket.disconnect();
    };
  }, [currentGroupMatchesRoute, dispatch, id, isAdmin, isMember, navigate]);

  // Save active tab to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(`activeTab_${id}`, activeTab);
    } catch (error) {
      console.error('Error saving active tab:', error);
    }
  }, [activeTab, id]);

  const handleAcceptInvite = async () => {
    try {
      setIsAcceptingInvite(true);
      setInviteActionError('');
      await dispatch(acceptInvite(id)).unwrap();
    } catch (error) {
      setInviteActionError(error);
    } finally {
      setIsAcceptingInvite(false);
    }
  };

  const handleDeclineInvite = async () => {
    try {
      setIsDecliningInvite(true);
      setInviteActionError('');
      await dispatch(declineInvite(id)).unwrap();
      dispatch(resetChat());
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setInviteActionError(error);
    } finally {
      setIsDecliningInvite(false);
    }
  };

  const handleReviewRequest = async (requestUserId, status) => {
    try {
      setProcessingRequestId(requestUserId);
      setRequestActionError('');
      await dispatch(reviewJoinRequest({ groupId: id, userId: requestUserId, status })).unwrap();
    } catch (error) {
      setRequestActionError(error || 'Unable to review this request.');
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleLeaveGroup = async (action = 'leave') => {
    try {
      setIsLeaving(true);
      setLeaveActionError('');
      const options = action === 'delete'
        ? { action: 'delete' }
        : isAdmin
          ? { action: 'transfer', newAdminId: selectedNewAdmin }
          : { action: 'leave' };
      await dispatch(leaveGroup({ groupId: id, options })).unwrap();
      setShowLeaveModal(false);
      navigate('/dashboard');
    } catch (error) {
      setLeaveActionError(error || 'Unable to leave this group.');
    } finally {
      setIsLeaving(false);
    }
  };

  if (groupLoading || (currentGroup && !currentGroupMatchesRoute)) {
    return (
      <div className="w-full min-h-screen flex flex-col justify-center items-center gap-6 py-12">
        <Loader2 className="w-16 h-16 animate-spin" style={{ color: GREEN }} />
        <p className="font-bold text-xl tracking-widest uppercase" style={{ color: isDark ? 'rgba(242,242,242,0.45)' : 'rgba(12,12,12,0.5)' }}>
          Syncing Workspace...
        </p>
      </div>
    );
  }

  if (!currentGroup) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center p-8 relative py-12">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-2xl p-12 rounded-3xl border backdrop-blur-lg"
          style={{
            background: isDark ? 'rgba(255,255,255,0.03)' : '#FFFFFF',
            borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
          }}
        >
          <h2 className="text-3xl font-black mb-4" style={{ fontFamily: "'Clash Display', sans-serif" }}>
            Workspace not found
          </h2>
          <p 
            className="mb-10 text-lg"
            style={{ color: isDark ? 'rgba(242,242,242,0.45)' : 'rgba(12,12,12,0.5)' }}
          >
            The study group you're looking for doesn't exist or you don't have access.
          </p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-white transition-all"
            style={{
              background: 'var(--color-primary-background)',
              boxShadow: '0 0 24px var(--color-primary-shadow)'
            }}
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Dashboard</span>
          </motion.button>
        </motion.div>
      </div>
    );
  }

  if (!isMember && !isAdmin) {
    return (
      <div
        className="w-full min-h-screen flex items-center justify-center p-5 sm:p-8 relative overflow-hidden"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 15% 15%, rgba(255,255,255,0.04), transparent 34%), #0C0C0C'
            : 'radial-gradient(circle at 15% 15%, rgba(17,17,17,0.04), transparent 34%), #F5F5F5'
        }}
      >
        <div
          className="absolute top-8 right-8 w-32 h-32 rounded-full border opacity-30"
          style={{ borderColor: GREEN }}
        />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-2xl rounded-4xl border overflow-hidden relative shadow-2xl"
          style={{
            background: isDark ? 'rgba(20,20,20,0.92)' : 'rgba(255,255,255,0.94)',
            borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
            boxShadow: isDark ? '0 24px 80px rgba(0,0,0,0.35)' : '0 24px 80px rgba(0,0,0,0.12)'
          }}
        >
          <div className="h-2" style={{ background: 'var(--color-primary-background)' }} />
          <div className="p-6 sm:p-10">
            <div className="flex items-start justify-between gap-5 mb-10">
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: 'var(--color-primary-tint)', color: GREEN }}
                >
                  <UserPlus className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] font-bold mb-1" style={{ color: GREEN }}>
                    Group Invitation
                  </p>
                  <p className="text-sm" style={{ color: isDark ? 'rgba(242,242,242,0.5)' : 'rgba(12,12,12,0.5)' }}>
                    You have been invited to study together
                  </p>
                </div>
              </div>
              <div
                className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-full text-xs font-bold border"
                style={{
                  color: GREEN,
                  borderColor: 'var(--color-primary-ring)',
                  background: 'var(--color-primary-tint)'
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: GREEN }} />
                Pending response
              </div>
            </div>

            <div className="mb-8">
              <h2 className="text-4xl sm:text-5xl font-black leading-tight mb-3" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                {currentGroup.name}
              </h2>
              <p className="text-lg font-semibold" style={{ color: GREEN }}>
                {currentGroup.subject}
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 mb-8">
              <div
                className="p-4 rounded-2xl border"
                style={{
                  background: isDark ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.025)',
                  borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'
                }}
              >
                <p className="text-xs uppercase tracking-widest font-bold mb-2" style={{ color: isDark ? 'rgba(242,242,242,0.4)' : 'rgba(12,12,12,0.4)' }}>
                  Hosted by
                </p>
                <p className="font-bold truncate">{currentGroup.createdBy?.name || 'StudySync member'}</p>
              </div>
              <div
                className="p-4 rounded-2xl border"
                style={{
                  background: isDark ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.025)',
                  borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'
                }}
              >
                <p className="text-xs uppercase tracking-widest font-bold mb-2" style={{ color: isDark ? 'rgba(242,242,242,0.4)' : 'rgba(12,12,12,0.4)' }}>
                  Members
                </p>
                <p className="font-bold">{currentGroup.members?.length || 0} studying together</p>
              </div>
            </div>

            <div
              className="border-l-2 pl-4 mb-10"
              style={{ borderColor: GREEN, color: isDark ? 'rgba(242,242,242,0.62)' : 'rgba(12,12,12,0.62)' }}
            >
              <p className="leading-relaxed">{currentGroup.description}</p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <button
              onClick={handleDeclineInvite}
              disabled={isDecliningInvite}
              className="w-full sm:w-auto px-5 py-3 rounded-xl font-bold border transition-all"
              style={{
                color: isDark ? '#F2F2F2' : '#0C0C0C',
                borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
                background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                opacity: isDecliningInvite ? 0.6 : 1,
              }}
            >
              {isDecliningInvite ? 'Declining...' : 'Decline'}
            </button>
            <button
              onClick={handleAcceptInvite}
              disabled={isAcceptingInvite}
              className="w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'var(--color-primary-background)', boxShadow: '0 10px 24px var(--color-primary-shadow)' }}
            >
              {isAcceptingInvite ? 'Accepting...' : 'Accept Invite'}
            </button>
            </div>
            {inviteActionError && (
              <p className="mt-4 text-sm font-semibold text-red-500" role="alert">{inviteActionError}</p>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  const tabs = [
    { id: 'chat', label: 'Discussions', icon: MessageSquare },
    { id: 'notes', label: 'Shared Notes', icon: FileText },
    { id: 'tasks', label: 'Tasks', icon: ClipboardList },
    { id: 'whiteboard', label: 'Whiteboard', icon: PenTool },
    { id: 'ai', label: 'AI Assistant', icon: Sparkles },
  ];

  const isWhiteboardFullscreen = activeTab === 'whiteboard';

  return (
    <div className={`w-full flex flex-col overflow-hidden ${isWhiteboardFullscreen ? 'fixed inset-0 z-[100] h-dvh p-0' : 'relative h-[calc(100dvh-4rem)] p-2 sm:p-3 lg:p-4'}`}>
      {showLeaveModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="w-full max-w-lg rounded-2xl border shadow-2xl p-6"
            style={{ background: isDark ? '#151515' : '#FFFFFF', borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}
          >
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs uppercase tracking-widest font-bold" style={{ color: GREEN }}>Group settings</p>
                <h2 className="text-2xl font-black mt-1">Leave {currentGroup.name}?</h2>
              </div>
              <button onClick={() => setShowLeaveModal(false)} className="w-9 h-9 rounded-lg border text-lg font-bold" aria-label="Close leave group dialog">×</button>
            </div>

            {leaveActionError && <div className="mb-4 rounded-xl border px-4 py-3 text-sm font-semibold" style={{ color: '#DC2626', borderColor: '#DC262655', background: '#DC262610' }}>{leaveActionError}</div>}

            {isAdmin ? (
              <div className="space-y-4">
                <p className="text-sm" style={{ color: isDark ? 'rgba(242,242,242,0.65)' : 'rgba(12,12,12,0.65)' }}>
                  You are the admin. Assign another member before leaving, or permanently delete this group.
                </p>
                <label className="block text-sm font-bold">
                  New group admin
                  <select
                    value={selectedNewAdmin}
                    onChange={(event) => setSelectedNewAdmin(event.target.value)}
                    className="mt-2 w-full rounded-xl border px-4 py-3 bg-transparent"
                    style={{ borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)' }}
                  >
                    <option value="">Select a member</option>
                    {adminCandidates.map((member) => <option key={member._id || member} value={member._id || member}>{member.name || 'Group member'}</option>)}
                  </select>
                </label>
                <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
                  <button onClick={() => handleLeaveGroup('delete')} disabled={isLeaving} className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold border disabled:opacity-50" style={{ color: '#DC2626', borderColor: '#DC262655' }}>
                    <Trash2 className="w-4 h-4" /> Delete Group
                  </button>
                  <button onClick={() => handleLeaveGroup('transfer')} disabled={isLeaving || !selectedNewAdmin} className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-white disabled:opacity-50" style={{ background: 'var(--color-primary-background)' }}>
                    <LogOut className="w-4 h-4" /> Assign New Admin and Leave
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowLeaveModal(false)} className="px-4 py-3 rounded-xl font-bold border">Cancel</button>
                <button onClick={() => handleLeaveGroup()} disabled={isLeaving} className="inline-flex items-center gap-2 px-4 py-3 rounded-xl font-bold text-white disabled:opacity-50" style={{ background: 'var(--color-primary-background)' }}>
                  <LogOut className="w-4 h-4" /> Leave Group
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {showRequestsModal && isAdmin && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
            style={{
              background: isDark ? '#151515' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'
            }}
          >
            <div className="flex items-center justify-between p-5 border-b" style={{ borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }}>
              <div>
                <p className="text-xs uppercase tracking-widest font-bold" style={{ color: GREEN }}>Admin review</p>
                <h2 className="text-xl font-black mt-1">Pending join requests</h2>
              </div>
              <button
                onClick={() => setShowRequestsModal(false)}
                className="w-9 h-9 rounded-lg border text-lg font-bold"
                aria-label="Close join requests"
              >
                ×
              </button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {requestActionError && (
                <div className="mb-4 rounded-xl border px-4 py-3 text-sm font-semibold" style={{ color: '#DC2626', borderColor: '#DC262655', background: '#DC262610' }}>
                  {requestActionError}
                </div>
              )}
              {pendingJoinRequests.length > 0 ? (
                <div className="space-y-3">
                  {requestActionError && (
                    <p className="text-sm font-semibold text-red-500" role="alert">{requestActionError}</p>
                  )}
                  {pendingJoinRequests.map((request) => {
                    const requestUser = request.user || request;
                    const requestUserId = requestUser?._id || requestUser;
                    return (
                      <div key={requestUserId} className="flex items-center justify-between gap-4 p-3 rounded-xl border" style={{ borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }}>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-white shrink-0" style={{ background: 'var(--color-primary-background)' }}>
                            {(requestUser?.name || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold truncate">{requestUser?.name || 'StudySync member'}</p>
                            <p className="text-xs truncate" style={{ color: isDark ? 'rgba(242,242,242,0.5)' : 'rgba(12,12,12,0.5)' }}>{requestUser?.email || 'Wants to join this group'}</p>
                          </div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => handleReviewRequest(requestUserId, 'rejected')} disabled={processingRequestId === requestUserId} className="px-3 py-2 rounded-lg border text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed" style={{ color: '#DC2626', borderColor: '#DC262655' }}>
                            {processingRequestId === requestUserId ? 'Working...' : 'Reject'}
                          </button>
                          <button onClick={() => handleReviewRequest(requestUserId, 'approved')} disabled={processingRequestId === requestUserId} className="px-3 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed" style={{ background: 'var(--color-primary-background)' }}>
                            Accept
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center">
                  <Users className="w-10 h-10 mx-auto mb-3" style={{ color: GREEN }} />
                  <p className="font-bold">No pending requests</p>
                  <p className="text-sm mt-1" style={{ color: isDark ? 'rgba(242,242,242,0.5)' : 'rgba(12,12,12,0.5)' }}>New requests will appear here.</p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* Content */}
      <div className={`flex flex-col ${isWhiteboardFullscreen ? 'gap-0' : 'gap-2 sm:gap-3'} flex-1 overflow-hidden min-h-0`}>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`${isWhiteboardFullscreen ? 'hidden' : 'flex'} flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-2.5 rounded-2xl border backdrop-blur-lg flex-shrink-0`}
          style={{
            background: isDark ? 'rgba(255,255,255,0.03)' : '#FFFFFF',
            borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
          }}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/dashboard')}
              className="p-2 rounded-xl transition-all border flex-shrink-0"
              style={{
                background: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.02)',
                borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
              }}
            >
              <ArrowLeft className="w-5 h-5" />
            </motion.button>
            <div>
              <div className="flex items-center gap-1.5 sm:gap-3 text-[10px] sm:text-sm font-bold uppercase tracking-widest mb-1 min-w-0" style={{ color: isDark ? 'rgba(242,242,242,0.45)' : 'rgba(12,12,12,0.45)' }}>
                <span className="truncate">{currentGroup.subject}</span>
                <ChevronRight className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
                <span className="truncate" style={{ color: GREEN }}>{currentGroup.name}</span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black truncate" style={{ fontFamily: "'Clash Display', sans-serif" }}>
                {currentGroup.name}
              </h1>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 lg:gap-4">
            {isAdmin && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setShowRequestsModal(true)}
                aria-label={`Join requests${pendingJoinRequests.length ? `, ${pendingJoinRequests.length} pending` : ''}`}
                title="Join requests"
                className="relative flex items-center gap-2 px-3 py-2 rounded-xl font-bold transition-all border text-sm"
                style={{
                  background: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.02)',
                  borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                  color: isDark ? '#F2F2F2' : '#0C0C0C'
                }}
              >
                <Users className="w-4 h-4" />
                <span className="hidden sm:inline">Join requests</span>
                {pendingJoinRequests.length > 0 && (
                  <span className="min-w-5 h-5 px-1 rounded-full text-xs flex items-center justify-center text-white" style={{ background: 'var(--color-primary-background)' }}>
                    {pendingJoinRequests.length}
                  </span>
                )}
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onInvite}
              className="flex items-center gap-2 px-3 py-2 rounded-xl font-bold transition-all border text-sm"
              style={{
                background: copied ? 'var(--color-primary-tint)' : 'var(--color-primary-background)',
                borderColor: copied ? GREEN : GREEN,
                color: copied ? GREEN : '#fff'
              }}
            >
              {copied ? <Check className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              <span>{copied ? 'Link Copied!' : 'Invite'}</span>
            </motion.button>
            {isMember && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => { setLeaveActionError(''); setShowLeaveModal(true); }}
                aria-label="Leave group"
                title="Leave group"
                className="flex items-center gap-2 px-3 py-2 rounded-xl font-bold transition-all border text-sm"
                style={{
                  background: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.02)',
                  borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                  color: isDark ? '#F2F2F2' : '#0C0C0C'
                }}
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Leave Group</span>
              </motion.button>
            )}
            
            <div className="flex -space-x-2 px-2.5 py-1 rounded-xl border" style={{
              background: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
              borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
            }}>
              {currentGroup.members?.slice(0, 5).map((member, i) => (
                <div 
                  key={i} 
                  className={`${i > 2 ? 'hidden sm:inline-flex' : 'inline-flex'} h-7 w-7 sm:h-8 sm:w-8 rounded-lg items-center justify-center font-bold text-xs border-2 flex-shrink-0`}
                  title={member?.name || 'User'}
                  style={{
                    background: 'var(--color-primary-background)',
                    color: '#fff',
                    borderColor: isDark ? '#0C0C0C' : '#F5F5F5'
                  }}
                >
                  {member?.name ? member.name.charAt(0) : '?'}
                </div>
              ))}
              {currentGroup.members?.length > 3 && (
                <div className="flex sm:hidden items-center justify-center h-7 w-7 rounded-lg font-bold text-xs border-2 flex-shrink-0"
                  style={{
                    background: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                    borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
                  }}
                >
                  +{currentGroup.members.length - 3}
                </div>
              )}
              {currentGroup.members?.length > 5 && (
                <div className="hidden sm:flex items-center justify-center h-8 w-8 rounded-lg font-bold text-xs border-2 flex-shrink-0"
                  style={{
                    background: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                    borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
                  }}
                >
                  +{currentGroup.members.length - 5}
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* Main Content */}
        <div
          className={`flex-1 flex overflow-hidden min-h-0 ${isWhiteboardFullscreen ? '' : 'rounded-xl sm:rounded-2xl border'}`}
          style={{
            background: isDark ? 'rgba(255,255,255,0.03)' : '#FFFFFF',
            borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
          }}
        >
          {/* Desktop tab rail */}
          <div className={`hidden lg:flex flex-col items-center gap-2 p-2 w-[4.25rem] flex-shrink-0 border-r ${isWhiteboardFullscreen ? '!hidden' : ''}`} style={{ borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)' }}>
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setActiveTab(tab.id)}
                  className="p-3 rounded-xl transition-all border"
                  style={{
                    background: isActive ? 'var(--color-primary-background)' : (isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)'),
                    borderColor: isActive ? GREEN : (isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'),
                    color: isActive ? '#fff' : (isDark ? '#F2F2F2' : '#0C0C0C'),
                    boxShadow: isActive ? '0 0 24px var(--color-primary-shadow)' : 'none'
                  }}
                  title={tab.label}
                >
                  <Icon className="w-6 h-6" />
                </motion.button>
              );
            })}
          </div>

          {/* Content Pane */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`${isWhiteboardFullscreen ? 'fixed inset-0 z-[100]' : 'relative flex-1'} flex overflow-hidden backdrop-blur-lg min-h-0 flex-col`}
            style={{
              background: isDark ? 'rgba(255,255,255,0.03)' : '#FFFFFF'
            }}
          >
            {/* Mobile Tab Selector (Hidden on Desktop) */}
            <div className={`${isWhiteboardFullscreen ? 'hidden' : 'flex'} lg:hidden gap-2 p-2 sm:p-3 sm:px-4 border-b relative z-50`} style={{ borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)' }}>
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setActiveTab(tab.id)}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg transition-all border text-xs sm:text-sm font-semibold"
                    title={tab.label}
                    aria-label={tab.label}
                    aria-pressed={isActive}
                    style={{
                      background: isActive ? 'var(--color-primary-background)' : (isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)'),
                      borderColor: isActive ? GREEN : (isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'),
                      color: isActive ? '#fff' : (isDark ? '#F2F2F2' : '#0C0C0C'),
                      boxShadow: isActive ? '0 0 16px var(--color-primary-shadow)' : 'none'
                    }}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="hidden sm:inline">{tab.label}</span>
                  </motion.button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              {activeTab === 'chat' && (
                <motion.div
                  key="chat"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="absolute lg:static inset-0 top-12 lg:inset-auto lg:top-auto w-full lg:h-auto flex-1 flex flex-col min-h-0"
                >
                  <ChatWindow groupId={id} />
                </motion.div>
              )}
              {activeTab === 'notes' && (
                <motion.div
                  key="notes"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="absolute lg:static inset-0 top-12 lg:inset-auto lg:top-auto w-full lg:h-auto flex-1 flex flex-col overflow-hidden min-h-0"
                >
                  <NotesEditor groupId={id} />
                </motion.div>
              )}
              {activeTab === 'ai' && (
                <motion.div
                  key="ai"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="absolute lg:static inset-0 top-12 lg:inset-auto lg:top-auto w-full lg:h-auto flex-1 flex flex-col overflow-hidden min-h-0"
                >
                  <AIAssistantPanel groupId={id} />
                </motion.div>
              )}
              {activeTab === 'tasks' && (
                <motion.div
                  key="tasks"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="absolute lg:static inset-0 top-12 lg:inset-auto lg:top-auto w-full lg:h-auto flex-1 flex flex-col overflow-hidden min-h-0"
                >
                  <TaskBoardPanel groupId={id} />
                </motion.div>
              )}
              {activeTab === 'whiteboard' && (
                <motion.div
                  key="whiteboard"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="relative w-full flex-1 flex flex-col overflow-hidden min-h-0"
                >
                  <WhiteboardPanel
                    groupId={id}
                    groupName={currentGroup.name}
                    onBack={() => setActiveTab('chat')}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default GroupPage;

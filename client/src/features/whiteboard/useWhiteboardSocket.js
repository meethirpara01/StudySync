import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import socket from '../../sockets/socketClient';
import whiteboardService from '../../services/whiteboardService';
import {
  acknowledgeWhiteboardOperation,
  receiveWhiteboardHistoryOperation,
  receiveWhiteboardOperation,
  receiveWhiteboardTitle,
  queueWhiteboardOperation,
  setWhiteboardConnectionStatus,
  setWhiteboardCursor,
  setWhiteboardError,
  setWhiteboardPresence,
  setWhiteboardState,
} from './whiteboardSlice';

const useWhiteboardSocket = (groupId, userId) => {
  const dispatch = useDispatch();
  const { operations, pendingOperations } = useSelector((state) => state.whiteboard);
  const joinedRef = useRef(false);
  const joiningRef = useRef(false);
  const joinRoomRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryAttemptRef = useRef(0);
  const mountedRef = useRef(false);
  const joinRequestIdRef = useRef(0);
  const sendChainRef = useRef(Promise.resolve(true));
  const lastJoinedKeyRef = useRef('');
  const lastCursorSentAtRef = useRef(0);
  const pendingRef = useRef([]);
  const [ownedOperationIds, setOwnedOperationIds] = useState(() => new Set());
  const [historyInProgress, setHistoryInProgress] = useState(false);
  const isOperationOwnedByUser = useCallback((operation) => {
    if (ownedOperationIds.has(operation.operationId)) return true;
    const operationUserId = operation.userId && typeof operation.userId === 'object'
      ? operation.userId._id || operation.userId.id
      : operation.userId;
    return operationUserId != null && String(operationUserId) === String(userId);
  }, [ownedOperationIds, userId]);

  const scheduleJoinRetry = useCallback(() => {
    if (!mountedRef.current || retryTimerRef.current || !socket.connected) return;
    const delay = Math.min(30000, 1000 * (2 ** retryAttemptRef.current));
    retryAttemptRef.current = Math.min(retryAttemptRef.current + 1, 5);
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      joinRoomRef.current?.();
    }, delay);
  }, []);

  const sendOperation = useCallback((operation) => new Promise((resolve) => {
    if (!socket.connected || !joinedRef.current) {
      resolve(false);
      return;
    }

    socket.timeout(12000).emit(
      'whiteboard:operation',
      { groupId, operation },
      (timeoutError, response) => {
        if (timeoutError) {
          joinedRef.current = false;
          dispatch(setWhiteboardConnectionStatus('offline'));
          dispatch(setWhiteboardError('Your edit is saved on this device and will sync when reconnected.'));
          joinRoomRef.current?.();
          resolve(false);
          return;
        }
        if (!response?.ok) {
          dispatch(setWhiteboardError(response?.message || 'This edit could not be synced.'));
          if (response?.statusCode === 409) joinRoomRef.current?.();
          resolve(false);
          return;
        }

        pendingRef.current = whiteboardService.removePendingOperation(groupId, operation.operationId);
        dispatch(acknowledgeWhiteboardOperation({
          operationId: operation.operationId,
          result: response.result,
        }));
        resolve(true);
      }
    );
  }), [dispatch, groupId]);

  const enqueueOperation = useCallback((operation) => {
    const queued = sendChainRef.current.then(() => sendOperation(operation));
    sendChainRef.current = queued.catch(() => false);
    return queued;
  }, [sendOperation]);

  const processJoinedState = useCallback(async (state) => {
    if (!state?.whiteboard || !Array.isArray(state.elements)) return;
    const userOperationIds = new Set(
      (state.operations || []).map((operation) => operation.operationId)
    );
    retryAttemptRef.current = 0;
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    const joinKey = `${socket.id}:${state.whiteboard._id}:${state.whiteboard.version}`;
    if (lastJoinedKeyRef.current === joinKey) return;
    lastJoinedKeyRef.current = joinKey;
    joinedRef.current = true;
    joiningRef.current = false;

    const appliedIds = new Set((state.operations || []).map((operation) => operation.operationId));
    const rebased = whiteboardService.rebasePendingOperations(
      whiteboardService.getPendingOperations(groupId),
      state.elements,
      appliedIds
    );
    pendingRef.current = rebased.operations;
    for (const operation of pendingRef.current) {
      userOperationIds.add(operation.operationId);
    }
    setOwnedOperationIds(userOperationIds);
    whiteboardService.savePendingOperations(groupId, pendingRef.current);
    dispatch(setWhiteboardState({
      groupId,
      ...state,
      pendingOperations: pendingRef.current,
    }));
    if (rebased.conflictCount) {
      dispatch(setWhiteboardError(
        'Some offline edits conflicted with newer changes and could not be restored.'
      ));
    }

    for (const operation of pendingRef.current) {
      const synced = await enqueueOperation(operation);
      if (!synced) break;
    }
  }, [dispatch, enqueueOperation, groupId, setOwnedOperationIds]);

  const joinRoom = useCallback(() => {
    if (!socket.connected || joiningRef.current) return;
    joiningRef.current = true;
    joinedRef.current = false;
    lastJoinedKeyRef.current = '';
    dispatch(setWhiteboardConnectionStatus('syncing'));
    const requestId = ++joinRequestIdRef.current;

    socket.timeout(30000).emit('whiteboard:join', { groupId }, (timeoutError, response) => {
      if (requestId !== joinRequestIdRef.current) return;
      if (timeoutError) {
        joiningRef.current = false;
        dispatch(setWhiteboardConnectionStatus('offline'));
        dispatch(setWhiteboardError('Unable to connect to the whiteboard. Your local edits are preserved.'));
        scheduleJoinRetry();
        return;
      }
      if (!response?.ok) {
        joiningRef.current = false;
        dispatch(setWhiteboardConnectionStatus('error'));
        dispatch(setWhiteboardError(response?.message || 'Unable to join this whiteboard.'));
        if ((response?.statusCode || 500) >= 500) scheduleJoinRetry();
        return;
      }
      processJoinedState(response.state);
    });
  }, [dispatch, groupId, processJoinedState, scheduleJoinRetry]);
  useEffect(() => {
    joinRoomRef.current = joinRoom;
  }, [joinRoom]);

  useEffect(() => {
    mountedRef.current = true;
    const handleConnect = () => {
      retryAttemptRef.current = 0;
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      lastJoinedKeyRef.current = '';
      joinRoom();
    };
    const handleDisconnect = () => {
      joinedRef.current = false;
      joiningRef.current = false;
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      dispatch(setWhiteboardConnectionStatus('offline'));
    };
    const handleConnectError = () => {
      dispatch(setWhiteboardConnectionStatus('error'));
      dispatch(setWhiteboardError('Whiteboard connection failed. Check your connection and retry.'));
    };
    const handleOperation = (result) => dispatch(receiveWhiteboardOperation(result));
    const handleHistoryOperation = (result) => dispatch(receiveWhiteboardHistoryOperation(result));
    const handleTitle = (whiteboard) => dispatch(receiveWhiteboardTitle(whiteboard));
    const handlePresence = (presence) => dispatch(setWhiteboardPresence(presence));
    const handleCursor = (cursor) => dispatch(setWhiteboardCursor(cursor));
    const handleWhiteboardError = ({ message }) => {
      if (message) dispatch(setWhiteboardError(message));
    };
    const handleOnline = () => {
      if (socket.connected && !joinedRef.current) {
        joiningRef.current = false;
        joinRoom();
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('whiteboard:operation', handleOperation);
    socket.on('whiteboard:undo', handleHistoryOperation);
    socket.on('whiteboard:redo', handleHistoryOperation);
    socket.on('whiteboard:title', handleTitle);
    socket.on('whiteboard:presence', handlePresence);
    socket.on('whiteboard:cursor-update', handleCursor);
    socket.on('whiteboard:error', handleWhiteboardError);
    window.addEventListener('online', handleOnline);

    if (socket.connected) joinRoom();
    else dispatch(setWhiteboardConnectionStatus('connecting'));

    return () => {
      socket.emit('whiteboard:leave', { groupId });
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('whiteboard:operation', handleOperation);
      socket.off('whiteboard:undo', handleHistoryOperation);
      socket.off('whiteboard:redo', handleHistoryOperation);
      socket.off('whiteboard:title', handleTitle);
      socket.off('whiteboard:presence', handlePresence);
      socket.off('whiteboard:cursor-update', handleCursor);
      socket.off('whiteboard:error', handleWhiteboardError);
      window.removeEventListener('online', handleOnline);
      mountedRef.current = false;
      joinRequestIdRef.current += 1;
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      joinedRef.current = false;
      joiningRef.current = false;
    };
  }, [dispatch, groupId, joinRoom, processJoinedState]);

  const submitOperation = useCallback((operationData) => {
    const operation = {
      ...operationData,
      operationId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    };
    setOwnedOperationIds((current) => new Set(current).add(operation.operationId));
    pendingRef.current = whiteboardService.addPendingOperation(groupId, operation);
    dispatch(queueWhiteboardOperation({ groupId, operation }));
    if (joinedRef.current) enqueueOperation(operation);
    return operation;
  }, [dispatch, enqueueOperation, groupId, setOwnedOperationIds]);

  const sendHistoryOperation = useCallback((eventName, isUndo) => {
    if (!joinedRef.current || !socket.connected) {
      dispatch(setWhiteboardError('Reconnect to the whiteboard before using undo or redo.'));
      return;
    }
    if (pendingOperations.length) {
      dispatch(setWhiteboardError('Wait for your edits to sync before using undo or redo.'));
      return;
    }
    if (historyInProgress) return;
    const candidates = operations
      .filter(isOperationOwnedByUser)
      .filter((operation) => !operation.undoOf && !operation.redoOf)
      .filter((operation) => isUndo
        ? !operation.undoneBy || operation.redoneBy
        : operation.undoneBy && !operation.redoneBy)
      .sort((left, right) => right.boardVersion - left.boardVersion);
    const target = candidates[0];
    if (!target) {
      dispatch(setWhiteboardError(
        isUndo ? 'There is no synced edit to undo.' : 'There is no edit to redo.'
      ));
      return;
    }

    setHistoryInProgress(true);
    socket.timeout(12000).emit(
      eventName,
      { groupId, operationId: target.operationId },
      (timeoutError, response) => {
        setHistoryInProgress(false);
        if (timeoutError || !response?.ok) {
          dispatch(setWhiteboardError(
            response?.message || 'Undo or redo could not be synced. Please try again.'
          ));
          if (response?.statusCode === 409) joinRoomRef.current?.();
          return;
        }
        dispatch(receiveWhiteboardHistoryOperation(response.result));
      }
    );
  }, [dispatch, groupId, historyInProgress, isOperationOwnedByUser, operations, pendingOperations.length]);

  const emitCursor = useCallback((position) => {
    const now = Date.now();
    if (!joinedRef.current || now - lastCursorSentAtRef.current < 50) return;
    lastCursorSentAtRef.current = now;
    socket.emit('whiteboard:cursor-move', position);
  }, []);

  const retryConnection = useCallback(() => {
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    retryAttemptRef.current = 0;
    joiningRef.current = false;
    joinedRef.current = false;
    if (socket.connected) joinRoom();
    else {
      dispatch(setWhiteboardConnectionStatus('connecting'));
      socket.connect();
    }
  }, [dispatch, joinRoom]);

  const pendingIds = new Set(pendingOperations.map((operation) => operation.operationId));
  const ownOperations = operations.filter(isOperationOwnedByUser)
    .filter((operation) => !operation.undoOf && !operation.redoOf);
  const canUndo = !pendingOperations.length && !historyInProgress && ownOperations.some((operation) =>
    (!operation.undoneBy || operation.redoneBy) && !pendingIds.has(operation.operationId)
  );
  const canRedo = !pendingOperations.length && !historyInProgress && ownOperations.some((operation) =>
    operation.undoneBy && !operation.redoneBy
  );

  return {
    submitOperation,
    undo: () => sendHistoryOperation('whiteboard:undo', true),
    redo: () => sendHistoryOperation('whiteboard:redo', false),
    emitCursor,
    retryConnection,
    canUndo,
    canRedo,
  };
};

export default useWhiteboardSocket;

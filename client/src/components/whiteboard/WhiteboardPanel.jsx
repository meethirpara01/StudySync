import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import {
  clearWhiteboardError,
  createOrGetWhiteboard,
  setWhiteboardError,
  updateWhiteboardTitle,
} from '../../features/whiteboard/whiteboardSlice';
import useWhiteboardSocket from '../../features/whiteboard/useWhiteboardSocket';
import whiteboardService from '../../services/whiteboardService';
import { useTheme } from '../../context/ThemeContext';
import WhiteboardCanvas from './WhiteboardCanvas';
import WhiteboardPropertiesPanel from './WhiteboardPropertiesPanel';
import WhiteboardToolbar from './WhiteboardToolbar';
import WhiteboardTopbar from './WhiteboardTopbar';
import { WHITEBOARD_BLACK, WHITEBOARD_WHITE } from './whiteboardTheme';

const toolShortcuts = {
  v: 'select',
  h: 'hand',
  p: 'freehand',
  b: 'highlighter',
  e: 'eraser',
  l: 'line',
  r: 'rectangle',
  o: 'ellipse',
  a: 'arrow',
  c: 'connector',
  t: 'text',
  n: 'sticky-note',
};

const WhiteboardPanel = ({ groupId, groupName, onBack }) => {
  const dispatch = useDispatch();
  const { isDark } = useTheme();
  const { user } = useSelector((state) => state.auth);
  const {
    whiteboard,
    requestedGroupId,
    elements,
    operations,
    presence,
    cursors,
    isLoading,
    isError,
    message,
    connectionStatus,
  } = useSelector((state) => state.whiteboard);
  const [activeTool, setActiveTool] = useState('select');
  const [selectedIds, setSelectedIds] = useState([]);
  const [gridEnabled, setGridEnabled] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [showProperties, setShowProperties] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);

  const currentUserId = user?._id?.toString() || '';
  const whiteboardGroupId = typeof whiteboard?.groupId === 'object'
    ? whiteboard.groupId?._id?.toString()
    : whiteboard?.groupId?.toString();
  const boardMatchesGroup = whiteboardGroupId === groupId;

  const {
    submitOperation,
    undo,
    redo,
    emitCursor,
    canUndo,
    canRedo,
    retryConnection,
  } = useWhiteboardSocket(groupId, currentUserId);

  useEffect(() => {
    dispatch(createOrGetWhiteboard(groupId));
  }, [dispatch, groupId]);

  const selectedElements = useMemo(() => selectedIds
    .map((id) => elements.find((element) => element.elementId === id))
    .filter((element) => element && !element.isDeleted), [elements, selectedIds]);

  const deleteSelection = useCallback(() => {
    selectedElements.forEach((element) => submitOperation({
      elementId: element.elementId,
      operationType: 'delete',
      elementType: element.type,
      baseVersion: element.version,
      properties: element.properties,
    }));
    setSelectedIds([]);
  }, [selectedElements, submitOperation]);

  const updateSelection = useCallback((properties) => {
    selectedElements.forEach((element) => submitOperation({
      elementId: element.elementId,
      operationType: 'update',
      elementType: element.type,
      baseVersion: element.version,
      beforeProperties: element.properties,
      properties: { ...element.properties, ...properties },
    }));
  }, [selectedElements, submitOperation]);

  const orderSelection = useCallback((direction) => {
    const zValues = elements.map((element) => element.properties?.zIndex || 0);
    const currentMax = Math.max(0, ...zValues);
    selectedElements.forEach((element, index) => {
      const zIndex = direction === 'front'
        ? currentMax + index + 1
        : Math.min(...zValues) - selectedElements.length + index;
      submitOperation({
        elementId: element.elementId,
        operationType: 'update',
        elementType: element.type,
        baseVersion: element.version,
        beforeProperties: element.properties,
        properties: { ...element.properties, zIndex },
      });
    });
  }, [elements, selectedElements, submitOperation]);

  const handleTitleSave = useCallback(async (title) => {
    await dispatch(updateWhiteboardTitle({ groupId, title })).unwrap();
  }, [dispatch, groupId]);

  const handleImageUpload = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setIsUploading(true);
    dispatch(clearWhiteboardError());
    try {
      const uploaded = await whiteboardService.uploadWhiteboardImage(groupId, file);
      const dimensions = await new Promise((resolve, reject) => {
        const image = new window.Image();
        const url = URL.createObjectURL(file);
        image.onload = () => {
          URL.revokeObjectURL(url);
          resolve({ width: image.naturalWidth, height: image.naturalHeight });
        };
        image.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('The image could not be opened.'));
        };
        image.src = url;
      });
      const scale = Math.min(1, 600 / dimensions.width, 420 / dimensions.height);
      const size = {
        width: Math.max(1, Math.round(dimensions.width * scale)),
        height: Math.max(1, Math.round(dimensions.height * scale)),
      };
      const center = canvasRef.current?.getCenter() || { x: 80, y: 80 };
      submitOperation({
        elementId: crypto.randomUUID(),
        operationType: 'create',
        elementType: 'image',
        properties: {
          x: center.x - size.width / 2,
          y: center.y - size.height / 2,
          ...size,
          src: uploaded.src,
          fileId: uploaded.fileId,
          stroke: isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK,
          strokeWidth: 1,
          opacity: 1,
        },
      });
      setActiveTool('select');
    } catch (error) {
      dispatch(setWhiteboardError(
        error.response?.data?.message || error.message || 'Unable to upload this image.'
      ));
    } finally {
      setIsUploading(false);
    }
  }, [dispatch, groupId, isDark, submitOperation]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const target = event.target;
      if (target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (key === 'delete' || key === 'backspace') {
        if (selectedIds.length) {
          event.preventDefault();
          deleteSelection();
        }
        return;
      }
      if (key === 'escape') {
        setSelectedIds([]);
        setActiveTool('select');
        return;
      }
      if (!event.metaKey && !event.ctrlKey && !event.altKey && toolShortcuts[key]) {
        setActiveTool(toolShortcuts[key]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteSelection, redo, selectedIds.length, undo]);

  if (isLoading && (!boardMatchesGroup || requestedGroupId !== groupId)) {
    return (
      <div className={`flex flex-1 items-center justify-center ${isDark ? 'bg-[#0C0C0C] text-gray-300' : 'bg-[#F5F7F5] text-gray-600'}`}>
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-black dark:text-white" />
        Preparing the group whiteboard...
      </div>
    );
  }

  if (isError && !boardMatchesGroup) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertCircle className="h-8 w-8 text-red-500" />
        <p className={isDark ? 'text-red-300' : 'text-red-600'} role="alert">{message}</p>
        <button
          type="button"
          onClick={() => dispatch(createOrGetWhiteboard(groupId))}
          className="inline-flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  if (!boardMatchesGroup) return null;

  return (
    <section className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${isDark ? 'bg-[#0C0C0C]' : 'bg-[#F5F7F5]'}`}>
      <WhiteboardTopbar
        board={whiteboard}
        groupName={groupName}
        presence={presence}
        currentUserId={currentUserId}
        isDark={isDark}
        connectionStatus={connectionStatus}
        isError={isError}
        onBack={onBack}
        onTitleSave={handleTitleSave}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onRetryConnection={retryConnection}
        showProperties={showProperties}
        onToggleProperties={() => setShowProperties((visible) => !visible)}
        onExportAll={() => canvasRef.current?.exportAll()}
        onExportSelection={() => canvasRef.current?.exportSelection()}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <WhiteboardToolbar
          activeTool={activeTool}
          onSelectTool={(tool) => {
            if (tool === 'image') {
              fileInputRef.current?.click();
              return;
            }
            setActiveTool(tool);
          }}
        />
        <WhiteboardCanvas
          ref={canvasRef}
          elements={elements}
          selectedIds={selectedIds}
          activeTool={activeTool}
          cursors={cursors}
          isDark={isDark}
          gridEnabled={gridEnabled}
          snapToGrid={snapToGrid}
          onToggleGrid={() => setGridEnabled((enabled) => !enabled)}
          onToggleSnap={() => setSnapToGrid((enabled) => !enabled)}
          onToolChange={setActiveTool}
          onSelectIds={setSelectedIds}
          onSubmitOperation={submitOperation}
          onCursorMove={emitCursor}
        />
        <WhiteboardPropertiesPanel
          selectedElements={selectedElements}
          onUpdateSelection={updateSelection}
          onDeleteSelection={deleteSelection}
          onOrderSelection={orderSelection}
          isDark={isDark}
          isVisible={showProperties}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={handleImageUpload}
      />

      {isUploading && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/20 backdrop-blur-[1px]">
          <div className="flex items-center gap-3 rounded-xl bg-white px-5 py-4 text-sm font-semibold text-gray-800 shadow-xl dark:bg-[#0F0F0F] dark:text-gray-100">
            <Loader2 className="h-5 w-5 animate-spin text-black dark:text-white" />
            Uploading image...
          </div>
        </div>
      )}

      {isError && message && (
        <div role="alert" className="absolute bottom-16 left-1/2 z-30 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-start gap-3 rounded-lg border border-red-200 bg-white px-4 py-3 text-sm text-red-700 shadow-xl dark:border-red-900 dark:bg-[#251717] dark:text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
          <button type="button" aria-label="Dismiss whiteboard error" onClick={() => dispatch(clearWhiteboardError())} className="shrink-0 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-950">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="sr-only" aria-live="polite">
        {operations.length} whiteboard operations synced
      </div>
    </section>
  );
};

export default WhiteboardPanel;

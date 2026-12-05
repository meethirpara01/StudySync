import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import Konva from 'konva';
import {
  Arrow as KonvaArrow,
  Ellipse as KonvaEllipse,
  Group,
  Image as KonvaImage,
  Layer,
  Line as KonvaLine,
  Rect as KonvaRect,
  Stage,
  Text as KonvaText,
  Transformer,
} from 'react-konva';
import { Grid2X2, Grid3X3, Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import {
  getVisibleElementColor,
  WHITEBOARD_BLACK,
  WHITEBOARD_WHITE,
} from './whiteboardTheme';

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const DEFAULT_CANVAS = { width: 1200, height: 800 };

const flatPoints = (points = []) => points.flatMap((point) => [point.x, point.y]);
const linePoints = (properties) => [
  properties.directionX < 0 ? properties.width : 0,
  properties.directionY < 0 ? properties.height : 0,
  properties.directionX < 0 ? 0 : properties.width,
  properties.directionY < 0 ? 0 : properties.height,
];
const getPointer = (stage, view) => {
  const pointer = stage.getPointerPosition();
  if (!pointer) return null;
  return {
    x: (pointer.x - view.x) / view.scale,
    y: (pointer.y - view.y) / view.scale,
  };
};
const elementBounds = (element) => {
  const properties = element.properties || {};
  const points = properties.points || [];
  if (points.length) {
    const minX = Math.min(0, ...points.map((point) => point.x));
    const minY = Math.min(0, ...points.map((point) => point.y));
    const maxX = Math.max(0, ...points.map((point) => point.x));
    const maxY = Math.max(0, ...points.map((point) => point.y));
    return {
      x: (properties.x || 0) + minX,
      y: (properties.y || 0) + minY,
      width: Math.max(maxX - minX, 24),
      height: Math.max(maxY - minY, 24),
    };
  }
  const width = Math.abs(properties.width || 0);
  const height = Math.abs(properties.height || 0);
  return {
    x: properties.x || 0,
    y: properties.y || 0,
    width: Math.max(width, 24),
    height: Math.max(height, 24),
  };
};

const CanvasImage = ({ src, ...props }) => {
  const [image, setImage] = useState(null);
  useEffect(() => {
    let active = true;
    const loadedImage = new window.Image();
    loadedImage.onload = () => {
      if (active) setImage(loadedImage);
    };
    loadedImage.onerror = () => {
      if (active) setImage(null);
    };
    loadedImage.src = src;
    return () => {
      active = false;
      loadedImage.onload = null;
      loadedImage.onerror = null;
    };
  }, [src]);
  return image ? <KonvaImage image={image} {...props} /> : null;
};

const Shape = ({
  element,
  onSelect,
  onEdit,
  onDragEnd,
  onTransformEnd,
  isSelected,
  draggable,
  isDark,
}) => {
  const { type, properties = {} } = element;
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    stroke = WHITEBOARD_BLACK,
    fill = 'transparent',
    strokeWidth = 3,
    opacity = 1,
    rotation = 0,
  } = properties;
  const visibleStroke = getVisibleElementColor(stroke, isDark);
  const visibleFill = getVisibleElementColor(fill, isDark, 'fill');
  const visibleTextColor = getVisibleElementColor(properties.color || stroke, isDark, 'text');
  const selectionColor = isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK;
  const points = flatPoints(properties.points);
  const commonShapeProps = {
    stroke: visibleStroke,
    strokeWidth: type === 'highlighter' ? strokeWidth * 4 : strokeWidth,
    opacity: type === 'highlighter' ? Math.min(opacity, 0.35) : opacity,
    lineCap: 'round',
    lineJoin: 'round',
    listening: true,
  };

  let shape;
  if (type === 'freehand' || type === 'highlighter') {
    shape = <KonvaLine points={points} tension={0.25} {...commonShapeProps} />;
  } else if (type === 'line' || type === 'connector') {
    shape = (
      <KonvaLine
        points={linePoints(properties)}
        {...commonShapeProps}
      />
    );
  } else if (type === 'arrow') {
    shape = (
      <KonvaArrow
        points={linePoints(properties)}
        pointerLength={12}
        pointerWidth={12}
        {...commonShapeProps}
      />
    );
  } else if (type === 'rectangle') {
    shape = <KonvaRect width={width} height={height} fill={visibleFill} {...commonShapeProps} />;
  } else if (type === 'ellipse') {
    shape = (
      <KonvaEllipse
        x={width / 2}
        y={height / 2}
        radiusX={width / 2}
        radiusY={height / 2}
        fill={visibleFill}
        {...commonShapeProps}
      />
    );
  } else if (type === 'text') {
    shape = (
      <KonvaText
        text={properties.text || 'Double-click to edit'}
        fontSize={properties.fontSize || 20}
        fontFamily="Inter, sans-serif"
        fontStyle={`${properties.bold ? 'bold ' : ''}${properties.italic ? 'italic' : ''}`.trim() || 'normal'}
        fill={visibleTextColor}
        width={Math.max(width, 100)}
        height={Math.max(height, 32)}
        wrap="word"
        {...commonShapeProps}
      />
    );
  } else if (type === 'sticky-note') {
    shape = (
      <>
        <KonvaRect
          width={Math.max(width, 180)}
          height={Math.max(height, 140)}
          fill={properties.fill || '#fff2a8'}
          stroke={getVisibleElementColor(properties.stroke || '#e5c95a', isDark)}
          strokeWidth={1}
          shadowColor="#000000"
          shadowBlur={8}
          shadowOpacity={0.12}
          cornerRadius={4}
          opacity={opacity}
        />
        <KonvaText
          text={properties.text || 'Double-click to edit'}
          x={12}
          y={12}
          width={Math.max(width, 180) - 24}
          height={Math.max(height, 140) - 24}
          fontSize={properties.fontSize || 18}
          fontFamily="Inter, sans-serif"
          fontStyle={`${properties.bold ? 'bold ' : ''}${properties.italic ? 'italic' : ''}`.trim() || 'normal'}
          fill={properties.color || '#382f14'}
          wrap="word"
          opacity={opacity}
        />
      </>
    );
  } else if (type === 'image') {
    shape = (
      <>
        <CanvasImage src={properties.src} x={0} y={0} width={width} height={height} opacity={opacity} />
        <KonvaRect
          width={width}
          height={height}
          stroke={isSelected ? selectionColor : 'transparent'}
          strokeWidth={isSelected ? 2 : 0}
          listening={false}
        />
      </>
    );
  }

  if (!shape) return null;
  return (
    <Group
      id={element.elementId}
      elementId={element.elementId}
      x={x}
      y={y}
      rotation={rotation}
      draggable={draggable}
      onClick={onSelect}
      onTap={onSelect}
      onDblClick={onEdit}
      onDblTap={onEdit}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
    >
      {shape}
    </Group>
  );
};

const WhiteboardCanvas = forwardRef(({
  elements,
  selectedIds,
  activeTool,
  cursors,
  isDark,
  gridEnabled,
  snapToGrid,
  onToggleGrid,
  onToggleSnap,
  onToolChange,
  onSelectIds,
  onSubmitOperation,
  onCursorMove,
}, ref) => {
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const transformerRef = useRef(null);
  const cancelEditingRef = useRef(false);
  const selectionStartRef = useRef(null);
  const [canvasSize, setCanvasSize] = useState(DEFAULT_CANVAS);
  const [view, setView] = useState({ x: 0, y: 0, scale: MIN_ZOOM });
  const [panModifierActive, setPanModifierActive] = useState(false);
  const [draft, setDraft] = useState(null);
  const [selectionBox, setSelectionBox] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editValue, setEditValue] = useState('');
  const visibleElements = useMemo(
    () => elements.filter((element) => !element.isDeleted)
      .sort((left, right) => (left.properties?.zIndex || 0) - (right.properties?.zIndex || 0)),
    [elements]
  );
  const snapPoint = useCallback((point) => snapToGrid
    ? { x: Math.round(point.x / 24) * 24, y: Math.round(point.y / 24) * 24 }
    : point, [snapToGrid]);
  const canPan = activeTool === 'hand' || (activeTool === 'select' && panModifierActive);
  const canvasForeground = isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK;

  useEffect(() => {
    const handleModifierKeyDown = (event) => {
      if (event.key === 'Meta' || event.key === 'Control') setPanModifierActive(true);
    };
    const handleModifierKeyUp = (event) => {
      if (event.key === 'Meta' || event.key === 'Control') {
        setPanModifierActive(event.metaKey || event.ctrlKey);
      }
    };
    const handleWindowBlur = () => setPanModifierActive(false);

    window.addEventListener('keydown', handleModifierKeyDown);
    window.addEventListener('keyup', handleModifierKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleModifierKeyDown);
      window.removeEventListener('keyup', handleModifierKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setCanvasSize({
        width: Math.max(1, Math.floor(entry.contentRect.width)),
        height: Math.max(1, Math.floor(entry.contentRect.height)),
      });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const transformer = transformerRef.current;
    const stage = stageRef.current;
    if (!transformer || !stage) return;
    transformer.nodes(selectedIds.map((id) => stage.findOne(`#${id}`)).filter(Boolean));
    transformer.getLayer()?.batchDraw();
  }, [selectedIds, visibleElements]);

  const submitUpdate = useCallback((element, properties) => {
    onSubmitOperation({
      elementId: element.elementId,
      operationType: 'update',
      elementType: element.type,
      baseVersion: element.version,
      beforeProperties: element.properties,
      properties: { ...element.properties, ...properties },
    });
  }, [onSubmitOperation]);

  const submitDelete = useCallback((element) => {
    onSubmitOperation({
      elementId: element.elementId,
      operationType: 'delete',
      elementType: element.type,
      baseVersion: element.version,
      properties: element.properties,
    });
  }, [onSubmitOperation]);

  const handleElementSelect = useCallback((event, elementId) => {
    event.cancelBubble = true;
    if (activeTool !== 'select' || event.evt?.metaKey || event.evt?.ctrlKey) return;
    if (event.evt?.shiftKey) {
      onSelectIds(selectedIds.includes(elementId)
        ? selectedIds.filter((id) => id !== elementId)
        : [...selectedIds, elementId]);
    } else {
      onSelectIds([elementId]);
    }
  }, [activeTool, onSelectIds, selectedIds]);

  const startEditing = useCallback((element) => {
    if (!['text', 'sticky-note'].includes(element.type)) return;
    cancelEditingRef.current = false;
    setEditing(element);
    setEditValue(element.properties.text || '');
  }, []);

  const finishEditing = useCallback(() => {
    if (!editing) return;
    if (cancelEditingRef.current) {
      cancelEditingRef.current = false;
      setEditing(null);
      return;
    }
    const next = editValue.trim();
    if (next !== (editing.properties.text || '')) submitUpdate(editing, { text: next });
    setEditing(null);
  }, [editValue, editing, submitUpdate]);

  const startDraw = useCallback((point) => {
    if (activeTool === 'eraser') {
      const target = stageRef.current?.getIntersection(stageRef.current.getPointerPosition());
      const elementNode = target?.findAncestor((node) => node.getAttr('elementId'), true);
      const element = visibleElements.find((item) => item.elementId === elementNode?.getAttr('elementId'));
      if (element) submitDelete(element);
      return;
    }
    if (activeTool === 'text' || activeTool === 'sticky-note') {
      const type = activeTool;
      const element = {
        elementId: crypto.randomUUID(),
        type,
        version: 1,
        properties: {
          x: point.x,
          y: point.y,
          width: type === 'sticky-note' ? 200 : 240,
          height: type === 'sticky-note' ? 160 : 48,
          text: type === 'sticky-note' ? 'Double-click to edit' : 'Double-click to edit',
          fontSize: type === 'sticky-note' ? 18 : 20,
          fill: type === 'sticky-note' ? '#fff2a8' : 'transparent',
          color: type === 'sticky-note' ? '#382f14' : canvasForeground,
          stroke: canvasForeground,
          strokeWidth: 2,
          opacity: 1,
        },
      };
      onSubmitOperation({
        elementId: element.elementId,
        operationType: 'create',
        elementType: type,
        properties: element.properties,
      });
      onSelectIds([element.elementId]);
      onToolChange('select');
      return;
    }
    if (!['freehand', 'highlighter', 'line', 'rectangle', 'ellipse', 'arrow', 'connector'].includes(activeTool)) return;
    setDraft({
      elementId: crypto.randomUUID(),
      type: activeTool,
      version: 1,
      origin: point,
      properties: {
        x: point.x,
        y: point.y,
        width: 1,
        height: 1,
        directionX: 1,
        directionY: 1,
        points: activeTool === 'freehand' || activeTool === 'highlighter' ? [{ x: 0, y: 0 }] : undefined,
        stroke: activeTool === 'highlighter' ? '#f3c845' : canvasForeground,
        strokeWidth: activeTool === 'highlighter' ? 12 : 3,
        fill: 'transparent',
        opacity: 1,
      },
    });
  }, [activeTool, canvasForeground, onSelectIds, onSubmitOperation, onToolChange, submitDelete, visibleElements]);

  const moveDraw = useCallback((point) => {
    setDraft((current) => {
      if (!current) return current;
      const properties = current.properties;
      if (current.type === 'freehand' || current.type === 'highlighter') {
        const points = [...properties.points, {
          x: point.x - current.origin.x,
          y: point.y - current.origin.y,
        }];
        const minX = Math.min(...points.map((item) => item.x));
        const minY = Math.min(...points.map((item) => item.y));
        const maxX = Math.max(...points.map((item) => item.x));
        const maxY = Math.max(...points.map((item) => item.y));
        return {
          ...current,
          properties: {
            ...properties,
            points,
            width: maxX - minX,
            height: maxY - minY,
          },
        };
      }
      const dx = point.x - current.origin.x;
      const dy = point.y - current.origin.y;
      return {
        ...current,
        properties: {
          ...properties,
          x: Math.min(current.origin.x, point.x),
          y: Math.min(current.origin.y, point.y),
          width: Math.max(1, Math.abs(dx)),
          height: Math.max(1, Math.abs(dy)),
          directionX: dx < 0 ? -1 : 1,
          directionY: dy < 0 ? -1 : 1,
        },
      };
    });
  }, []);

  const finishDraw = useCallback(() => {
    const selectionStart = selectionStartRef.current;
    if (selectionStart) {
      selectionStartRef.current = null;
      setSelectionBox(null);
      const stage = stageRef.current;
      const pointer = stage && getPointer(stage, view);
      if (!stage || !pointer) return;

      const box = {
        x: Math.min(selectionStart.point.x, pointer.x),
        y: Math.min(selectionStart.point.y, pointer.y),
        width: Math.abs(pointer.x - selectionStart.point.x),
        height: Math.abs(pointer.y - selectionStart.point.y),
      };
      if (box.width < 3 && box.height < 3) return;

      const layer = stage.getLayers()[0];
      const matches = visibleElements.filter((element) => {
        const node = stage.findOne(`#${element.elementId}`);
        if (!node) return false;
        const bounds = node.getClientRect({ relativeTo: layer });
        return bounds.x < box.x + box.width &&
          bounds.x + bounds.width > box.x &&
          bounds.y < box.y + box.height &&
          bounds.y + bounds.height > box.y;
      }).map((element) => element.elementId);

      onSelectIds(selectionStart.additive
        ? [...new Set([...selectedIds, ...matches])]
        : matches);
      return;
    }

    if (!draft) return;
    const hasVisibleSize = (draft.properties.width || 0) > 3 ||
      (draft.properties.height || 0) > 3 ||
      (draft.properties.points?.length || 0) > 2;
    if (!hasVisibleSize) {
      setDraft(null);
      return;
    }
    onSubmitOperation({
      elementId: draft.elementId,
      operationType: 'create',
      elementType: draft.type,
      properties: draft.properties,
    });
    onSelectIds([draft.elementId]);
    onToolChange('select');
    setDraft(null);
  }, [draft, onSelectIds, onSubmitOperation, onToolChange, selectedIds, view, visibleElements]);

  const handleMouseDown = useCallback((event) => {
    const modifierPan = activeTool === 'select' &&
      (event.evt.metaKey || event.evt.ctrlKey);
    if ((event.evt.button !== undefined && event.evt.button !== 0) ||
      activeTool === 'hand' || modifierPan) return;
    const stage = stageRef.current;
    if (!stage) return;
    const point = getPointer(stage, view);
    if (!point) return;
    if (activeTool === 'eraser') {
      startDraw(snapPoint(point));
      return;
    }
    if (event.target === stage) {
      if (activeTool === 'select') {
        selectionStartRef.current = {
          point,
          additive: event.evt.shiftKey,
        };
        setSelectionBox({ x: point.x, y: point.y, width: 0, height: 0 });
        if (!event.evt.shiftKey) onSelectIds([]);
        return;
      }
      startDraw(snapPoint(point));
    }
  }, [activeTool, onSelectIds, snapPoint, startDraw, view]);

  const handleMouseMove = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const point = getPointer(stage, view);
    if (!point) return;
    onCursorMove(point);
    if (selectionStartRef.current) {
      const { point: start } = selectionStartRef.current;
      setSelectionBox({
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
        width: Math.abs(point.x - start.x),
        height: Math.abs(point.y - start.y),
      });
    }
    if (draft) moveDraw(snapPoint(point));
  }, [draft, moveDraw, onCursorMove, snapPoint, view]);

  const handleWheel = useCallback((event) => {
    event.evt.preventDefault();
    const stage = stageRef.current;
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;
    setView((current) => {
      const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.scale * (event.evt.deltaY > 0 ? 0.92 : 1.08)));
      const mousePoint = {
        x: (pointer.x - current.x) / current.scale,
        y: (pointer.y - current.y) / current.scale,
      };
      return {
        scale,
        x: pointer.x - mousePoint.x * scale,
        y: pointer.y - mousePoint.y * scale,
      };
    });
  }, []);

  const zoomBy = useCallback((factor) => {
    const center = { x: canvasSize.width / 2, y: canvasSize.height / 2 };
    setView((current) => {
      const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.scale * factor));
      const worldCenter = {
        x: (center.x - current.x) / current.scale,
        y: (center.y - current.y) / current.scale,
      };
      return {
        scale,
        x: center.x - worldCenter.x * scale,
        y: center.y - worldCenter.y * scale,
      };
    });
  }, [canvasSize]);

  const fitToContent = useCallback(() => {
    if (!visibleElements.length) {
      setView({ x: 0, y: 0, scale: 1 });
      return;
    }
    const bounds = visibleElements.map(elementBounds);
    const minX = Math.min(...bounds.map((item) => item.x));
    const minY = Math.min(...bounds.map((item) => item.y));
    const maxX = Math.max(...bounds.map((item) => item.x + item.width));
    const maxY = Math.max(...bounds.map((item) => item.y + item.height));
    const scale = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Math.min(
        (canvasSize.width - 80) / Math.max(1, maxX - minX),
        (canvasSize.height - 80) / Math.max(1, maxY - minY)
      ))
    );
    setView({
      scale,
      x: (canvasSize.width - (maxX - minX) * scale) / 2 - minX * scale,
      y: (canvasSize.height - (maxY - minY) * scale) / 2 - minY * scale,
    });
  }, [canvasSize, visibleElements]);

  const exportImage = useCallback((selectedOnly = false) => {
    const stage = stageRef.current;
    const sourceLayer = stage?.getLayers()[0];
    if (!stage || !sourceLayer) return;
    const nodes = selectedOnly
      ? selectedIds.map((id) => stage.findOne(`#${id}`)).filter(Boolean)
      : visibleElements.map((element) => stage.findOne(`#${element.elementId}`)).filter(Boolean);
    if (!nodes.length) return;
    const rects = nodes.map((node) => node.getClientRect({ relativeTo: sourceLayer }));
    const padding = 32;
    const minX = Math.min(...rects.map((rect) => rect.x));
    const minY = Math.min(...rects.map((rect) => rect.y));
    const maxX = Math.max(...rects.map((rect) => rect.x + rect.width));
    const maxY = Math.max(...rects.map((rect) => rect.y + rect.height));
    const offscreen = document.createElement('div');
    offscreen.style.position = 'fixed';
    offscreen.style.left = '-10000px';
    offscreen.style.top = '0';
    document.body.appendChild(offscreen);

    const exportStage = new Konva.Stage({
      container: offscreen,
      width: Math.max(1, Math.ceil(maxX - minX + padding * 2)),
      height: Math.max(1, Math.ceil(maxY - minY + padding * 2)),
    });
    const exportLayer = new Konva.Layer({ x: padding - minX, y: padding - minY });
    nodes.forEach((node) => exportLayer.add(node.clone({ draggable: false })));
    exportStage.add(exportLayer);
    const anchor = document.createElement('a');
    anchor.download = selectedOnly ? 'studysync-whiteboard-selection.png' : 'studysync-whiteboard.png';
    anchor.href = exportStage.toDataURL({ pixelRatio: 2 });
    anchor.click();
    exportStage.destroy();
    offscreen.remove();
  }, [selectedIds, visibleElements]);

  useImperativeHandle(ref, () => ({
    exportAll: () => exportImage(false),
    exportSelection: () => exportImage(true),
    getCenter: () => ({
      x: (canvasSize.width / 2 - view.x) / view.scale,
      y: (canvasSize.height / 2 - view.y) / view.scale,
    }),
  }), [canvasSize, exportImage, view]);

  const handleTransformEnd = useCallback((element, event) => {
    const node = event.target;
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    const transformedPoints = element.properties.points?.map((point) => ({
      x: point.x * scaleX,
      y: point.y * scaleY,
    }));
    submitUpdate(element, {
      x: node.x(),
      y: node.y(),
      width: Math.max(1, (element.properties.width || node.width() || 1) * scaleX),
      height: Math.max(1, (element.properties.height || node.height() || 1) * scaleY),
      rotation: node.rotation(),
      ...(transformedPoints ? { points: transformedPoints } : {}),
    });
  }, [submitUpdate]);

  const toolCursor = canPan ? 'grab'
    : activeTool === 'select' ? 'default'
      : activeTool === 'eraser' ? 'cell'
        : 'crosshair';
  const rulerStep = Math.max(50, Math.ceil(80 / view.scale / 50) * 50);
  const firstXTick = Math.floor((-view.x / view.scale) / rulerStep) * rulerStep;
  const firstYTick = Math.floor((-view.y / view.scale) / rulerStep) * rulerStep;
  const xTicks = Array.from(
    { length: Math.ceil(canvasSize.width / (rulerStep * view.scale)) + 2 },
    (_, index) => firstXTick + index * rulerStep
  );
  const yTicks = Array.from(
    { length: Math.ceil(canvasSize.height / (rulerStep * view.scale)) + 2 },
    (_, index) => firstYTick + index * rulerStep
  );

  return (
    <div
      ref={containerRef}
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
      style={{
        cursor: toolCursor,
        backgroundColor: isDark ? WHITEBOARD_BLACK : '#FFFFFF',
        backgroundImage: gridEnabled
          ? `radial-gradient(${isDark ? '#FFFFFF' : '#000000'} 1px, transparent 1px)`
          : 'none',
        backgroundSize: `${24 * view.scale}px ${24 * view.scale}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setDraft(null);
          selectionStartRef.current = null;
          setSelectionBox(null);
          setEditing(null);
          onSelectIds([]);
        }
      }}
      tabIndex={0}
    >
      <Stage
        ref={stageRef}
        width={canvasSize.width}
        height={canvasSize.height}
        x={view.x}
        y={view.y}
        scaleX={view.scale}
        scaleY={view.scale}
        draggable={canPan}
        onDragMove={(event) => {
          if (event.target !== stageRef.current) return;
          setView((current) => ({ ...current, x: event.target.x(), y: event.target.y() }));
        }}
        onDragEnd={(event) => {
          if (event.target !== stageRef.current) return;
          setView((current) => ({ ...current, x: event.target.x(), y: event.target.y() }));
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={finishDraw}
        onTouchStart={handleMouseDown}
        onTouchMove={handleMouseMove}
        onTouchEnd={finishDraw}
        onWheel={handleWheel}
      >
        <Layer>
          {visibleElements.map((element) => (
            <Shape
              key={element.elementId}
              element={element}
              isDark={isDark}
              isSelected={selectedIds.includes(element.elementId)}
              draggable={activeTool === 'select' && !panModifierActive}
              onSelect={(event) => handleElementSelect(event, element.elementId)}
              onEdit={() => startEditing(element)}
              onDragEnd={(event) => {
                const position = snapPoint({ x: event.target.x(), y: event.target.y() });
                event.target.position(position);
                submitUpdate(element, position);
              }}
              onTransformEnd={(event) => handleTransformEnd(element, event)}
            />
          ))}
          {draft && <Shape element={draft} isDark={isDark} isSelected={false} draggable={false} />}
          {selectionBox && (
            <KonvaRect
              x={selectionBox.x}
              y={selectionBox.y}
              width={selectionBox.width}
              height={selectionBox.height}
              fill={isDark ? 'rgba(242, 242, 242, 0.12)' : 'rgba(12, 12, 12, 0.12)'}
              stroke={canvasForeground}
              strokeWidth={1 / view.scale}
              dash={[6 / view.scale, 4 / view.scale]}
              listening={false}
            />
          )}
          <Transformer
            ref={transformerRef}
            listening={!canPan}
            rotateEnabled
            keepRatio={false}
            boundBoxFunc={(oldBox, newBox) => (
              Math.abs(newBox.width) < 8 || Math.abs(newBox.height) < 8 ? oldBox : newBox
            )}
            anchorFill={isDark ? WHITEBOARD_BLACK : '#FFFFFF'}
            anchorStroke={canvasForeground}
            borderStroke={canvasForeground}
            anchorSize={8}
          />
        </Layer>
      </Stage>

      <div className="pointer-events-none absolute left-5 right-0 top-0 z-[5] h-5 border-b border-gray-300/70 bg-white/70 dark:border-gray-600/70 dark:bg-[#0F0F0F]/70">
        {xTicks.map((tick) => (
          <span key={tick} className="absolute top-0 h-full border-l border-gray-400/70 pl-1 pt-0.5 text-[8px] text-gray-500 dark:border-gray-500 dark:text-gray-400" style={{ left: view.x + tick * view.scale }}>
            {tick}
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-0 left-0 top-5 z-[5] w-5 border-r border-gray-300/70 bg-white/70 dark:border-gray-600/70 dark:bg-[#0F0F0F]/70">
        {yTicks.map((tick) => (
          <span key={tick} className="absolute left-0 w-full border-t border-gray-400/70 pl-0.5 text-[8px] text-gray-500 dark:border-gray-500 dark:text-gray-400" style={{ top: view.y + tick * view.scale }}>
            {tick}
          </span>
        ))}
      </div>

      {editing && (
        <textarea
          autoFocus
          aria-label="Edit whiteboard text"
          value={editValue}
          maxLength={5000}
          onChange={(event) => setEditValue(event.target.value)}
          onBlur={finishEditing}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              cancelEditingRef.current = true;
              setEditing(null);
              return;
            }
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          style={{
            left: view.x + (editing.properties.x || 0) * view.scale,
            top: view.y + (editing.properties.y || 0) * view.scale,
            width: Math.max(180, (editing.properties.width || 200) * view.scale),
            height: Math.max(48, (editing.properties.height || 48) * view.scale),
            fontSize: (editing.properties.fontSize || 20) * view.scale,
            borderColor: canvasForeground,
            backgroundColor: isDark ? '#0F0F0F' : '#FFFFFF',
            color: canvasForeground,
          }}
          className="absolute z-10 resize rounded border-2 p-2 outline-none"
        />
      )}

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Object.values(cursors).map((cursor) => (
          <div
            key={cursor.user.id}
            className="absolute z-10"
            style={{
              left: view.x + cursor.x * view.scale,
              top: view.y + cursor.y * view.scale,
              color: canvasForeground,
            }}
          >
            <svg width="16" height="20" viewBox="0 0 16 20" fill="none" aria-hidden="true">
              <path d="M1 1L14 12L8 13L5 19L1 1Z" fill="currentColor" stroke={isDark ? WHITEBOARD_BLACK : '#FFFFFF'} strokeWidth="1.5" />
            </svg>
            <span className="ml-3 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: canvasForeground, color: isDark ? WHITEBOARD_BLACK : '#FFFFFF' }}>
              {cursor.user.name}
            </span>
          </div>
        ))}
      </div>

      <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1 rounded-xl border border-gray-200 bg-white/95 p-1 shadow-lg backdrop-blur dark:border-gray-700 dark:bg-[#0F0F0F]/95">
        <button type="button" onClick={() => zoomBy(0.85)} aria-label="Zoom out" className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800">
          <ZoomOut className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => setView({ x: 0, y: 0, scale: 1 })} title="Reset view" className="min-w-12 px-1 text-xs font-medium text-gray-600 dark:text-gray-300">
          {Math.round(view.scale * 100)}%
        </button>
        <button type="button" onClick={() => zoomBy(1.18)} aria-label="Zoom in" className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800">
          <ZoomIn className="h-4 w-4" />
        </button>
        <span className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" />
        <button type="button" onClick={onToggleGrid} aria-label="Toggle grid" aria-pressed={gridEnabled} title="Toggle grid" className={`flex h-9 w-9 items-center justify-center rounded-lg ${gridEnabled ? 'text-black dark:text-white' : 'text-gray-600 dark:text-gray-300'}`}>
          <Grid2X2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={onToggleSnap} aria-label="Toggle snap to grid" aria-pressed={snapToGrid} title="Snap to grid" className={`flex h-9 w-9 items-center justify-center rounded-lg ${snapToGrid ? 'text-black dark:text-white' : 'text-gray-600 dark:text-gray-300'}`}>
          <Grid3X3 className="h-4 w-4" />
        </button>
        <button type="button" onClick={fitToContent} aria-label="Fit board to content" title="Fit content" className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800">
          <Maximize className="h-4 w-4" />
        </button>
      </div>

      <div className="absolute bottom-5 left-4 z-10 rounded-md bg-white/80 px-2 py-1 text-[10px] text-gray-500 backdrop-blur dark:bg-black/40 dark:text-gray-300">
        {visibleElements.length} object{visibleElements.length === 1 ? '' : 's'}
      </div>
    </div>
  );
});

WhiteboardCanvas.displayName = 'WhiteboardCanvas';

export default WhiteboardCanvas;

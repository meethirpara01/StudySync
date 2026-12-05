import { createElement } from 'react';
import {
  ArrowRight,
  Circle,
  Eraser,
  GitBranch,
  Hand,
  Highlighter,
  ImagePlus,
  Minus,
  MousePointer2,
  Pencil,
  Square,
  StickyNote,
  Type,
} from 'lucide-react';

const tools = [
  { id: 'select', label: 'Select / move', shortcut: 'V', icon: MousePointer2 },
  { id: 'hand', label: 'Pan canvas', shortcut: 'H', icon: Hand },
  { id: 'freehand', label: 'Pen', shortcut: 'P', icon: Pencil },
  { id: 'highlighter', label: 'Highlighter', shortcut: 'B', icon: Highlighter },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
  { id: 'line', label: 'Line', shortcut: 'L', icon: Minus },
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: Square },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: Circle },
  { id: 'arrow', label: 'Arrow', shortcut: 'A', icon: ArrowRight },
  { id: 'connector', label: 'Connector', shortcut: 'C', icon: GitBranch },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
  { id: 'sticky-note', label: 'Sticky note', shortcut: 'N', icon: StickyNote },
  { id: 'image', label: 'Upload image', shortcut: '', icon: ImagePlus },
];

const WhiteboardToolbar = ({ activeTool, onSelectTool }) => (
  <aside
    aria-label="Whiteboard tools"
    className="flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 bg-white p-2 dark:border-gray-700 dark:bg-[#0F0F0F] lg:w-14 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:border-b-0 lg:border-r"
  >
    {tools.map(({ id, label, shortcut, icon: Icon }) => (
      <button
        key={id}
        type="button"
        title={`${label}${shortcut ? ` (${shortcut})` : ''}`}
        aria-label={label}
        aria-pressed={activeTool === id}
        onClick={() => onSelectTool(id)}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
          activeTool === id
            ? 'bg-black text-white dark:bg-white dark:text-black'
            : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'
        }`}
      >
        {createElement(Icon, { className: 'h-5 w-5' })}
      </button>
    ))}
  </aside>
);

export default WhiteboardToolbar;

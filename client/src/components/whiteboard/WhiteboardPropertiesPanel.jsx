import { useState } from 'react';
import {
  getVisibleElementColor,
  WHITEBOARD_BLACK,
  WHITEBOARD_WHITE,
} from './whiteboardTheme';

const TextEditor = ({ value, onCommit }) => {
  const [text, setText] = useState(value);
  return (
    <textarea
      aria-label="Object text"
      value={text}
      maxLength={5000}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text !== value) onCommit(text);
      }}
      className="min-h-24 w-full resize-y rounded-lg border border-gray-300 bg-transparent p-2 text-sm dark:border-gray-600"
    />
  );
};

const WhiteboardPropertiesPanel = ({
  selectedElements,
  onUpdateSelection,
  onDeleteSelection,
  onOrderSelection,
  isDark,
  isVisible,
}) => {
  const selected = selectedElements[0];
  const properties = selected?.properties || {};
  const hasText = selected && ['text', 'sticky-note'].includes(selected.type);
  const isShape = selected && !['freehand', 'highlighter', 'text', 'sticky-note', 'image'].includes(selected.type);

  const update = (values) => onUpdateSelection(values);
  const colorInput = (label, value, property, preserveColor = false) => {
    const color = /^#[0-9a-f]{6}$/i.test(value || '')
      ? value
      : (isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK);
    const inputColor = preserveColor
      ? color
      : getVisibleElementColor(color, isDark, property === 'fill' ? 'fill' : 'text');

    return (
      <label className="flex items-center justify-between gap-3 text-xs font-medium">
        <span>{label}</span>
        <input
          aria-label={label}
          type="color"
          value={inputColor}
          onChange={(event) => update({ [property]: event.target.value })}
          className="h-8 w-10 cursor-pointer rounded border border-gray-300 bg-transparent p-0.5"
        />
      </label>
    );
  };

  return (
    <aside className={`absolute right-2 top-2 z-20 max-h-[calc(100%-5rem)] w-64 shrink-0 flex-col overflow-y-auto rounded-xl border p-4 shadow-xl xl:static xl:z-auto xl:max-h-none xl:rounded-none xl:shadow-none xl:border-l xl:border-y-0 xl:border-r-0 xl:border-t-0 ${isVisible ? 'flex' : 'hidden'} ${isDark ? 'border-gray-700 bg-[#0F0F0F] text-gray-200' : 'border-gray-200 bg-white text-gray-700'}`}>
      <div className="mb-4">
        <h2 className="text-sm font-bold">Properties</h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {selectedElements.length > 1
            ? `${selectedElements.length} objects selected`
            : selected ? selected.type.replace('-', ' ') : 'Select an object to edit'}
        </p>
      </div>

      {!selected && (
        <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
          Select an object on the board to change its style or position.
        </p>
      )}

      {selected && (
        <div className="space-y-4">
          {colorInput('Stroke', properties.stroke || (isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK), 'stroke')}
          {isShape && colorInput('Fill', properties.fill || '#ffffff', 'fill')}
          {hasText && colorInput(
            'Text color',
            properties.color || (selected.type === 'sticky-note' ? '#382f14' : (isDark ? WHITEBOARD_WHITE : WHITEBOARD_BLACK)),
            'color',
            selected.type === 'sticky-note'
          )}

          {selected.type !== 'image' && (
            <label className="block text-xs font-medium">
              <span className="mb-2 flex justify-between">
                <span>Stroke width</span><span>{properties.strokeWidth || 3}px</span>
              </span>
              <input
                aria-label="Stroke width"
                type="range"
                min="1"
                max="24"
                value={properties.strokeWidth || 3}
                onChange={(event) => update({ strokeWidth: Number(event.target.value) })}
                className="w-full accent-black dark:accent-white"
              />
            </label>
          )}

          <label className="block text-xs font-medium">
            <span className="mb-2 flex justify-between">
              <span>Opacity</span><span>{Math.round((properties.opacity ?? 1) * 100)}%</span>
            </span>
            <input
              aria-label="Opacity"
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={properties.opacity ?? 1}
              onChange={(event) => update({ opacity: Number(event.target.value) })}
              className="w-full accent-black dark:accent-white"
            />
          </label>

          {hasText && (
            <>
              <label className="block text-xs font-medium">
                <span className="mb-2 block">Text</span>
                <TextEditor
                  key={`${selected.elementId}:${properties.text || ''}`}
                  value={properties.text || ''}
                  onCommit={(text) => update({ text })}
                />
              </label>
              <label className="block text-xs font-medium">
                <span className="mb-2 flex justify-between">
                  <span>Font size</span><span>{properties.fontSize || 20}px</span>
                </span>
                <input
                  aria-label="Font size"
                  type="range"
                  min="10"
                  max="72"
                  value={properties.fontSize || 20}
                  onChange={(event) => update({ fontSize: Number(event.target.value) })}
                  className="w-full accent-black dark:accent-white"
                />
              </label>
              <div className="flex gap-2">
                <button type="button" aria-pressed={Boolean(properties.bold)} onClick={() => update({ bold: !properties.bold })} className={`rounded border px-3 py-1 text-sm font-bold ${properties.bold ? 'border-black text-black dark:border-white dark:text-white' : 'border-gray-300'}`}>B</button>
                <button type="button" aria-pressed={Boolean(properties.italic)} onClick={() => update({ italic: !properties.italic })} className={`rounded border px-3 py-1 text-sm italic ${properties.italic ? 'border-black text-black dark:border-white dark:text-white' : 'border-gray-300'}`}>I</button>
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-2 border-t border-gray-200 pt-4 dark:border-gray-700">
            <button type="button" onClick={() => onOrderSelection('front')} className="rounded-lg border border-gray-300 px-2 py-2 text-xs hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-800">Bring forward</button>
            <button type="button" onClick={() => onOrderSelection('back')} className="rounded-lg border border-gray-300 px-2 py-2 text-xs hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-800">Send backward</button>
          </div>
          <button
            type="button"
            onClick={onDeleteSelection}
            className="w-full rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
          >
            Delete selected
          </button>
        </div>
      )}
    </aside>
  );
};

export default WhiteboardPropertiesPanel;

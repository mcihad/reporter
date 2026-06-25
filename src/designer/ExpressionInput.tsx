import { useState } from 'react';
import { interpolate } from '../expression';
import { toStr } from '../expression/values';
import { Icon } from '../ui/Icon';
import { ExpressionEditor } from './ExpressionEditor';
import { useDataScope } from './useData';

/**
 * A textarea for text/expression authoring with a live evaluated preview and an
 * "fx" button that opens the full Expression Editor (build + evaluate).
 */
export function ExpressionInput({
  value,
  onChange,
  onCommit,
  placeholder,
  rows = 2,
  wrapBrackets,
  title,
}: {
  value: string;
  onChange: (v: string) => void;
  onCommit?: (v: string) => void;
  placeholder?: string;
  rows?: number;
  /** When true, the whole value is treated as a single expression (no [] needed). */
  wrapBrackets?: boolean;
  title?: string;
}) {
  const scope = useDataScope();
  const text = value;
  const [editing, setEditing] = useState(false);

  let preview = '';
  let error = false;
  if (scope && text.trim() !== '' && (text.includes('[') || wrapBrackets)) {
    const res = interpolate(wrapBrackets ? `[${text}]` : text, scope);
    preview = res.text;
    error = preview === '#ERR';
  } else if (scope && text) {
    preview = text;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div className="expr-field">
        <textarea
          className="expr-input"
          style={{ minHeight: rows * 22 + 14 }}
          value={text}
          placeholder={placeholder}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => onCommit?.(text)}
        />
        <button className="expr-fx" title="Open expression editor" onClick={() => setEditing(true)} type="button">
          <Icon name="fx" size={13} /> fx
        </button>
      </div>
      {preview !== '' && (
        <div className={`expr-preview${error ? ' is-error' : ''}`}>
          <Icon name="fx" size={12} />
          <span className="val">{error ? 'expression error' : toStr(preview).slice(0, 80)}</span>
        </div>
      )}
      {editing && (
        <ExpressionEditor
          value={text}
          mode={wrapBrackets ? 'expression' : 'template'}
          title={title}
          onApply={(v) => { onChange(v); onCommit?.(v); }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

/**
 * RichTextEditor
 *
 * Tiptap-based rich text editor for annotation descriptions.
 * Supports paragraphs, bold, italic, bullet lists, ordered lists, and links.
 *
 * Props
 * ─────
 *   content:     string   — initial HTML content
 *   on_change:   (html: string) => void
 *   placeholder: string
 *   disabled:    boolean
 */

import { useEffect } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';

export default function RichTextEditor({ content, on_change, placeholder, disabled }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Disable heading levels we don't need
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      Placeholder.configure({
        placeholder: placeholder ?? 'Add a description…',
      }),
    ],
    content: content || '',
    editable: !disabled,
    onUpdate: ({ editor: ed }) => {
      on_change?.(ed.getHTML());
    },
  });

  // Sync content when annotation changes (editor id changes)
  useEffect(() => {
    if (!editor) return;
    // Only update if content differs to avoid cursor reset on every keystroke
    if (editor.getHTML() !== (content || '')) {
      editor.commands.setContent(content || '', false);
    }
  }, [content]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync disabled state
  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  if (!editor) return null;

  return (
    <div className={`rich-editor${disabled ? ' rich-editor--disabled' : ''}`}>
      <div className="rich-editor-toolbar" role="toolbar" aria-label="Text formatting">
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive('bold')}
          title="Bold"
          disabled={disabled}
        >
          <strong>B</strong>
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive('italic')}
          title="Italic"
          disabled={disabled}
        >
          <em>I</em>
        </ToolbarButton>

        <div className="rich-editor-sep" role="separator" />

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive('bulletList')}
          title="Bullet list"
          disabled={disabled}
        >
          ≡
        </ToolbarButton>

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive('orderedList')}
          title="Numbered list"
          disabled={disabled}
        >
          1.
        </ToolbarButton>

        <div className="rich-editor-sep" role="separator" />

        <ToolbarButton
          onClick={() => set_link(editor)}
          active={editor.isActive('link')}
          title="Add link"
          disabled={disabled}
        >
          🔗
        </ToolbarButton>

        {editor.isActive('link') && (
          <ToolbarButton
            onClick={() => editor.chain().focus().unsetLink().run()}
            title="Remove link"
            disabled={disabled}
          >
            ✕
          </ToolbarButton>
        )}
      </div>

      <EditorContent editor={editor} className="rich-editor-content" />
    </div>
  );
}

function ToolbarButton({ onClick, active, title, disabled, children }) {
  return (
    <button
      type="button"
      className={`rich-editor-btn${active ? ' rich-editor-btn--active' : ''}`}
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function set_link(editor) {
  const previous = editor.getAttributes('link').href ?? '';
  // eslint-disable-next-line no-alert
  const url = window.prompt('Enter URL (must start with https://)', previous);
  if (url === null) return; // cancelled
  if (url === '') {
    editor.chain().focus().unsetLink().run();
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    // eslint-disable-next-line no-alert
    window.alert('Only https:// and http:// links are allowed.');
    return;
  }
  editor.chain().focus().setLink({ href: url }).run();
}

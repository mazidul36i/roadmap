import { useEditor, EditorContent, type Editor as TiptapEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { createLowlight } from 'lowlight';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import plaintext from 'highlight.js/lib/languages/plaintext';
import python from 'highlight.js/lib/languages/python';
import scala from 'highlight.js/lib/languages/scala';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Quote,
  Code,
  Undo,
  Redo,
  Heading1,
  Heading2,
  Underline as UnderlineIcon,
  Link as LinkIcon,
  Highlighter,
  ImagePlus,
  Table as TableIcon,
  Rows3,
  Columns3,
  Trash2,
  Loader2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Only the languages offered in the picker, to keep the bundle small. "plaintext" is
// registered so unlabeled blocks stay plain instead of being auto-detected.
const lowlight = createLowlight({
  bash, css, dockerfile, go, java, javascript, json, kotlin, plaintext, python, scala, sql, typescript, xml, yaml,
});

const CODE_LANGUAGES: { value: string; label: string }[] = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'java', label: 'Java' },
  { value: 'sql', label: 'SQL' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'scala', label: 'Scala' },
  { value: 'go', label: 'Go' },
  { value: 'dockerfile', label: 'Dockerfile' },
  { value: 'bash', label: 'Bash' },
  { value: 'json', label: 'JSON' },
  { value: 'yaml', label: 'YAML' },
  { value: 'xml', label: 'XML / HTML' },
  { value: 'css', label: 'CSS' },
];

interface EditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /**
   * Upload an image and return its URL, or null if the upload failed
   * (the caller is expected to show the error). Without it, image buttons are hidden.
   */
  onUploadImage?: (file: File) => Promise<string | null>;
}

const imageFilesFrom = (list: FileList | null | undefined): File[] =>
  Array.from(list ?? []).filter(f => f.type.startsWith('image/'));

interface MenuBarProps {
  editor: TiptapEditor | null;
  onPickImage?: () => void;
  uploading: boolean;
}

const MenuBar = ({ editor, onPickImage, uploading }: MenuBarProps) => {
  if (!editor) return null;

  const setLink = () => {
    const url = window.prompt('URL');
    if (url) {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
  };

  const inTable = editor.isActive('table');
  const inCodeBlock = editor.isActive('codeBlock');
  const codeLanguage = (editor.getAttributes('codeBlock').language as string | undefined) ?? 'plaintext';

  return (
    <div className="editor-toolbar">
      <div className="editor-toolbar-group">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className={`editor-btn ${editor.isActive('heading', { level: 1 }) ? 'active' : ''}`}
          title="Heading 1"
        >
          <Heading1 size={16} />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className={`editor-btn ${editor.isActive('heading', { level: 2 }) ? 'active' : ''}`}
          title="Heading 2"
        >
          <Heading2 size={16} />
        </button>
      </div>

      <div className="editor-toolbar-divider" />

      <div className="editor-toolbar-group">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={`editor-btn ${editor.isActive('bold') ? 'active' : ''}`}
          title="Bold"
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={`editor-btn ${editor.isActive('italic') ? 'active' : ''}`}
          title="Italic"
        >
          <Italic size={16} />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={`editor-btn ${editor.isActive('underline') ? 'active' : ''}`}
          title="Underline"
        >
          <UnderlineIcon size={16} />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHighlight().run()}
          className={`editor-btn ${editor.isActive('highlight') ? 'active' : ''}`}
          title="Highlight"
        >
          <Highlighter size={16} />
        </button>
      </div>

      <div className="editor-toolbar-divider" />

      <div className="editor-toolbar-group">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={`editor-btn ${editor.isActive('bulletList') ? 'active' : ''}`}
          title="Bullet List"
        >
          <List size={16} />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={`editor-btn ${editor.isActive('orderedList') ? 'active' : ''}`}
          title="Ordered List"
        >
          <ListOrdered size={16} />
        </button>
      </div>

      <div className="editor-toolbar-divider" />

      <div className="editor-toolbar-group">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          className={`editor-btn ${editor.isActive('blockquote') ? 'active' : ''}`}
          title="Blockquote"
        >
          <Quote size={16} />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          className={`editor-btn ${inCodeBlock ? 'active' : ''}`}
          title="Code Block"
        >
          <Code size={16} />
        </button>
        <button
          type="button"
          onClick={setLink}
          className={`editor-btn ${editor.isActive('link') ? 'active' : ''}`}
          title="Add Link"
        >
          <LinkIcon size={16} />
        </button>
      </div>

      <div className="editor-toolbar-divider" />

      <div className="editor-toolbar-group">
        <button
          type="button"
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          className={`editor-btn ${inTable ? 'active' : ''}`}
          title="Insert Table"
        >
          <TableIcon size={16} />
        </button>
        {onPickImage && (
          <button
            type="button"
            onClick={onPickImage}
            className="editor-btn"
            title={uploading ? 'Uploading image…' : 'Insert Image (or paste / drop one)'}
            disabled={uploading}
          >
            {uploading ? <Loader2 size={16} className="editor-spin" /> : <ImagePlus size={16} />}
          </button>
        )}
      </div>

      <div className="editor-toolbar-divider" />

      <div className="editor-toolbar-group">
        <button type="button" onClick={() => editor.chain().focus().undo().run()} className="editor-btn" title="Undo">
          <Undo size={16} />
        </button>
        <button type="button" onClick={() => editor.chain().focus().redo().run()} className="editor-btn" title="Redo">
          <Redo size={16} />
        </button>
      </div>

      {/* Context tools: only shown when the cursor is inside a table or code block */}
      {inTable && (
        <div className="editor-toolbar-context">
          <span className="editor-toolbar-label">Table</span>
          <button type="button" className="editor-chip" onClick={() => editor.chain().focus().addRowAfter().run()}>
            <Rows3 size={13} /> + Row
          </button>
          <button type="button" className="editor-chip" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            <Columns3 size={13} /> + Column
          </button>
          <button type="button" className="editor-chip" onClick={() => editor.chain().focus().deleteRow().run()}>
            − Row
          </button>
          <button type="button" className="editor-chip" onClick={() => editor.chain().focus().deleteColumn().run()}>
            − Column
          </button>
          <button type="button" className="editor-chip" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>
            Header row
          </button>
          <button type="button" className="editor-chip danger" onClick={() => editor.chain().focus().deleteTable().run()}>
            <Trash2 size={13} /> Delete table
          </button>
        </div>
      )}
      {inCodeBlock && (
        <div className="editor-toolbar-context">
          <span className="editor-toolbar-label">Language</span>
          <select
            className="editor-select"
            value={codeLanguage}
            onChange={e => editor.chain().focus().updateAttributes('codeBlock', { language: e.target.value }).run()}
          >
            {CODE_LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </div>
      )}
    </div>
  );
};

export default function Editor({ content, onChange, placeholder = 'Start typing...', onUploadImage }: EditorProps) {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // editorProps handlers are created once; read the latest upload function through a ref.
  const uploadRef = useRef(onUploadImage);
  uploadRef.current = onUploadImage;
  const editorRef = useRef<TiptapEditor | null>(null);

  const insertImages = async (files: File[], pos?: number) => {
    const upload = uploadRef.current;
    const editor = editorRef.current;
    if (!upload || !editor || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of files) {
        const src = await upload(file);
        if (!src) continue;
        const chain = editor.chain().focus();
        if (pos !== undefined) chain.insertContentAt(pos, { type: 'image', attrs: { src, alt: file.name } });
        else chain.setImage({ src, alt: file.name });
        chain.run();
      }
    } finally {
      setUploading(false);
    }
  };

  const editor = useEditor({
    // Re-render on selection changes too, so the table / code-language tools
    // appear as soon as the cursor moves into a table or code block.
    shouldRerenderOnTransaction: true,
    extensions: [
      // Link and Underline are configured separately below; code blocks use lowlight.
      StarterKit.configure({ codeBlock: false, link: false, underline: false }),
      Placeholder.configure({
        placeholder,
      }),
      Underline,
      Link.configure({
        openOnClick: false,
      }),
      Highlight,
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: 'plaintext' }),
      TableKit.configure({ table: { resizable: true } }),
      Image.configure({ allowBase64: true }),
    ],
    content,
    editorProps: {
      handlePaste: (_view, event) => {
        const files = imageFilesFrom(event.clipboardData?.files);
        if (files.length === 0 || !uploadRef.current) return false;
        event.preventDefault();
        void insertImages(files);
        return true;
      },
      handleDrop: (view, event) => {
        const files = imageFilesFrom((event as DragEvent).dataTransfer?.files);
        if (files.length === 0 || !uploadRef.current) return false;
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void insertImages(files, coords?.pos);
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });
  editorRef.current = editor;

  // Handle external content updates (e.g. when selecting a different note)
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  return (
    <div className="editor-container">
      <MenuBar
        editor={editor}
        onPickImage={onUploadImage ? () => fileInputRef.current?.click() : undefined}
        uploading={uploading}
      />
      <EditorContent editor={editor} className="editor-content" />
      {onUploadImage && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={e => {
            void insertImages(imageFilesFrom(e.target.files));
            e.target.value = '';
          }}
        />
      )}
    </div>
  );
}

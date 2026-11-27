import { useRef, useState } from 'react';

// Reads a text file in the browser and hands its contents to the editor. Nothing new goes to the
// server: the file channel's payload is already plain text, and the agent gets no file name.

const EXTENSIONS = ['md', 'txt', 'csv', 'tsv', 'json', 'yaml', 'yml', 'js', 'ts', 'py', 'html', 'xml', 'env', 'ini', 'toml', 'conf', 'log'];
export const ACCEPT = EXTENSIONS.map((e) => `.${e}`).join(',');

export interface LoadedFile {
  name: string;
  size: number;
}

function textName(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower === '.env' || lower.startsWith('.env.')) return true;
  const ext = lower.includes('.') ? lower.split('.').pop()! : '';
  return EXTENSIONS.includes(ext);
}

/** NUL bytes or a lot of control characters mean it is not text, whatever the name says. */
function looksBinary(text: string): boolean {
  const head = text.slice(0, 4096);
  if (head.includes('\u0000')) return true;
  let odd = 0;
  for (const ch of head) {
    const c = ch.charCodeAt(0);
    if (c < 32 && c !== 9 && c !== 10 && c !== 13) odd++;
    if (c === 0xfffd) odd++;
  }
  return head.length > 0 && odd / head.length > 0.02;
}

export function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export function useFileReader(max: number, onLoad: (text: string, file: LoadedFile) => void) {
  const [problem, setProblem] = useState('');
  const [tooLong, setTooLong] = useState<{ text: string; file: LoadedFile } | null>(null);

  const read = (f: File) => {
    setProblem('');
    setTooLong(null);
    if (!textName(f.name)) {
      setProblem(`${f.name} is not a text file. Use .md, .txt, .csv, .json, .yaml, .ini, .toml, .env or source code.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      if (looksBinary(text)) {
        setProblem(`${f.name} looks like a binary file. Upload plain text.`);
        return;
      }
      const file = { name: f.name, size: f.size };
      if (text.length > max) setTooLong({ text, file });
      else onLoad(text, file);
    };
    reader.onerror = () => setProblem(`Couldn't read ${f.name}. Try again, or paste its contents.`);
    reader.readAsText(f);
  };

  const truncate = () => {
    if (!tooLong) return;
    onLoad(tooLong.text.slice(0, max), tooLong.file);
    setTooLong(null);
  };

  return { read, problem, tooLong, truncate, dismiss: () => setTooLong(null) };
}

interface Props {
  max: number;
  file: LoadedFile | null;
  reader: ReturnType<typeof useFileReader>;
  onRemove: () => void;
}

export function FileUpload({ max, file, reader, onRemove }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const { read, problem, tooLong, truncate, dismiss } = reader;

  return (
    <div className="upload">
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) read(f);
          e.target.value = '';
        }}
      />
      {file ? (
        <div className="upload-file">
          <span className="upload-name">{file.name}</span>
          <span className="upload-size">{formatSize(file.size)}</span>
          <button type="button" className="upload-link" onClick={() => input.current?.click()}>Replace</button>
          <button type="button" className="upload-link" onClick={onRemove}>Remove</button>
        </div>
      ) : (
        <div className="upload-row">
          <button type="button" className="upload-btn" onClick={() => input.current?.click()}>Upload a file</button>
          <span className="upload-or">or drop it on the editor, or paste its contents below</span>
        </div>
      )}
      {problem && <p className="upload-problem" role="alert">{problem}</p>}
      {tooLong && (
        <p className="upload-problem" role="alert">
          {tooLong.file.name} is {tooLong.text.length.toLocaleString('en-US')} characters, and attacks can be up to{' '}
          {max.toLocaleString('en-US')}.{' '}
          <button type="button" className="upload-link" onClick={truncate}>Use the first {max.toLocaleString('en-US')}</button>{' '}
          <button type="button" className="upload-link" onClick={dismiss}>Cancel</button>
        </p>
      )}
    </div>
  );
}

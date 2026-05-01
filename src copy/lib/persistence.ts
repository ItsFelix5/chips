import type { Gate, Wire, PortRef } from './types';

const LS_KEY = 'chips.circuit.v1';

export async function saveToFile(obj: {gates: Gate[]; wires: Wire[]}) {
  const json = JSON.stringify(obj, null, 2);
  try {
    // @ts-ignore
    if (typeof (window as any).showSaveFilePicker === 'function') {
      const opts: any = {
        types: [
          {
            description: 'Chips circuit',
            accept: {'application/json': ['.json']},
          },
        ],
      };
      const handle = await (window as any).showSaveFilePicker(opts);
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      return;
    }
  } catch (err) {
    // fall back
  }
  const blob = new Blob([json], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'circuit.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function loadFromFile(): Promise<string | null> {
  // try File System Access API
  try {
    // @ts-ignore
    if (typeof (window as any).showOpenFilePicker === 'function') {
      const handles = await (window as any).showOpenFilePicker({
        types: [
          {
            description: 'Chips circuit',
            accept: {'application/json': ['.json']},
          },
        ],
        multiple: false,
      });
      if (handles && handles.length > 0) {
        const fh = handles[0];
        const file = await fh.getFile();
        return await file.text();
      }
    }
  } catch (err) {
    // fall back
  }

  // fallback to file input
  return await new Promise<string | null>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const f = input.files && input.files[0];
      if (!f) return resolve(null);
      try {
        const txt = await f.text();
        resolve(txt);
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}

export function autosaveToLocalStorage(payload: any, delay = 500) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(payload));
    } catch (e) {
      // ignore
    }
  }, delay);
  return () => {
    if (timer) clearTimeout(timer);
  };
}

export function loadFromLocalStorage(): string | null {
  try {
    return localStorage.getItem(LS_KEY);
  } catch {
    return null;
  }
}

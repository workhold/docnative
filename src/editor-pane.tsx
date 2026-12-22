import { t, useLocale } from './i18n';
import { Component, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { AssetClient } from './assets';
import { commitContent } from './db';
import { editorModules } from './editors/registry';
import type { EditorModule } from './editors/types';
import type { Annotation, AnnotationTarget, ContentRecord, DocumentNode, DocumentState, EditorPort, SearchPart } from './model';
import type { SearchHit } from './search';
import { EditorControls } from './ui/editor-controls';

export type Jump = { key: number } & (
  { kind: 'annotation'; note: Annotation } | { kind: 'search'; hit: SearchHit; query: string }
);
export type SaveStatus = 'loading' | 'saved' | 'saving' | 'error';
export interface EditorPaneHandle {
  ready: boolean;
  rename(title: string): Promise<void>;
  flush(): Promise<void>;
  capture(): AnnotationTarget | null;
}

interface Props {
  ref: Ref<EditorPaneHandle>;
  doc: DocumentNode;
  notes: Annotation[];
  notesOpen: boolean;
  actionSlot: HTMLElement | null;
  activeNote?: string;
  jump?: Jump;
  colorMode: 'light' | 'dark';
  onStatus(status: SaveStatus): void;
  onError(error: unknown): void;
  onCreateNote(target: AnnotationTarget): void;
  onNoteClick(...ids: string[]): void;
  onPreviewImage(id: string): void;
  onJumpResult(request: Jump, ok: boolean): void;
}

type Edit = { state: DocumentState; parts: SearchPart[]; title?: string };

function contentWriter(initial: ContentRecord, onStatus: Props['onStatus'], onError: Props['onError']) {
  let revision = initial.revision;
  let pending: Edit | undefined;
  let current: Promise<void> | undefined;
  function drain() {
    if (current) return current;
    if (!pending) return Promise.resolve();
    onStatus('saving');
    let succeeded = false;
    current = (async () => {
      while (pending) {
        const next = pending;
        pending = undefined;
        try {
          revision = await commitContent(initial.id, revision, next.state, next.parts, next.title);
        } catch (error) {
          pending ??= next;
          throw error;
        }
      }
    })().then(() => {
      succeeded = true;
      onStatus(pending ? 'saving' : 'saved');
    }, error => {
      onStatus('error');
      onError(error);
      throw error;
    }).finally(() => {
      current = undefined;
      if (succeeded && pending) void drain().catch(() => {});
    });
    return current;
  }
  return {
    put(state: DocumentState, parts: SearchPart[], title?: string) {
      pending = { state, parts, title };
      void drain().catch(() => {});
    },
    async flush() { while (current || pending) await drain(); },
  };
}

class SurfaceBoundary extends Component<{ children: ReactNode; onFailure(message: string): void }, { error?: string }> {
  state: { error?: string } = {};
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : t('error.editor') };
  }
  componentDidCatch(error: Error) {
    this.props.onFailure(error.message || t('error.editor'));
  }
  render() {
    if (this.state.error) return <p className="workspace-state" role="alert">{this.state.error}</p>;
    return this.props.children;
  }
}

export const EditorPane = memo(function EditorPane(props: Props) {
  useLocale();
  const { doc, onStatus, onError, onJumpResult } = props;
  const [loaded, setLoaded] = useState<{ module: EditorModule; record: ContentRecord; assets: AssetClient }>();
  const [failure, setFailure] = useState('');
  const [port, setPort] = useState<EditorPort | null>(null);
  const [retry, setRetry] = useState(0);
  const writer = useRef<ReturnType<typeof contentWriter>>(null);
  const announced = useRef(false);

  useEffect(() => {
    const assets = new AssetClient();
    let present = true;
    announced.current = false;
    onStatus('loading');
    setFailure('');
    setLoaded(undefined);
    setPort(null);
    void editorModules[doc.kind]().then(async module => {
      if (!present) return;
      const record = await module.prepare(doc, assets);
      if (!present) return;
      await assets.preload(record.parts);
      if (!present) return;
      writer.current = contentWriter(record, status => {
        if (!present) return;
        announced.current = true;
        onStatus(status);
      }, onError);
      setLoaded({ module, record, assets });
    }).catch(error => {
      if (!present) return;
      onStatus('error');
      setFailure(error instanceof Error ? error.message : t('error.document'));
    });
    return () => { present = false; assets.dispose(); };
  }, [doc.id, doc.kind, retry, onStatus, onError]);

  const save = useCallback((state: DocumentState, parts: SearchPart[], title?: string) => {
    writer.current?.put(state, parts, title);
  }, []);
  useEffect(() => {
    if (!port) return;
    if (!announced.current) {
      announced.current = true;
      onStatus('saved');
    }
    function flushPending() {
      if (document.visibilityState !== 'hidden') return;
      void Promise.resolve().then(() => port?.flush?.()).then(() => writer.current?.flush()).catch(onError);
    }
    document.addEventListener('visibilitychange', flushPending);
    return () => document.removeEventListener('visibilitychange', flushPending);
  }, [port, onError, onStatus]);
  useImperativeHandle(props.ref, () => ({
    ready: Boolean(port) && !failure,
    async rename(title) {
      if (!port?.rename) throw new Error(t('error.editor'));
      port.rename(title);
      // Slate publishes its change in a microtask.
      await Promise.resolve();
      await writer.current?.flush();
    },
    capture: () => port?.capture() ?? null,
    async flush() {
      await port?.flush?.();
      await writer.current?.flush();
    },
  }), [port, failure]);

  useEffect(() => {
    const request = props.jump;
    if (!request || !port) return;
    let cancelled = false;
    const reveal = () => {
      if (request.kind === 'annotation') return port.reveal(request.note.anchor);
      const { hit, query } = request;
      if (hit.kind === 'title') return true;
      const target = hit.target ?? (!hit.assetId && loaded?.record.parts.find(part =>
        part.text === hit.text && part.label === hit.label)?.target);
      return target ? port.find(target, query) : false;
    };
    void Promise.resolve().then(reveal).then(ok => {
      if (!cancelled) onJumpResult(request, ok);
    }).catch(() => { if (!cancelled) onJumpResult(request, false); });
    return () => { cancelled = true; };
  }, [port, loaded, props.jump, onJumpResult]);

  if (failure) return <div className="workspace-state" role="alert">
    <p>{failure}</p><button type="button" className="dn-button" onClick={() => {
      void Promise.resolve(writer.current?.flush()).then(() => setRetry(value => value + 1)).catch(onError);
    }}>{t('doc.retry')}</button>
  </div>;
  if (!loaded) return <div className="workspace-state" role="status">{t('state.document')}</div>;
  const Surface = loaded.module.Surface;
  return <SurfaceBoundary onFailure={message => {
    onStatus('error');
    setFailure(message);
    setPort(null);
  }}>
    {port && props.actionSlot && createPortal(<EditorControls port={port} updatedAt={doc.updatedAt} onError={onError} />, props.actionSlot)}
    <Surface doc={doc} state={loaded.record.state} assets={loaded.assets}
      notes={props.notes} notesOpen={props.notesOpen} activeNote={props.activeNote} colorMode={props.colorMode}
      onReady={setPort} onSave={save} onError={onError} onCreateNote={props.onCreateNote} onNoteClick={props.onNoteClick}
      onPreviewImage={props.onPreviewImage} />
  </SurfaceBoundary>;
});

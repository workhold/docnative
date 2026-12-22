import type { ComponentType } from 'react';
import type { AssetClient } from '../assets';
import type { Anchor, Annotation, AnnotationTarget, ContentRecord, DocumentNode, DocumentState, EditorPort, SearchPart } from '../model';

export interface RuntimeProps {
  doc: DocumentNode;
  state: DocumentState;
  assets: AssetClient;
  notes: Annotation[];
  notesOpen: boolean;
  activeNote?: string;
  onCreateNote(target: AnnotationTarget): void;
  onNoteClick(...ids: string[]): void;
  onPreviewImage(id: string): void;
  onSave(state: DocumentState, parts: SearchPart[], title?: string): void;
  onReady(port: EditorPort | null): void;
  onError(error: unknown): void;
  colorMode: 'light' | 'dark';
}

export type EditorModule = {
  prepare(doc: DocumentNode, assets: AssetClient): Promise<ContentRecord>;
  renameStored?(record: ContentRecord, title: string): Promise<number>;
  Surface: ComponentType<RuntimeProps>;
};

export function anchorsOf<K extends Anchor['kind']>(notes: Annotation[], kind: K) {
  return notes.flatMap(note => !note.resolvedAt && note.anchor.kind === kind ? [{
    id: note.id, value: note.anchor.value as Extract<Anchor, { kind: K }>['value'],
  }] : []);
}

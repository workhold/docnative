interface Window {
  showDirectoryPicker?(options: { mode: 'readwrite' }): Promise<FileSystemDirectoryHandle>;
  docnative?: {
    chooseFolder(): Promise<{ id: string; name: string } | null>;
    releaseFolder(id: string): Promise<void>;
    sealPassword(account: import('./webdav').DavAccount, password: string): Promise<string | null>;
    startBackup(id: string, target: import('./cloud').DesktopTarget, size: number): Promise<import('./webdav').UploadFailure | null>;
    writeBackup(id: string, bytes: Uint8Array): Promise<import('./webdav').UploadFailure | null>;
    endBackup(id: string, publish: boolean): Promise<import('./webdav').UploadFailure | null>;
    listBackups(target: import('./cloud').DesktopTarget): Promise<{ names: string[] } | { xml: string } | { error: string }>;
    readBackup(id: string, target?: import('./cloud').DesktopTarget, filename?: string): Promise<{ bytes: Uint8Array<ArrayBuffer> | null } | { error: string }>;
    stopBackupRead(id: string): Promise<void>;
    protectVisionKey(target: import('./vision-api').RemoteTarget, secret: string): Promise<string | null>;
    describeImage(id: string, request: import('./vision-api').VisionRequest): Promise<import('./vision-api').VisionReply>;
    cancelVision(id: string): void;
    onClose(save: () => Promise<void>): () => void;
  };
}

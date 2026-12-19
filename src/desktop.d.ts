interface Window {
  docnative?: {
    onClose(save: () => Promise<void>): () => void;
  };
}

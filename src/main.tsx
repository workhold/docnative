import { t } from './i18n';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { prepareLibrary } from './db';
import './style.css';

const root = createRoot(document.getElementById('root')!);
root.render(<p className="workspace-state" role="status">{t('state.starting')}</p>);
void prepareLibrary().then(() => root.render(<App />)).catch(error => {
  root.render(<p className="workspace-state" role="alert">{t('error.library')}{error instanceof Error ? error.message : ''}</p>);
});

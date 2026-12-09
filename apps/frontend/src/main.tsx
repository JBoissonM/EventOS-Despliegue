import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';
import './styles/dark-theme.css';
import { initializeTheme } from './lib/theme';

initializeTheme();

createRoot(document.getElementById('root')!).render(<App />);
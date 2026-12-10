import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';
import './styles/dark-theme.css';
import './styles/eventos-v2.css';
import './styles/eventos-motion.css';
import './lib/pwa';
import { initializeTheme } from './lib/theme';

initializeTheme();

createRoot(document.getElementById('root')!).render(<App />);
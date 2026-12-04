import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { PagesApp } from './components/PagesApp';
import './index.css';

createRoot(document.getElementById('root')!).render(
  import.meta.env.VITE_AUTH_MODE === 'supabase' ? <PagesApp /> : <App />,
);

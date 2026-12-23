import './fontes.css';
import './base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { fecharAbertura } from './pwa/abertura';

createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>);
void fecharAbertura();

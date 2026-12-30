import { render } from 'preact';
import '@fontsource-variable/figtree';
import '@fontsource-variable/literata';
import './styles.css';
import { App } from './app.tsx';

render(<App />, document.getElementById('app')!);
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js');

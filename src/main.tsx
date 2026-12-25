import { render } from 'preact';
import { App } from './app.tsx';
import './style/index.css';
import { Toasts } from './ui/toast.tsx';

render(<App />, document.getElementById('app')!);
// Next to the app and not inside it, so messages can be read while a sheet covers the app.
render(<Toasts />, document.getElementById('toasts')!);

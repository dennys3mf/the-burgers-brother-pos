import React from 'react';
import { createRoot } from 'react-dom/client';
import './pos-mantine.css';
import { PosApp } from './PosApp.jsx';

let activeRoot = null;

export function mountMantinePos(container) {
  if (!container) return;
  if (!activeRoot) {
    activeRoot = createRoot(container);
  }
  activeRoot.render(<PosApp />);
}

export function unmountMantinePos() {
  if (activeRoot) {
    activeRoot.unmount();
    activeRoot = null;
  }
  document.documentElement.removeAttribute('data-mantine-color-scheme');
}

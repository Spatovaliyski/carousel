import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';

// StrictMode runs effects twice, so a missing cleanup fails a test.
configure({ reactStrictMode: true });

if (!('setPointerCapture' in HTMLElement.prototype)) {
  Object.assign(HTMLElement.prototype, { setPointerCapture() {}, releasePointerCapture() {} });
}

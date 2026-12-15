import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/noto-sans-bengali';
import '../css/app.css';

import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';

const pages = import.meta.glob('./Pages/**/*.tsx', { eager: true });

createInertiaApp({
  resolve: (name) => {
    const page = pages[`./Pages/${name}.tsx`] as { default: unknown } | undefined;
    if (!page) throw new Error(`Page not found: ${name}`);
    return page.default as never;
  },
  setup({ el, App, props }) {
    createRoot(el).render(<App {...props} />);
  },
});

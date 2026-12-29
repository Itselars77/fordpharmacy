import { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Prints only its children, on the paper size given in `page`
export default function PrintSheet({ name, page, onDone, children }) {
  useEffect(() => {
    // The browser uses the page title as the PDF file name
    const title = document.title;
    document.title = name;
    document.body.classList.add('printing-list');
    window.addEventListener('afterprint', onDone, { once: true });
    const t = setTimeout(() => window.print(), 100);
    return () => { document.title = title; clearTimeout(t); window.removeEventListener('afterprint', onDone); document.body.classList.remove('printing-list'); };
  }, []);
  return createPortal(<div className="buy-list"><style>{`@page { ${page} }`}</style>{children}</div>, document.body);
}
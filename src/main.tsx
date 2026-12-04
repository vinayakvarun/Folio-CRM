import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router';
import App from './App.tsx';
import './index.css';

const router = createHashRouter([
  { path: '/', element: <App /> },
  { path: '/clients/:clientId', element: <App /> },
  { path: '/clients/:clientId/notes', element: <App /> },
  { path: '/clients/:clientId/documents/:documentId', element: <App /> },
  { path: '*', element: <App /> },
]);

createRoot(document.getElementById('root')!).render(
  <RouterProvider router={router} />,
);

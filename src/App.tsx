import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';

const Home = lazy(() => import('./pages/Home'));
const Tournament = lazy(() => import('./pages/Tournament'));
const Killers = lazy(() => import('./pages/Killers'));
const Items = lazy(() => import('./pages/Items'));

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Suspense><Home /></Suspense>} />
        <Route path="tournament" element={<Suspense><Tournament /></Suspense>} />
        <Route path="killers" element={<Suspense><Killers /></Suspense>} />
        <Route path="items" element={<Suspense><Items /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

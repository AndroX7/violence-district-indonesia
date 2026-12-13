import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';

const Home = lazy(() => import('./pages/Home'));
const Tournament = lazy(() => import('./pages/Tournament'));
const Killers = lazy(() => import('./pages/Killers'));
const Items = lazy(() => import('./pages/Items'));
const ScriptChecker = lazy(() => import('./pages/ScriptChecker'));
const NotFound = lazy(() => import('./pages/NotFound'));

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Suspense><Home /></Suspense>} />
        <Route path="tournament" element={<Suspense><Tournament /></Suspense>} />
        <Route path="killers/:slug?" element={<Suspense><Killers /></Suspense>} />
        <Route path="items/:slug?" element={<Suspense><Items /></Suspense>} />
        <Route path="script-checker" element={<Suspense><ScriptChecker /></Suspense>} />
        <Route path="*" element={<Suspense><NotFound /></Suspense>} />
      </Route>
    </Routes>
  );
}

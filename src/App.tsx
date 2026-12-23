import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { BoardPage } from './pages/BoardPage';
import { ConductPage } from './pages/ConductPage';
import { ContestsPage } from './pages/ContestsPage';
import { HomePage } from './pages/HomePage';
import { JoinPage } from './pages/JoinPage';
import { MemberPage } from './pages/MemberPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { RoadmapPage } from './pages/RoadmapPage';
import { SquadsPage } from './pages/SquadsPage';
import { TrialSprintPage } from './pages/TrialSprintPage';

const IcpcHubPage = lazy(() =>
  import('./pages/IcpcHubPage').then((mod) => ({ default: mod.IcpcHubPage })),
);
const SelectionPage = lazy(() =>
  import('./pages/SelectionPage').then((mod) => ({ default: mod.SelectionPage })),
);
const StartPage = lazy(() =>
  import('./pages/StartPage').then((mod) => ({ default: mod.StartPage })),
);

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="board" element={<BoardPage />} />
          <Route path="u/:handle" element={<MemberPage />} />
          <Route
            path="icpc"
            element={
              <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading ICPC Hub…</p>}>
                <IcpcHubPage />
              </Suspense>
            }
          />
          <Route
            path="icpc/:slug"
            element={
              <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading ICPC Hub…</p>}>
                <IcpcHubPage />
              </Suspense>
            }
          />
          <Route path="roadmap" element={<RoadmapPage />} />
          <Route path="contests" element={<ContestsPage />} />
          <Route path="squads" element={<SquadsPage />} />
          <Route path="join" element={<JoinPage />} />
          <Route
            path="start"
            element={
              <Suspense
                fallback={<p className="text-sm text-[var(--muted)]">Loading start guide…</p>}
              >
                <StartPage />
              </Suspense>
            }
          />
          <Route
            path="selection"
            element={
              <Suspense
                fallback={<p className="text-sm text-[var(--muted)]">Loading selection guide…</p>}
              >
                <SelectionPage />
              </Suspense>
            }
          />
          <Route path="trial-sprint" element={<TrialSprintPage />} />
          <Route path="conduct" element={<ConductPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

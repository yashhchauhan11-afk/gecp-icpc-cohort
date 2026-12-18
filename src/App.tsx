import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { BoardPage } from './pages/BoardPage';
import { ConductPage } from './pages/ConductPage';
import { ContestsPage } from './pages/ContestsPage';
import { HomePage } from './pages/HomePage';
import { IcpcHubPage } from './pages/IcpcHubPage';
import { JoinPage } from './pages/JoinPage';
import { MemberPage } from './pages/MemberPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { RoadmapPage } from './pages/RoadmapPage';
import { SquadsPage } from './pages/SquadsPage';
import { TrialSprintPage } from './pages/TrialSprintPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="board" element={<BoardPage />} />
          <Route path="u/:handle" element={<MemberPage />} />
          <Route path="icpc" element={<IcpcHubPage />} />
          <Route path="roadmap" element={<RoadmapPage />} />
          <Route path="contests" element={<ContestsPage />} />
          <Route path="squads" element={<SquadsPage />} />
          <Route path="join" element={<JoinPage />} />
          <Route path="trial-sprint" element={<TrialSprintPage />} />
          <Route path="conduct" element={<ConductPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

export function RoadmapPage() {
  return (
    <PageIntro
      title="Roadmap"
      description="Ten ordered competitive programming topics with curated reading and Codeforces practice filters."
    >
      <div>
        <Link to="/contests" className="btn-secondary">
          Weekly contest schedule
        </Link>
      </div>
    </PageIntro>
  );
}

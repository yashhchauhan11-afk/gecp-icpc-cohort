import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

export function SquadsPage() {
  return (
    <PageIntro
      title="Squads"
      description="Find three-person ICPC teammates or list an open spot for weekly team practice."
    >
      <div>
        <Link to="/trial-sprint" className="btn-secondary">
          Seven-day trial sprint
        </Link>
      </div>
    </PageIntro>
  );
}

import { Link } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

export function NotFoundPage() {
  return (
    <PageIntro
      title="Page not found"
      description="The route you opened does not exist in this portal."
    >
      <div>
        <Link to="/" className="btn-primary">
          Return home
        </Link>
      </div>
    </PageIntro>
  );
}

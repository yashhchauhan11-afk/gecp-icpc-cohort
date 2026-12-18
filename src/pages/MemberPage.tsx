import { useParams } from 'react-router-dom';
import { PageIntro } from '../components/PageIntro';

export function MemberPage() {
  const { handle } = useParams<{ handle: string }>();

  return (
    <PageIntro
      title={handle ? `Member: ${handle}` : 'Member profile'}
      description="Individual rating trend, practice streak, weekly balloons, and season solve history."
    />
  );
}

import { ComingSoon } from '../components/coming-soon';
import '../coming-soon.css';

export const metadata = {
  title: 'Something beautiful is unfolding — Aura Nord',
  description: 'Hijabs and turbans for every woman, every expression, every day. Be the first to discover Aura Nord.',
  alternates: { canonical: '/coming-soon' },
};

export default function ComingSoonPage() {
  return <ComingSoon />;
}

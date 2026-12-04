import { HomeClient } from '@/components/landing/HomeClient';
import { DEFAULT_TITLE, usePageTitle } from '@/utils/usePageTitle';

export function HomePage() {
  usePageTitle(DEFAULT_TITLE);
  return <HomeClient />;
}

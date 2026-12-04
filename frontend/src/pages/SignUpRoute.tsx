import { SignUpPage } from '@/components/auth/SignUpPage';
import { usePageTitle } from '@/utils/usePageTitle';

export function SignUpRoute() {
  usePageTitle('Create Account | Dare Beauty Institute');
  return <SignUpPage />;
}

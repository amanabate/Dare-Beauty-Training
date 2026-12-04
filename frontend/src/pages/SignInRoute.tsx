import { SignInPage } from '@/components/auth/SignInPage';
import { usePageTitle } from '@/utils/usePageTitle';

export function SignInRoute() {
  usePageTitle('Sign In | Dare Beauty Institute');
  return <SignInPage />;
}

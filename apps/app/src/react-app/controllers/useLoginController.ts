import { useSearchParams } from 'react-router-dom';
import { googleLoginUrl } from '../api/auth.api.js';

export function useLoginController() {
  const [params] = useSearchParams();
  return {
    googleLoginHref: googleLoginUrl,
    hasLoginError: params.get('error') === 'login_failed',
  };
}

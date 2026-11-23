import { useSearchParams } from 'react-router-dom';
import { googleLoginUrl } from '../services/auth.api.js';

export function useLogin() {
  const [params] = useSearchParams();
  return {
    googleLoginHref: googleLoginUrl,
    hasLoginError: params.get('error') === 'login_failed',
  };
}

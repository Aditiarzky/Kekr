import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AuthApiError,
  getCurrentAccount,
  logout,
  saveAccountPurpose,
} from '../services/auth.api.js';
import type { AuthUser } from '../types/auth.types.js';

const accountQueryKey = ['auth', 'me'];

export function useAccount() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accountQuery = useQuery({
    queryKey: accountQueryKey,
    queryFn: getCurrentAccount,
    retry: false,
    staleTime: 0,
  });
  const [purpose, setPurpose] = useState('');

  useEffect(() => {
    if (accountQuery.data) setPurpose(accountQuery.data.user.purpose ?? '');
  }, [accountQuery.data]);

  const saveMutation = useMutation({
    mutationFn: saveAccountPurpose,
    onSuccess: ({ purpose: savedPurpose }) => {
      queryClient.setQueryData<{ user: AuthUser }>(accountQueryKey, (current) =>
        current ? { user: { ...current.user, purpose: savedPurpose } } : current,
      );
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: accountQueryKey });
      await navigate('/login', { replace: true });
    },
  });

  return {
    account: accountQuery.data?.user,
    isLoading: accountQuery.isLoading,
    loadError: accountQuery.error,
    isUnauthorized: accountQuery.error instanceof AuthApiError && accountQuery.error.status === 401,
    retryLoad: accountQuery.refetch,
    purpose,
    setPurpose,
    savePurpose: saveMutation.mutate,
    isSavingPurpose: saveMutation.isPending,
    saveError: saveMutation.error,
    purposeSaved: saveMutation.isSuccess,
    logout: logoutMutation.mutate,
    isLoggingOut: logoutMutation.isPending,
    logoutError: logoutMutation.error,
  };
}

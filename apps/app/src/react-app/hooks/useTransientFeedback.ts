import { useEffect, useState } from "react";

export function useTransientState<T>(
  initialValue: T,
  durationMs = 5000,
) {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (value === initialValue) return;
    const timeout = window.setTimeout(() => setValue(initialValue), durationMs);
    return () => window.clearTimeout(timeout);
  }, [value, initialValue, durationMs]);

  return [value, setValue] as const;
}

type ResettableMutation = {
  isSuccess: boolean;
  isError: boolean;
  reset: () => void;
};

export function useTransientMutationFeedback(
  mutation: ResettableMutation,
  durations = { success: 4000, error: 7000 },
) {
  const { isSuccess, isError, reset } = mutation;
  useEffect(() => {
    if (!isSuccess && !isError) return;

    const duration = isSuccess
      ? durations.success
      : durations.error;
    const timeout = window.setTimeout(() => reset(), duration);
    return () => window.clearTimeout(timeout);
  }, [
    isSuccess,
    isError,
    reset,
    durations.success,
    durations.error,
  ]);
}

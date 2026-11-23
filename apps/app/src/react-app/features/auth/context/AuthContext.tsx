import { createContext, useContext, type ReactNode } from "react";
import { useAccount } from "../hooks/useAccount.js";

type AuthContextValue = ReturnType<typeof useAccount>;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const accountState = useAccount();

  return (
    <AuthContext.Provider value={accountState}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }
  return context;
}

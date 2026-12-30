import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import type { Institution, User } from '../types/index.ts';

interface AuthContextValue {
  token: string | null;
  user: User | null;
  institution: Institution | null;
  setSession: (token: string, user: User, institution?: Institution | null) => void;
  updateUserState: (user: User, institution?: Institution | null) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Keep JWT session tokens strictly in React memory (never persisted in browser storage)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);

  const setSession = useCallback(
    (nextToken: string, nextUser: User, nextInstitution: Institution | null = null) => {
      setToken(nextToken);
      setUser(nextUser);
      setInstitution(nextInstitution);
    },
    []
  );

  const updateUserState = useCallback(
    (nextUser: User, nextInstitution?: Institution | null) => {
      setUser(nextUser);
      if (nextInstitution !== undefined) {
        setInstitution(nextInstitution);
      }
    },
    []
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setInstitution(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        institution,
        setSession,
        updateUserState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

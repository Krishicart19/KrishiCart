import { useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { adminApi } from '../api/adminApi';
import type { Admin } from '../api/adminApi';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Older versions kept the token here; wipe it so it can't be read by scripts
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');

    // The session cookie can't be read from the page, so ask the server whether it is still valid
    adminApi.getProfile()
      .then(setAdmin)
      .catch(() => setAdmin(null))
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await adminApi.login(email, password);
    setAdmin(result.admin);
  }, []);

  const logout = useCallback(async () => {
    try {
      // Revokes the session on the server too, not just in this browser
      await adminApi.logout();
    } finally {
      setAdmin(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        admin,
        isLoading,
        isAuthenticated: !!admin,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

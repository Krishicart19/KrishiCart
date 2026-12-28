import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, AuthResponse, User, SignUpData, SignInData } from '../api';

type AuthContextType = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  // True when the customer is signed in, false when a code was sent to their mobile number and has to be given along
  signUp: (data: SignUpData, code?: string) => Promise<boolean>;
  signIn: (data: SignInData, code?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  // A new password also needs the current one
  updateProfile: (data: Partial<SignUpData> & { currentPassword?: string }) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = '@KrishiCart:token';
const USER_KEY = '@KrishiCart:user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadStoredAuth();
  }, []);

  const loadStoredAuth = async () => {
    let storedToken: string | null = null;
    try {
      storedToken = await AsyncStorage.getItem(TOKEN_KEY);
      const storedUser = await AsyncStorage.getItem(USER_KEY);
      if (!storedToken || !storedUser) return;
      // Signed in right away with what is on the phone, so a slow or missing connection doesn't hold it up
      setUser(JSON.parse(storedUser));
      setToken(storedToken);
    } catch (error) {
      console.error('Failed to load auth state:', error);
      return;
    } finally {
      setIsLoading(false);
    }

    try {
      const verifiedUser = await api.getProfile(storedToken);
      // Signed out or in again while the server was answering: the answer is about the old sign-in
      if (await AsyncStorage.getItem(TOKEN_KEY) !== storedToken) return;
      if (verifiedUser) {
        setUser(verifiedUser);
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(verifiedUser));
      } else {
        await signOut();
      }
    } catch {
      // The server couldn't be reached, so the customer stays signed in; it is checked again the next time the app opens
    }
  };

  const startSession = useCallback(async (result: AuthResponse | null) => {
    if (!result) return false;
    await AsyncStorage.setItem(TOKEN_KEY, result.token);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(result.user));
    setToken(result.token);
    setUser(result.user);
    return true;
  }, []);

  const signUp = useCallback(async (data: SignUpData, code?: string) => startSession(await api.signUp(data, code)), [startSession]);
  const signIn = useCallback(async (data: SignInData, code?: string) => startSession(await api.signIn(data, code)), [startSession]);

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(TOKEN_KEY);
    await AsyncStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (data: Partial<SignUpData> & { currentPassword?: string }) => {
    if (!token) throw new Error('Not authenticated');
    const { token: newToken, ...updatedUser } = await api.updateProfile(token, data);
    // A password change revokes the old token and sends a replacement, so this device stays signed in
    if (newToken) {
      await AsyncStorage.setItem(TOKEN_KEY, newToken);
      setToken(newToken);
    }
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        signUp,
        signIn,
        signOut,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

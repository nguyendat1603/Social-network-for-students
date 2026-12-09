import { create } from 'zustand';
import type { AcademicProfile } from '../types/identity.types';
import { logoutSession, persistSession, readSession, subscribeToSession } from '../services/session.client';

interface AuthState {
  user: AcademicProfile | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  sessionNotice: string | null;
  setSession: (user: AcademicProfile, accessToken: string, legacyRefreshToken?: string) => void;
  setUser: (user: AcademicProfile) => void;
  logout: () => Promise<void>;
}

function current() {
  const session = readSession();
  return { user: session?.user ?? null, accessToken: session?.accessToken ?? null, isAuthenticated: Boolean(session) };
}

export const useAuthStore = create<AuthState>(() => ({
  ...current(),
  sessionNotice: null,
  setSession: (user, accessToken) => persistSession({ user, accessToken }),
  setUser: user => {
    const session = readSession();
    if (session?.user.userId === user.userId) persistSession({ ...session, user });
  },
  logout: logoutSession,
}));
subscribeToSession(notice => useAuthStore.setState({ ...current(), sessionNotice: notice ?? null }));

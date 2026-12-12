import { apiRequest } from './api.client';
import { clearSession, persistSession, readSession, serializeSessionMutation, sessionOptions } from './session.client';
import {
  AcademicProfile,
  AuthModeResponse,
  AuthSessionResponse,
  CourseItem,
  FacultyItem,
  RegisterEduPayload,
  RegisterEduResponse,
  UserSkillItem,
} from '../types/identity.types';

function establishSession(endpoint: string, payload: unknown) {
  return serializeSessionMutation(async () => {
    const session = await apiRequest<AuthSessionResponse>(endpoint, {
      ...sessionOptions(), method: 'POST', body: JSON.stringify(payload),
    });
    if (session.accessToken && session.user) persistSession(session);
    return session;
  });
}

export const identityService = {
  getAuthMode() { return apiRequest<AuthModeResponse>('/identity/auth-mode'); },
  getCatalog() {
    return apiRequest<{ faculties: FacultyItem[]; courses: CourseItem[] }>(
      '/identity/catalog'
    );
  },

  registerEdu(payload: RegisterEduPayload) {
    return apiRequest<RegisterEduResponse>('/identity/register-edu', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyOtp(email: string, otpCode: string, password: string) {
    return establishSession('/identity/verify-otp', { email, otpCode, password });
  },

  resendOtp(email: string) {
    return apiRequest<RegisterEduResponse>('/identity/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  login(email: string, password: string) {
    return establishSession('/identity/login', { email, password });
  },

  schoolSsoLogin(payload: {
    email: string;
    fullName: string;
    ssoSubjectId: string;
    avatarUrl?: string;
  }) {
    return apiRequest<AuthSessionResponse>('/identity/oauth/school/callback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMyProfile() {
    return apiRequest<AcademicProfile>('/identity/profile/me');
  },
  getProfile(userId: string) {
    return apiRequest<AcademicProfile>(`/identity/profile/${encodeURIComponent(userId)}`);
  },
  forgotPassword(email: string) {
    return apiRequest<{ message: string }>('/identity/forgot-password', {
      method: 'POST', body: JSON.stringify({ email }),
    });
  },
  resetPassword(email: string, otpCode: string, password: string, passwordConfirmation: string) {
    return serializeSessionMutation(async () => {
      const response = await apiRequest<{ message: string }>('/identity/reset-password', {
        method: 'POST', body: JSON.stringify({ email, otpCode, password, passwordConfirmation }),
      });
      if (readSession()?.user.email?.toLowerCase() === email.trim().toLowerCase()) clearSession();
      return response;
    });
  },

  updateMyProfile(payload: {
    studentCode?: string | null;
    fullName?: string;
    avatarUrl?: string | null;
    facultyId?: string | null;
    major?: string | null;
    cohort?: string | null;
    className?: string | null;
    careerGoal?: string | null;
    bio?: string | null;
    skills?: UserSkillItem[];
  }) {
    return apiRequest<AcademicProfile>('/identity/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  updateAnonymousHandle(anonymousHandle: string, anonymousAvatar?: string | null) {
    return apiRequest<AcademicProfile>('/identity/anonymous-handle', {
      method: 'PATCH',
      body: JSON.stringify({ anonymousHandle, anonymousAvatar }),
    });
  },
};

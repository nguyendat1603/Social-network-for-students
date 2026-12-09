import React from 'react';
import { LandingAuthPage } from './LandingAuthPage';
import { useAuthStore } from '../../../store/auth.store';
import { useLocation } from 'react-router-dom';

export const LoginPage: React.FC = () => {
  const sessionNotice = useAuthStore(state => state.sessionNotice);
  const message = useLocation().state?.recoveryMessage || sessionNotice;
  return <>{message && <p role="status" className="campus-session-notice">{message}</p>}<LandingAuthPage /></>;
};

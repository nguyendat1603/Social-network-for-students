import { useEffect, useState } from 'react';
import { isDemoMode } from '../../demo/demo.store';
import { identityService } from '../../services/identity.service';
import { AuthModeResponse } from '../../types/identity.types';

export function useAuthDemoMode(initialDemoMode = false): AuthModeResponse {
  const [state, setState] = useState<AuthModeResponse>({
    demoMode: initialDemoMode,
    demoOtpCode: initialDemoMode ? '123456' : null,
  });

  useEffect(() => {
    if (isDemoMode()) return;
    let active = true;
    void identityService.getAuthMode()
      .then((res) => {
        if (!active) return;
        if (res && typeof res === 'object' && !Array.isArray(res) && res.demoMode === true) {
          setState({
            demoMode: true,
            demoOtpCode: typeof res.demoOtpCode === 'string' ? res.demoOtpCode : '123456',
          });
        } else {
          setState({ demoMode: false, demoOtpCode: null });
        }
      })
      .catch(() => {
        if (active) setState({ demoMode: false, demoOtpCode: null });
      });
    return () => { active = false; };
  }, []);

  return state;
}

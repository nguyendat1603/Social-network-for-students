import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { useDemoStore } from '../../../demo/demo.store';
import { APP_ROUTES } from '../../../config/routes.config';
import { communicationService } from '../../../services/communication.service';

/** Academic entry point; authorization remains the backend's responsibility. */
export const StartDirectMessageButton: React.FC<{ targetUserId: string }> = ({ targetUserId }) => {
  const { user } = useAuth();
  const demo = useDemoStore(state => state.active);
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  if (demo || !user?.isVerifiedStudent || user.userId === targetUserId) return null;

  const start = async () => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const conversation = await communicationService.startDirectConversation({ targetUserId });
      navigate(`${APP_ROUTES.MESSENGER}?convId=${encodeURIComponent(conversation.id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mở cuộc trò chuyện. Vui lòng thử lại.');
    } finally {
      setPending(false);
    }
  };
  return <div>
    <button type="button" data-start-direct-message disabled={pending} onClick={start}>
      {pending ? 'Đang mở…' : 'Nhắn tin học tập'}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>;
};

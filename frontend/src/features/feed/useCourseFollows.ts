import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { isDemoMode } from '../../demo/demo.store';
import { feedService } from '../../services/feed.service';
import { FollowedCourse } from '../../types/feed.types';

export function useCourseFollows() {
  const { user } = useAuth();
  const actor = user?.isVerifiedStudent && !isDemoMode() ? user.userId : undefined;
  const [items, setItems] = useState<FollowedCourse[]>([]);
  const [owner, setOwner] = useState<string>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState('');
  const epoch = useRef(0);
  const write = useRef(false);
  useEffect(() => {
    const seq = ++epoch.current;
    write.current = false;
    setOwner(undefined); setItems([]); setError(''); setPending('');
    if (actor) feedService.getFollowedCourses().then(data => {
      if (seq === epoch.current) { setItems(data); setOwner(actor); }
    }).catch(err => {
      if (seq === epoch.current) setError(err instanceof Error ? err.message : 'Không thể tải học phần đang theo dõi.');
    });
    return () => { epoch.current++; };
  }, [actor, attempt]);
  const ready = Boolean(actor && owner === actor);
  async function toggle(course: Omit<FollowedCourse, 'available'>) {
    if (!ready || write.current) return;
    const seq = epoch.current;
    write.current = true;
    setPending(course.code); setError('');
    const followed = items.some(item => item.id === course.id);
    try {
      if (followed) await feedService.unfollowCourse(course.code);
      else await feedService.followCourse(course.code);
      if (seq === epoch.current) setItems(items => followed ? items.filter(item => item.id !== course.id)
        : [...items, { ...course, available: true }].sort((a,b) => a.code.localeCompare(b.code)));
    } catch (err) {
      if (seq === epoch.current) setError(err instanceof Error ? err.message : 'Không thể cập nhật theo dõi học phần.');
    } finally {
      if (seq === epoch.current) { setPending(''); write.current = false; }
    }
  }
  return {
    enabled: Boolean(actor), ready, items: ready ? items : [], pending, error,
    retry: () => { setOwner(undefined); setAttempt(i => i + 1); }, toggle,
  };
}

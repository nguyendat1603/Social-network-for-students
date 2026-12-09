import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { VerifiedStudentBadge } from '../../../components/common/VerifiedStudentBadge';
import { useAuth } from '../../../hooks/useAuth';
import { identityService } from '../../../services/identity.service';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import { AcademicInfoForm } from '../components/AcademicInfoForm';
import { AnonymousHandleManager } from '../components/AnonymousHandleManager';
import { StartDirectMessageButton } from '../../communication/components/StartDirectMessageButton';

export const AcademicProfilePage: React.FC = () => {
  const { user, setUser } = useAuth();
  const { userId } = useParams<{ userId: string }>();
  const isOwner = !userId || userId === user?.userId;
  const [profile, setProfile] = useState<typeof user>(null);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setProfile(null);
    Promise.all([
      isOwner ? identityService.getMyProfile() : identityService.getProfile(userId!),
      isOwner ? identityService.getCatalog() : Promise.resolve({ faculties: [], courses: [] }),
    ]).then(([freshProfile, catalog]) => {
        if (!active) return;
        setProfile(freshProfile);
        if (isOwner) setUser(freshProfile);
        setFaculties(catalog.faculties);
        setCourses(catalog.courses);
      })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Không tải được hồ sơ.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [setUser, isOwner, userId, user?.userId, retry]);

  if (loading) {
    return (
      <MainLayout pageClassName="campus-page campus-identity">
      {error && <p role="alert">{error}</p>}
        <div>Đang tải Hồ sơ Học thuật...</div>
      </MainLayout>
    );
  }

  if (!profile || profile.userId !== (userId || user?.userId)) {
    return (
      <MainLayout pageClassName="campus-page campus-identity">
        <p role="alert">{error || 'Không tìm thấy hồ sơ học thuật.'}</p>
        <button type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</button>
      </MainLayout>
    );
  }

  return (
    <MainLayout pageClassName="campus-page campus-identity">
      {error && <p role="alert">{error}</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div
          style={{
            background:
              'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg)',
            padding: 24,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {profile.avatarUrl && /^https?:\/\//i.test(profile.avatarUrl) &&
                <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" width={48} height={48} style={{ objectFit: 'cover', borderRadius: '50%' }} />}
              <h1 style={{ fontSize: 22, fontWeight: 800, overflowWrap: 'anywhere' }}>{profile.fullName}</h1>
              <VerifiedStudentBadge isVerified={profile.isVerifiedStudent} />
            </div>
            <div
              style={{
                marginTop: 6,
                fontSize: 13,
                color: 'var(--text-secondary)',
                display: 'flex',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              {isOwner && profile.email && <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>Email: {profile.email}</span>}
              {isOwner && <span>🆔 MSSV: {profile.studentCode || 'Chưa cập nhật'}</span>}
              <span>
                🏛️ Khoa/Viện:{' '}
                {profile.faculty
                  ? `[${profile.faculty.code}] ${profile.faculty.name}`
                  : 'Chưa chọn'}
              </span>
              <span>⭐ Academic Karma: {profile.karmaPoints} điểm</span>
            </div>
          </div>
        </div>

        {isOwner && !profile.isVerifiedStudent &&
          <p>Bạn chưa xác minh email HUST. <Link to="/verify-otp" state={{ email: profile.email }}>Tiếp tục xác minh</Link>.</p>}
        {!isOwner && <section aria-label="Thông tin học thuật" style={{ overflowWrap: 'anywhere' }}>
          <h2>Thông tin học thuật</h2>
          <p>Thông tin học tập do người dùng tự khai.</p>
          <dl>
            <dt>Chuyên ngành</dt><dd>{profile.major || 'Chưa cập nhật'}</dd>
            <dt>Khóa</dt><dd>{profile.cohort || 'Chưa cập nhật'}</dd>
            <dt>Giới thiệu</dt><dd>{profile.bio || 'Chưa cập nhật'}</dd>
            <dt>Mục tiêu nghề nghiệp</dt><dd>{profile.careerGoal || 'Chưa cập nhật'}</dd>
          </dl>
          <h3>Kỹ năng</h3>
          {profile.skills.length ? <ul>{profile.skills.map(skill =>
            <li key={skill.id ?? `${skill.category}:${skill.skillName}`}>{skill.skillName} — {skill.proficiencyLevel}</li>
          )}</ul> : <p>Chưa có kỹ năng.</p>}
          {user?.isVerifiedStudent && profile.isVerifiedStudent && <StartDirectMessageButton targetUserId={profile.userId} />}
        </section>}
        {isOwner && <AnonymousHandleManager
          profile={profile}
          onUpdateHandle={async (newHandle) => {
            const updated = await identityService.updateAnonymousHandle(
              newHandle
            );
            setProfile(updated);
            setUser(updated);
          }}
        />}

        {isOwner && <AcademicInfoForm
          profile={profile}
          faculties={faculties}
          onSave={async (payload) => {
            const updated = await identityService.updateMyProfile(payload);
            setProfile(updated);
            setUser(updated);
          }}
        />}

        {isOwner && <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg)',
            padding: 20,
          }}
        >
          <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>
            🗂️ Danh mục Mã học phần đã đồng bộ ({courses.length} học phần)
          </h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {courses.map((c) => (
              <span
                key={c.id}
                style={{
                  fontSize: 12,
                  padding: '5px 10px',
                  borderRadius: 9,
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <strong style={{ color: 'var(--color-charcoal-ink)' }}>#{c.code}</strong> —{' '}
                {c.name} ({c.credits} TC)
              </span>
            ))}
          </div>
        </div>}
      </div>
    </MainLayout>
  );
};

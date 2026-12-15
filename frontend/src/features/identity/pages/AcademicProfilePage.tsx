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
        {!isOwner && (
          <section
            aria-label="Thông tin học thuật"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
              overflowWrap: 'anywhere',
            }}
          >
            <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>
                Thông tin học thuật
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                Thông tin học tập do người dùng tự khai.
              </p>
            </div>

            <dl
              style={{
                margin: 0,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: 16,
              }}
            >
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <dt style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
                  Chuyên ngành
                </dt>
                <dd style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {profile.major || 'Chưa cập nhật'}
                </dd>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <dt style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
                  Khóa
                </dt>
                <dd style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {profile.cohort || 'Chưa cập nhật'}
                </dd>
              </div>
              <div style={{ gridColumn: '1 / -1', padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <dt style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
                  Giới thiệu
                </dt>
                <dd style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.55 }}>
                  {profile.bio || 'Chưa cập nhật'}
                </dd>
              </div>
              <div style={{ gridColumn: '1 / -1', padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <dt style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>
                  Mục tiêu nghề nghiệp
                </dt>
                <dd style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.55 }}>
                  {profile.careerGoal || 'Chưa cập nhật'}
                </dd>
              </div>
            </dl>

            <div>
              <h3 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                Kỹ năng
              </h3>
              {profile.skills.length ? (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {profile.skills.map(skill => (
                    <li
                      key={skill.id ?? `${skill.category}:${skill.skillName}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '5px 12px',
                        borderRadius: 9999,
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-color)',
                        fontSize: 13,
                        color: 'var(--text-primary)',
                      }}
                    >
                      <strong>{skill.skillName}</strong>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>· {skill.proficiencyLevel}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Chưa có kỹ năng.</p>
              )}
            </div>

            {user?.isVerifiedStudent && profile.isVerifiedStudent && (
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 16 }}>
                <StartDirectMessageButton targetUserId={profile.userId} />
              </div>
            )}
          </section>
        )}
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

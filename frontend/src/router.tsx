import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { APP_ROUTES } from './config/routes.config';
import { useAuth } from './hooks/useAuth';
import { useDemoStore } from './demo/demo.store';
import { DemoUnavailable } from './demo/DemoMode';
import { AcademicProfilePage } from './features/identity/pages/AcademicProfilePage';
import { LoginPage } from './features/identity/pages/LoginPage';
import { ForgotPasswordPage } from './features/identity/pages/ForgotPasswordPage';
import { OtpVerificationPage } from './features/identity/pages/OtpVerificationPage';
import { RegisterEduPage } from './features/identity/pages/RegisterEduPage';
import { SsoCallbackPage } from './features/identity/pages/SsoCallbackPage';
import { CampusFeedPage } from './features/feed/pages/CampusFeedPage';
import { CourseFeedPage } from './features/feed/pages/CourseFeedPage';
import { CourseDirectoryPage } from './features/feed/pages/CourseDirectoryPage';
import { DepartmentFeedPage } from './features/feed/pages/DepartmentFeedPage';
import { PostDetailPage } from './features/feed/pages/PostDetailPage';
import { TeammateMatchingPage } from './features/study-group/pages/TeammateMatchingPage';
import { GroupWorkspacePage } from './features/study-group/pages/GroupWorkspacePage';
import { CourseReviewDetailPage } from './features/course-review/pages/CourseReviewDetailPage';
import { CourseReviewDirectoryPage } from './features/course-review/pages/CourseReviewDirectoryPage';
import { SubjectQaForumPage } from './features/course-review/pages/SubjectQaForumPage';
import { DocumentDetailPage } from './features/resource-hub/pages/DocumentDetailPage';
import { ResourceHubPage } from './features/resource-hub/pages/ResourceHubPage';
import { RetiredFeaturePage } from './components/common/RetiredFeaturePage';
import { MessengerPage } from './features/communication/pages/MessengerPage';
import { NotificationsPage } from './features/communication/pages/NotificationsPage';
import { AcademicKarmaPage } from './features/moderation/pages/AcademicKarmaPage';
import { AdminModerationDashboardPage } from './features/moderation/pages/AdminModerationDashboardPage';

const ProtectedRoute: React.FC<{ children: React.ReactElement; demoAllowed?: boolean; verified?: boolean; staff?: boolean }> = ({
  children,
  demoAllowed = true,
  verified,
  staff,
}) => {
  const { isAuthenticated, user } = useAuth();
  const demo = useDemoStore(state => state.active);
   if (demo) return demoAllowed ? children : <DemoUnavailable />;
  if (!isAuthenticated) {
    return <Navigate to={APP_ROUTES.LOGIN} replace />;
  }
  if ((verified && !user?.isVerifiedStudent) || (staff && user?.role !== 'ADMIN' && user?.role !== 'MODERATOR')) {
    return <Navigate to={APP_ROUTES.ACADEMIC_PROFILE} replace />;
  }
  return children;
};

export const AppRouter: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const demo = useDemoStore(state => state.active);

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate
              to={
                isAuthenticated || demo
                  ? APP_ROUTES.CAMPUS_FEED
                  : APP_ROUTES.LOGIN
              }
              replace
            />
          }
        />

        {/* Module 1: Identity & Student Verification */}
        <Route path={APP_ROUTES.LOGIN} element={<LoginPage />} />
        <Route path={APP_ROUTES.REGISTER_EDU} element={<RegisterEduPage />} />
        <Route path={APP_ROUTES.VERIFY_OTP} element={<OtpVerificationPage />} />
        <Route path={APP_ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
        <Route path={APP_ROUTES.SSO_CALLBACK} element={<SsoCallbackPage />} />
        <Route
          path={APP_ROUTES.ACADEMIC_PROFILE}
          element={
            <ProtectedRoute demoAllowed={false}>
              <AcademicProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path={APP_ROUTES.STUDENT_PROFILE} element={
          <ProtectedRoute demoAllowed={false}><AcademicProfilePage /></ProtectedRoute>
        } />

        {/* Module 2: Academic Discussion & Feed */}
        <Route path={APP_ROUTES.COURSES} element={<ProtectedRoute><CourseDirectoryPage /></ProtectedRoute>} />
        <Route
          path={APP_ROUTES.CAMPUS_FEED}
          element={
            <ProtectedRoute>
              <CampusFeedPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.DEPARTMENT_FEED}
          element={
            <ProtectedRoute>
              <DepartmentFeedPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.COURSE_FEED}
          element={
            <ProtectedRoute>
              <CourseFeedPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.POST_DETAIL}
          element={
            <ProtectedRoute>
              <PostDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Module 3: Study Group & Team Matching */}
        <Route
          path={APP_ROUTES.STUDY_GROUPS}
          element={
            <ProtectedRoute>
              <TeammateMatchingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.GROUP_WORKSPACE}
          element={
            <ProtectedRoute verified>
              <GroupWorkspacePage />
            </ProtectedRoute>
          }
        />

        {/* Module 4: Course Review & Peer Q&A */}
        <Route
          path={APP_ROUTES.COURSE_REVIEWS}
          element={
            <ProtectedRoute>
              <CourseReviewDirectoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.SUBJECT_QA_FORUM}
          element={
            <ProtectedRoute>
              <SubjectQaForumPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.COURSE_REVIEW_DETAIL}
          element={
            <ProtectedRoute>
              <CourseReviewDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Module 5: Document & Resource Hub */}
        <Route
          path={APP_ROUTES.RESOURCE_HUB}
          element={
            <ProtectedRoute>
              <ResourceHubPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.RESOURCE_DETAIL}
          element={
            <ProtectedRoute>
              <DocumentDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Retired URLs remain readable; no listing API or data is loaded. */}
        <Route path="/marketplace/*" element={<RetiredFeaturePage />} />

        {/* Module 7: Realtime Communication */}
        <Route
          path={APP_ROUTES.MESSENGER}
          element={
            <ProtectedRoute verified>
              <MessengerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.NOTIFICATIONS}
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        {/* Module 8: Moderation & Reputation System */}
        <Route
          path={APP_ROUTES.ACADEMIC_KARMA}
          element={
            <ProtectedRoute>
              <AcademicKarmaPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={APP_ROUTES.MODERATION_DASHBOARD}
          element={
            <ProtectedRoute demoAllowed={false} staff>
              <AdminModerationDashboardPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

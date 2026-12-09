export const APP_ROUTES = {
  LOGIN: '/login',
  REGISTER_EDU: '/register-edu',
  VERIFY_OTP: '/verify-otp',
  FORGOT_PASSWORD: '/forgot-password',
  SSO_CALLBACK: '/oauth/callback',
  ACADEMIC_PROFILE: '/profile',
  STUDENT_PROFILE: '/profile/:userId',
  COURSES: '/courses',

  // Module 2: Academic Feed
  CAMPUS_FEED: '/feed',
  DEPARTMENT_FEED: '/feed/department',
  COURSE_FEED: '/feed/course',
  POST_DETAIL: '/feed/posts/:postId',

  // M4: Study Groups & Collaboration
  STUDY_GROUPS: '/study-groups',
  GROUP_WORKSPACE: '/study-groups/:groupId/workspace',

  // M2: Academic Community (existing review URLs retained)
  COURSE_REVIEWS: '/course-reviews',
  COURSE_REVIEW_DETAIL: '/course-reviews/:courseCode',
  SUBJECT_QA_FORUM: '/course-reviews/forum',

  // M3: Academic Resource Hub
  RESOURCE_HUB: '/resources',
  RESOURCE_DETAIL: '/resources/:docId',

  // M4 messaging and shared notifications
  MESSENGER: '/messenger',
  NOTIFICATIONS: '/notifications',

  // M5: Administration & Moderation
  ACADEMIC_KARMA: '/karma',
  MODERATION_DASHBOARD: '/admin/moderation',
} as const;

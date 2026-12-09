export interface AuthorViewer {
  userId: string;
  isVerifiedStudent: boolean;
}

interface AuthorProfile {
  user_id?: string;
  full_name?: string;
  avatar_url?: string | null;
  anonymous_handle?: string;
}

// Public serializers never have a moderator bypass. Moderation trace needs an audited API.
export function sanitizeAnonymousAuthor<T extends Record<string, unknown>>(
  entity: T,
  profile?: AuthorProfile | null,
  viewer?: AuthorViewer
) {
  const { author_id, is_anonymous, author: _author, anonymous_handle: _handle,
    anonymous_avatar: _avatar, permissions: _permissions, ...fields } = entity;
  const owner = Boolean(viewer?.isVerifiedStudent && viewer.userId === author_id);
  return {
    ...fields,
    is_anonymous,
    ...(is_anonymous ? {} : { author_id }),
    author: is_anonymous ? {
      anonymous_handle: profile?.anonymous_handle || 'SinhVienAnDanh',
      anonymous_avatar: null,
    } : {
      id: author_id,
      full_name: profile?.full_name,
      avatar_url: profile?.avatar_url ?? null,
    },
    permissions: { canEdit: owner, canDelete: owner, canAcceptAnswer: owner && entity.post_type === 'QUESTION' },
  };
}

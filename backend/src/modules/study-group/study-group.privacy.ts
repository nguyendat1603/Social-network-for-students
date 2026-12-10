import {
  normalizeUserWithProfile,
  RawUserWithProfileRow,
} from '../../common/utils/profile.util';

/**
 * Normalizes a user+academic_profile projection for Dev 2 public/member responses,
 * strictly redacting private identity fields (MSSV / student_code, email, class_name, anonymous_handle).
 */
export function toPublicGroupUser(
  input: RawUserWithProfileRow | RawUserWithProfileRow[] | null | undefined
) {
  const normalized = normalizeUserWithProfile(input);
  if (!normalized) return null;

  return {
    id: normalized.id,
    full_name: normalized.full_name,
    avatar_url: normalized.avatar_url ?? null,
    ...(normalized.karma_points !== undefined
      ? { karma_points: normalized.karma_points }
      : {}),
    ...(normalized.is_verified_student !== undefined
      ? { is_verified_student: normalized.is_verified_student }
      : {}),
    ...(normalized.skills !== undefined ? { skills: normalized.skills } : {}),
    ...(normalized.academic_profile
      ? {
          academic_profile: {
            cohort: normalized.academic_profile.cohort ?? null,
            major: normalized.academic_profile.major ?? null,
            bio: normalized.academic_profile.bio ?? null,
            career_goal: normalized.academic_profile.career_goal ?? null,
            // Privacy contract (SHARED_CONTRACTS §3): never return MSSV of other users
            student_code: null,
            student_id: null,
          },
        }
      : {}),
  };
}

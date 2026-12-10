import { supabase } from '../../../database';
import { KARMA_RULES } from '../../../common/constants/karma-rules.constant';
import { AppError } from '../../../common/utils/response.util';
import { academicKarmaService } from '../../moderation/services/academic-karma.service';

export class DocumentRatingService {
  /**
   * Casts, switches, or toggles an UPVOTE/DOWNVOTE on a PUBLISHED document.
   * Recounts exact totals from `document_votes` to avoid lost-update races,
   * and records one-time DOCUMENT_UPVOTED recognition (no self-reward).
   */
  async voteDocument(
    documentId: string,
    userId: string,
    voteType: 'UPVOTE' | 'DOWNVOTE'
  ) {
    const { data: doc, error: docError } = await supabase
      .from('documents')
      .select('id, uploader_id, status, upvote_count, downvote_count')
      .eq('id', documentId)
      .maybeSingle();

    if (docError) {
      throw new AppError(
        'Không thể kiểm tra tài liệu để bình chọn.',
        500,
        'DOCUMENT_VOTE_ERROR'
      );
    }

    if (!doc || doc.status !== 'PUBLISHED') {
      throw new AppError(
        'Không tìm thấy tài liệu hoặc tài liệu hiện không hiển thị công khai.',
        404,
        'DOCUMENT_NOT_FOUND'
      );
    }

    const { data: existing, error: existingError } = await supabase
      .from('document_votes')
      .select('id, vote_type')
      .eq('document_id', documentId)
      .eq('user_id', userId)
      .maybeSingle();

    if (existingError) {
      throw new AppError(
        'Không thể đọc trạng thái bình chọn hiện tại.',
        500,
        'DOCUMENT_VOTE_ERROR'
      );
    }

    let currentVote: 'UPVOTE' | 'DOWNVOTE' | null = voteType;
    let shouldGrantRecognition = false;

    if (existing) {
      if (existing.vote_type === voteType) {
        const { error: deleteError } = await supabase
          .from('document_votes')
          .delete()
          .eq('id', existing.id);
        if (deleteError) {
          throw new AppError(
            'Không thể hủy bình chọn tài liệu.',
            500,
            'DOCUMENT_VOTE_ERROR'
          );
        }
        currentVote = null;
      } else {
        const { error: updateError } = await supabase
          .from('document_votes')
          .update({ vote_type: voteType })
          .eq('id', existing.id);
        if (updateError) {
          throw new AppError(
            'Không thể đổi trạng thái bình chọn tài liệu.',
            500,
            'DOCUMENT_VOTE_ERROR'
          );
        }
        if (voteType === 'UPVOTE') {
          shouldGrantRecognition = true;
        }
      }
    } else {
      const { error: insertError } = await supabase
        .from('document_votes')
        .insert({
          document_id: documentId,
          user_id: userId,
          vote_type: voteType,
        });

      if (insertError) {
        throw new AppError(
          'Không thể lưu bình chọn tài liệu.',
          500,
          'DOCUMENT_VOTE_ERROR'
        );
      }

      if (voteType === 'UPVOTE') {
        shouldGrantRecognition = true;
      }
    }

    const [upRes, downRes] = await Promise.all([
      supabase
        .from('document_votes')
        .select('id', { count: 'exact', head: true })
        .eq('document_id', documentId)
        .eq('vote_type', 'UPVOTE'),
      supabase
        .from('document_votes')
        .select('id', { count: 'exact', head: true })
        .eq('document_id', documentId)
        .eq('vote_type', 'DOWNVOTE'),
    ]);

    const updatedCounts = {
      upvote_count:
        typeof upRes.count === 'number'
          ? upRes.count
          : Math.max(0, doc.upvote_count || 0),
      downvote_count:
        typeof downRes.count === 'number'
          ? downRes.count
          : Math.max(0, doc.downvote_count || 0),
    };

    const { error: syncError } = await supabase
      .from('documents')
      .update(updatedCounts)
      .eq('id', documentId);

    if (syncError) {
      throw new AppError(
        'Không thể cập nhật tổng số bình chọn tài liệu.',
        500,
        'DOCUMENT_VOTE_ERROR'
      );
    }

    // One-time academic contribution recognition (never self-reward)
    if (shouldGrantRecognition && doc.uploader_id && doc.uploader_id !== userId) {
      try {
        await academicKarmaService.recordKarmaTransaction({
          userId: doc.uploader_id,
          actorUserId: userId,
          actionType: 'DOCUMENT_UPVOTED',
          pointsDelta: KARMA_RULES.DOCUMENT_UPVOTED,
          referenceType: 'DOCUMENT',
          referenceId: documentId,
        });
      } catch (karmaErr) {
        console.error(
          '[resource-hub] Failed to record DOCUMENT_UPVOTED recognition:',
          karmaErr instanceof Error ? karmaErr.message : 'unknown'
        );
      }
    }

    return {
      documentId,
      currentVote,
      ...updatedCounts,
    };
  }
}

export const documentRatingService = new DocumentRatingService();

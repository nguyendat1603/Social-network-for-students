import { campusRpc } from '../../../common/utils/campus-rpc.util';

export class DocumentRatingService {
  voteDocument(documentId: string, userId: string, voteType: 'UPVOTE' | 'DOWNVOTE') {
    return campusRpc<{
      documentId: string;
      currentVote: typeof voteType | null;
      upvote_count: number;
      downvote_count: number;
    }>('campus_document_vote', { p_actor: userId, p_document: documentId, p_vote: voteType });
  }
}

export const documentRatingService = new DocumentRatingService();

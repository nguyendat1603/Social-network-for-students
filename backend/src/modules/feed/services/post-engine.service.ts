import { AuthorViewer, sanitizeAnonymousAuthor } from '../../../common/middlewares/anonymous-context.middleware';

const LATEX_DETECTION_REGEX = /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\(|\\\[)/;
const CODE_BLOCK_DETECTION_REGEX = /(```[\s\S]+?```|`[^`\n]+`)/;
const DANGEROUS_SCRIPT_REGEX = /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi;

export class PostEngineService {
  /**
   * Sanitizes dangerous `<script>` tags while preserving LaTeX formulas and Code Snippets.
   */
  prepareAcademicContent(rawContent: string): {
    sanitizedBody: string;
    hasLatex: boolean;
    hasCode: boolean;
  } {
    const sanitizedBody = rawContent.replace(DANGEROUS_SCRIPT_REGEX, '');
    const hasLatex = LATEX_DETECTION_REGEX.test(sanitizedBody);
    const hasCode = CODE_BLOCK_DETECTION_REGEX.test(sanitizedBody);

    return {
      sanitizedBody,
      hasLatex,
      hasCode,
    };
  }

  /**
   * Formats a post record and applies Controlled Anonymity rules to author metadata.
   */
  formatPostForClient(
    rawPost: Record<string, any>,
    authorProfile?: Record<string, any> | null,
    viewer?: AuthorViewer
  ) {
    return sanitizeAnonymousAuthor(rawPost, authorProfile, viewer);
  }
}

export const postEngineService = new PostEngineService();

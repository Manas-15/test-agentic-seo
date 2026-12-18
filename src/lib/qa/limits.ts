// The length and structure limits for articles. The QA checks and the writer's instructions both read these,
// so the rules the writer follows are the rules QA checks. Change a limit here, not in two places.

/** Title (the H1): characters, the most the title can have. */
export const TITLE_MAX_CHARS = 60;
/** Meta title: characters, the most it can have. */
export const META_TITLE_MAX_CHARS = 60;
/** Meta description: characters, the least and the most it can have. */
export const META_DESCRIPTION_MIN_CHARS = 120;
export const META_DESCRIPTION_MAX_CHARS = 160;
/** A sentence over this many words is too long. */
export const SENTENCE_MAX_WORDS = 25;
/** A paragraph over this many words is too long. */
export const PARAGRAPH_MAX_WORDS = 80;
/** The opening answer under each H2 is at most this many words. */
export const OPENER_MAX_WORDS = 60;
/** An article is at most this many words. The minimum is a site setting (qa.minWords). */
export const ARTICLE_MAX_WORDS = 1800;
/** The keyword should appear in the first this many words. */
export const KEYWORD_EARLY_WORDS = 100;
/** The keyword must be in the title's first this many words (position index). */
export const TITLE_KEYWORD_MAX_POSITION = 4;

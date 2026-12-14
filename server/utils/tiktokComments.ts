import type { PresetCommentMatch, PresetFindResponse, PresetFoundLink } from '../types.js';
import { extractLinksFromText, PRESET_HOST_PRIORITY } from './presetDetector.js';

interface TikTokCommentUser {
  unique_id?: string;
  nickname?: string;
}

interface TikTokCommentItem {
  cid?: string;
  text?: string;
  author_pin?: boolean;
  stick_position?: number;
  digg_count?: number;
  reply_comment_total?: number;
  reply_comment?: TikTokCommentItem[] | null;
  user?: TikTokCommentUser;
}

interface TikTokCommentListResponse {
  status_code?: number;
  comments?: TikTokCommentItem[];
  has_more?: number;
  cursor?: number;
}

const TIKTOK_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://www.tiktok.com/',
  Accept: 'application/json, text/plain, */*',
};

const PRESET_HINT_REGEX =
  /(preset|alight|xml|5\s?mb|link|pin|pinned|bio|tele|telegram|drive|mediafire|sfl|yt|youtube|gdocs|gdrive|alight\.link)/i;

function linkPriorityScore(url: string, isCreator: boolean, isPinned: boolean): number {
  let score = 0;
  if (isCreator) score += 100;
  if (isPinned) score += 80;
  const hostIdx = PRESET_HOST_PRIORITY.findIndex((h) => url.toLowerCase().includes(h));
  if (hostIdx !== -1) {
    score += 50 - hostIdx;
  }
  return score;
}

export async function resolveTikTokVideoId(sourceUrl: string): Promise<{ videoId?: string; creatorHandle?: string }> {
  const directId = sourceUrl.match(/\/video\/(\d+)/)?.[1];
  const directHandle = sourceUrl.match(/tiktok\.com\/@([^/?#]+)/i)?.[1];
  if (directId) {
    return { videoId: directId, creatorHandle: directHandle };
  }

  try {
    const res = await fetch(sourceUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': TIKTOK_HEADERS['User-Agent'] },
    });
    const finalUrl = res.url;
    return {
      videoId: finalUrl.match(/\/video\/(\d+)/)?.[1],
      creatorHandle: finalUrl.match(/tiktok\.com\/@([^/?#]+)/i)?.[1],
    };
  } catch {
    return {};
  }
}

async function fetchCommentPage(videoId: string, cursor: number): Promise<TikTokCommentListResponse | null> {
  const url = `https://www.tiktok.com/api/comment/list/?aid=1988&aweme_id=${encodeURIComponent(
    videoId
  )}&count=50&cursor=${cursor}`;
  try {
    const res = await fetch(url, { headers: TIKTOK_HEADERS });
    if (!res.ok) return null;
    return (await res.json()) as TikTokCommentListResponse;
  } catch {
    return null;
  }
}

async function fetchCommentReplies(videoId: string, commentId: string): Promise<TikTokCommentItem[]> {
  const url = `https://www.tiktok.com/api/comment/list/reply/?aid=1988&comment_id=${encodeURIComponent(
    commentId
  )}&item_id=${encodeURIComponent(videoId)}&count=25&cursor=0`;
  try {
    const res = await fetch(url, { headers: TIKTOK_HEADERS });
    if (!res.ok) return [];
    const data = (await res.json()) as TikTokCommentListResponse;
    return Array.isArray(data.comments) ? data.comments : [];
  } catch {
    return [];
  }
}

export async function findPresetInTikTokComments(params: {
  sourceUrl: string;
  videoId?: string;
  creatorHandle?: string;
  caption?: string;
}): Promise<PresetFindResponse> {
  let { videoId, creatorHandle } = params;
  if (!videoId) {
    const resolved = await resolveTikTokVideoId(params.sourceUrl);
    videoId = resolved.videoId;
    creatorHandle = creatorHandle || resolved.creatorHandle;
  }

  const foundLinksMap = new Map<string, PresetFoundLink & { score: number }>();
  const creatorComments: PresetCommentMatch[] = [];
  const presetMentions: PresetCommentMatch[] = [];
  const normalizedCreator = creatorHandle?.replace(/^@/, '').toLowerCase();

  const registerLink = (
    url: string,
    source: 'caption' | 'comment' | 'reply',
    author: string,
    isCreator: boolean,
    isPinned: boolean,
    contextText: string
  ) => {
    const key = url.toLowerCase();
    const score = linkPriorityScore(url, isCreator, isPinned);
    const existing = foundLinksMap.get(key);
    if (!existing || score > existing.score) {
      foundLinksMap.set(key, {
        url,
        source,
        author,
        isCreator,
        isPinned,
        contextText,
        score,
      });
    }
  };

  // 1. Scan caption first
  if (params.caption) {
    const captionLinks = extractLinksFromText(params.caption, [params.sourceUrl]).filter(
      (u) => !/tiktok\.com\/@/i.test(u)
    );
    for (const link of captionLinks) {
      registerLink(link, 'caption', normalizedCreator ? `@${normalizedCreator}` : 'Kreator', true, true, params.caption);
    }
  }

  if (!videoId) {
    return {
      scannedComments: 0,
      scannedReplies: 0,
      foundLinks: [...foundLinksMap.values()].sort((a, b) => b.score - a.score).map(({ score: _s, ...rest }) => rest),
      creatorComments,
      presetMentions,
    };
  }

  // 2. Scan up to 5 pages of TikTok comments (~250 comments)
  const allComments: TikTokCommentItem[] = [];
  let cursor = 0;
  for (let page = 0; page < 5; page++) {
    const data = await fetchCommentPage(videoId, cursor);
    const list = data?.comments ?? [];
    if (list.length === 0) break;
    allComments.push(...list);
    if (!data?.has_more) break;
    cursor = data.cursor ?? cursor + list.length;
  }

  const replyCandidates: TikTokCommentItem[] = [];
  const seenCommentIds = new Set<string>();

  const processItem = (item: TikTokCommentItem, source: 'comment' | 'reply') => {
    if (item.cid) {
      if (seenCommentIds.has(item.cid)) return;
      seenCommentIds.add(item.cid);
    }

    const text = (item.text || '').trim();
    if (!text) return;

    const uid = item.user?.unique_id?.trim();
    const authorLabel = uid ? `@${uid}` : item.user?.nickname?.trim() || 'Pengguna';
    const isCreator = Boolean(normalizedCreator && uid && uid.toLowerCase() === normalizedCreator);
    const isPinned = Boolean(item.author_pin || (item.stick_position && item.stick_position > 0));
    const links = extractLinksFromText(text, [params.sourceUrl]);

    for (const link of links) {
      registerLink(link, source, authorLabel, isCreator, isPinned, text);
    }

    const match: PresetCommentMatch = {
      author: authorLabel,
      isCreator,
      isPinned,
      text,
      links,
      likes: item.digg_count ?? 0,
    };

    if (isCreator || isPinned) {
      creatorComments.push(match);
    } else if (links.length > 0 || PRESET_HINT_REGEX.test(text)) {
      presetMentions.push(match);
    }
  };

  for (const comment of allComments) {
    processItem(comment, 'comment');
    if (Array.isArray(comment.reply_comment)) {
      for (const inlineReply of comment.reply_comment) {
        processItem(inlineReply, 'reply');
      }
    }

    if ((comment.reply_comment_total ?? 0) > 0 && comment.cid) {
      const uid = comment.user?.unique_id?.toLowerCase();
      const isInteresting =
        comment.author_pin ||
        (comment.stick_position ?? 0) > 0 ||
        (normalizedCreator && uid === normalizedCreator) ||
        PRESET_HINT_REGEX.test(comment.text || '');

      if (isInteresting || replyCandidates.length < 6) {
        replyCandidates.push(comment);
      }
    }
  }

  // 3. Fetch replies on top/pinned/preset-related threads concurrently (max 10 threads)
  const threadsToFetch = replyCandidates.slice(0, 10);
  let scannedReplies = 0;
  const replyBatches = await Promise.all(
    threadsToFetch.map((c) => fetchCommentReplies(videoId!, c.cid!))
  );
  for (const replies of replyBatches) {
    scannedReplies += replies.length;
    for (const r of replies) {
      processItem(r, 'reply');
    }
  }

  const foundLinks = [...foundLinksMap.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ score: _s, ...rest }) => rest);

  return {
    scannedComments: allComments.length,
    scannedReplies,
    foundLinks,
    creatorComments: creatorComments.slice(0, 8),
    presetMentions: presetMentions
      .sort((a, b) => b.links.length - a.links.length || b.likes - a.likes)
      .slice(0, 6),
  };
}

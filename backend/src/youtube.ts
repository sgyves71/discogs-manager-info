import axios from 'axios';

const YOUTUBE_SEARCH_URL = 'https://www.googleapis.com/youtube/v3/search';
const YOUTUBE_VIDEOS_URL = 'https://www.googleapis.com/youtube/v3/videos';

type YouTubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      description?: string;
      channelTitle?: string;
      thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
    };
  }>;
};

type YouTubeVideosResponse = {
  items?: Array<{
    id?: string;
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean };
  }>;
};

export type YouTubeVideoMatch = {
  videoId: string;
  title: string;
  channelTitle: string | null;
  thumbnailUrl: string | null;
  watchUrl: string;
  embeddable: boolean;
  durationSeconds: number | null;
  score: number;
};

function decodeSnippet(value: string): string {
  return value.replace(/&#(?:39|x27);|&apos;/gi, "'")
    .replace(/&quot;/gi, '"').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
}

function normalize(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['\u2019]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function matchesArtist(value: string, artist: string): boolean {
  const name = normalize(artist);
  const text = normalize(value);
  if (!name) return false;
  if (` ${text} `.includes(` ${name} `)) return true;
  // AC/DC and ACDC are common spellings of the same artist.
  const compact = name.replace(/ /g, '');
  return name.includes(' ') && ` ${text} `.includes(` ${compact} `);
}

function parseIsoDuration(duration: string | undefined): number | null {
  const match = duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  return Number(match[1] ?? 0) * 3_600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}

function isCandidateMatch(title: string, channel: string, artist: string, track: string): boolean {
  const song = normalize(track);
  return Boolean(song) && ` ${normalize(title)} `.includes(` ${song} `)
    && (matchesArtist(title, artist) || matchesArtist(channel, artist));
}

function scoreMatch(videoTitle: string, channel: string, description: string, artist: string, album: string, track: string, trackDurationSeconds: number | null, videoDurationSeconds: number | null): number {
  const normalizedVideoTitle = normalize(videoTitle);
  const normalizedDescription = normalize(description);
  const phrases = [artist, album, track].map(normalize).filter(Boolean);
  const phraseScore = phrases.reduce((score, phrase, index) => (
    score + (normalizedVideoTitle.includes(phrase) ? [8, 2, 12][index] : normalizedDescription.includes(phrase) ? 1 : 0)
  ), 0);
  const topic = /\s*-\s*topic$/iu.test(channel)
    && normalize(channel.replace(/\s*-\s*topic$/iu, '')).replace(/ /g, '') === normalize(artist).replace(/ /g, '');
  const bonus = topic ? 24 : /\b(?:official|audio|provided to youtube)\b/i.test(videoTitle) ? 3 : 0;
  const penalty = /\b(?:full album|full album stream|playlist|cover|karaoke|reaction|review|retrospective|house band|tribute|interview)\b/i.test(videoTitle) ? 30
    : /\b(?:live|remix|slowed|nightcore)\b/i.test(videoTitle) ? 7 : 0;
  const durationScore = trackDurationSeconds != null && videoDurationSeconds != null
    ? Math.abs(trackDurationSeconds - videoDurationSeconds) <= 8 ? 8
      : Math.abs(trackDurationSeconds - videoDurationSeconds) <= 20 ? 3
        : Math.abs(trackDurationSeconds - videoDurationSeconds) > 60 ? -12 : 0
    : 0;
  return phraseScore + bonus + durationScore - penalty;
}

async function videoDetails(ids: string[], apiKey: string) {
  const response = await axios.get<YouTubeVideosResponse>(YOUTUBE_VIDEOS_URL, {
    params: { key: apiKey, part: 'contentDetails,status', id: ids.join(',') },
    timeout: 8_000,
  });
  return new Map((response.data.items ?? []).map(item => [item.id, item]));
}

export async function isYouTubeEmbeddable(videoId: string, apiKey: string): Promise<boolean> {
  const details = await videoDetails([videoId], apiKey);
  return details.get(videoId)?.status?.embeddable === true;
}

export async function findYouTubeMatches(
  artist: string,
  album: string,
  track: string,
  trackDurationSeconds: number | null,
  apiKey: string,
): Promise<YouTubeVideoMatch[]> {
  const searchArtist = artist.replace(/\b([a-z]{1,3})\/([a-z]{1,3})\b/gi, '$1$2');
  const query = [searchArtist, track].map(normalize).filter(Boolean).join(' ');
  const response = await axios.get<YouTubeSearchResponse>(YOUTUBE_SEARCH_URL, {
    params: {
      key: apiKey,
      part: 'snippet',
      q: query,
      type: 'video',
      maxResults: 30,
    },
    timeout: 8_000,
  });

  const searchCandidates = (response.data.items ?? []).flatMap((item) => {
    const videoId = item.id?.videoId?.trim();
    const snippet = item.snippet;
    const title = decodeSnippet(snippet?.title ?? '').trim();
    if (!videoId || !title || !snippet) return [];
    return [{
      videoId,
      title,
      channelTitle: decodeSnippet(snippet.channelTitle ?? '').trim() || null,
      thumbnailUrl: snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || null,
      description: snippet.description?.trim() || '',
    }];
  }).filter((candidate) => isCandidateMatch(candidate.title, candidate.channelTitle ?? '', artist, track));
  if (!searchCandidates.length) return [];

  const details = await videoDetails(searchCandidates.map(candidate => candidate.videoId), apiKey);
  return searchCandidates
    .map((candidate) => {
      const detail = details.get(candidate.videoId);
      const durationSeconds = parseIsoDuration(detail?.contentDetails?.duration);
      return {
        videoId: candidate.videoId,
        title: candidate.title,
        channelTitle: candidate.channelTitle,
        thumbnailUrl: candidate.thumbnailUrl,
        watchUrl: `https://www.youtube.com/watch?v=${candidate.videoId}`,
        embeddable: detail?.status?.embeddable === true,
        durationSeconds,
        score: scoreMatch(candidate.title, candidate.channelTitle ?? '', candidate.description, artist, album, track, trackDurationSeconds, durationSeconds),
      };
    })
    .filter((candidate) => candidate.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 10);
}

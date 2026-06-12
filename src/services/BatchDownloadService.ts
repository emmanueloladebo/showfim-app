import { StreamData, processDownloads, StreamSource, MOVIEBOX_API_BASE, getAzureHeaders } from '../utils/streamUtils';

/**
 * Fetch stream source for a single TV episode
 */
export async function fetchEpisodeStreams(
    showId: string | number,
    season: number,
    episode: number
): Promise<{ sources: StreamSource[]; error?: string }> {
    try {
        const response = await fetch(`${MOVIEBOX_API_BASE}/api/download/tv/${showId}/${season}/${episode}`, {
            headers: getAzureHeaders()
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        const parsedStreams: StreamData = {
            streams: data.streams || [],
            captions: data.captions || [],
            embeds: data.embeds || [],
            hasResource: Array.isArray(data.streams) ? data.streams.length > 0 : false,
        };

        // Process downloads to get direct download sources
        const sources = processDownloads(parsedStreams.streams);

        return { sources };
    } catch (err) {
        console.error(`Error fetching streams for S${season}E${episode}:`, err);
        return { sources: [], error: err instanceof Error ? err.message : 'Failed to fetch streams' };
    }
}

/**
 * Batch download configuration for a season
 */
export interface BatchDownloadConfig {
    showId: string | number;
    showTitle: string;
    posterUrl: string;
    season: number;
    episodes: Array<{
        episodeNumber: number;
        title?: string;
    }>;
    preferredQuality?: '480' | '720' | '1080' | 'auto';
}

/**
 * Batch download progress callback
 */
export interface BatchDownloadProgress {
    totalEpisodes: number;
    currentEpisode: number;
    episodeTitle: string;
    status: 'fetching' | 'downloading' | 'completed' | 'failed' | 'skipped';
    error?: string;
}

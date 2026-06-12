import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AnalyticsService from './AnalyticsService';
import { AppState, AppStateStatus } from 'react-native';

const DOWNLOADS_KEY = 'showfim_downloads_v1';
// @ts-ignore
const DOWNLOAD_DIR = (FileSystem.documentDirectory || 'file:///data/user/0/host.exp.exponent/files/') + 'downloads/';

export interface DownloadItem {
    id: string; // unique (movieId_quality or movieId_season_ep_quality)
    contentId: string; // movieId or tvId
    title: string;
    posterUrl: string;
    type: 'movie' | 'tv';
    season?: number;
    episode?: number;
    quality: string;
    uri: string; // local file uri
    subtitleUrl?: string; // remote subtitle url
    subtitleUri?: string; // local subtitle file uri
    remoteUrl: string;
    size: string;
    progress: number;
    status: 'downloading' | 'paused' | 'completed' | 'failed';
    date: string;
    resumeData?: string; // Expo Resumable data
    downloadSpeed?: string; // Track network speed
}

class DownloadManager {
    private downloads: DownloadItem[] = [];
    private downloadResumables: Record<string, any> = {};
    private listeners: ((downloads: DownloadItem[]) => void)[] = [];
    private appState: AppStateStatus = AppState.currentState;
    private lastProgressTime: Record<string, number> = {};
    private lastBytesWritten: Record<string, number> = {};

    constructor() {
        this.init();

        // Listen to app state changes to pause downloads in background
        AppState.addEventListener('change', this.handleAppStateChange);
    }

    private autoPausedIds: string[] = [];

    private handleAppStateChange = (nextAppState: AppStateStatus) => {
        if (
            this.appState.match(/active/) &&
            (nextAppState === 'background' || nextAppState === 'inactive')
        ) {
            console.log('App going to background, pausing active downloads');
            this.pauseAllActiveDownloads();
        } else if (
            this.appState.match(/inactive|background/) &&
            nextAppState === 'active'
        ) {
            console.log('App returning to foreground, resuming auto-paused downloads');
            this.resumeAutoPausedDownloads();
        }
        this.appState = nextAppState;
    };

    private async pauseAllActiveDownloads() {
        const activeIds = Object.keys(this.downloadResumables);
        this.autoPausedIds = [];
        for (const id of activeIds) {
            try {
                this.autoPausedIds.push(id);
                await this.pauseDownload(id);
            } catch (err) {
                console.warn(`Failed to pause download ${id} on background:`, err);
            }
        }
    }

    private async resumeAutoPausedDownloads() {
        for (const id of this.autoPausedIds) {
            try {
                await this.resumeDownload(id);
            } catch (err) {
                console.warn(`Failed to auto-resume download ${id}:`, err);
            }
        }
        this.autoPausedIds = [];
    }

    private async init() {
        try {
            // Ensure directory exists
            const dirInfo = await FileSystem.getInfoAsync(DOWNLOAD_DIR);
            if (!dirInfo.exists) {
                await FileSystem.makeDirectoryAsync(DOWNLOAD_DIR, { intermediates: true });
            }

            // Load metadata
            const saved = await AsyncStorage.getItem(DOWNLOADS_KEY);
            if (saved) {
                this.downloads = JSON.parse(saved);
                // Mark interrupted downloads as paused (not failed) so they can be resumed
                this.downloads = this.downloads.map(d => {
                    if (d.status === 'downloading') {
                        // Check if partial file exists and preserve progress
                        return { ...d, status: 'paused' as const };
                    }
                    return d;
                });
                await this.persist();
                this.notifyListeners();

                // Clean up orphaned partial files (files with no metadata)
                this.cleanupOrphanedFiles();
            }
        } catch (e) {
            console.error('DownloadManager init error:', e);
        }
    }

    private async cleanupOrphanedFiles() {
        try {
            const files = await FileSystem.readDirectoryAsync(DOWNLOAD_DIR);
            const knownIds = new Set(this.downloads.map(d => d.id));

            for (const file of files) {
                const fileId = file.replace('.mp4', '').replace('.tmp', '');
                if (!knownIds.has(fileId)) {
                    // Orphaned file - delete it
                    await FileSystem.deleteAsync(DOWNLOAD_DIR + file, { idempotent: true });
                    console.log('Cleaned up orphaned file:', file);
                }
            }
        } catch (e) {
            console.log('Cleanup error (non-fatal):', e);
        }
    }

    // --- Public API ---

    public getDownloads() {
        return this.downloads;
    }

    public subscribe(listener: (downloads: DownloadItem[]) => void) {
        this.listeners.push(listener);
        listener(this.downloads); // Initial emit
        return () => {
            this.listeners = this.listeners.filter(l => l !== listener);
        };
    }

    public async startDownload(
        item: Omit<DownloadItem, 'status' | 'progress' | 'date' | 'uri' | 'subtitleUri' | 'resumeData'>
    ) {
        try {
            // Ensure directory exists right before downloading just in case cache was cleared mid-session
            const dirInfo = await FileSystem.getInfoAsync(DOWNLOAD_DIR);
            if (!dirInfo.exists) {
                await FileSystem.makeDirectoryAsync(DOWNLOAD_DIR, { intermediates: true });
            }
        } catch (e) {
            console.error('Failed to ensure download directory', e);
        }

        const existing = this.downloads.find(d => d.id === item.id);
        if (existing && existing.status === 'completed') {
            console.log('Already downloaded:', item.title);
            return;
        }

        const downloadDate = new Date().toISOString();
        const localUri = DOWNLOAD_DIR + `${item.id}.mp4`;
        let localSubtitleUri: string | undefined = undefined;

        if (item.subtitleUrl) {
            // Fallback to vtt since our proxy returns vtt format or use simple matches
            const rawExt = item.subtitleUrl.split('?')[0].split('.').pop() || '';
            const ext = /^[a-zA-Z0-9]+$/.test(rawExt) && rawExt.length <= 4 ? rawExt : 'vtt';
            localSubtitleUri = DOWNLOAD_DIR + `${item.id}_sub.${ext}`;
        }

        const newDownload: DownloadItem = {
            ...item,
            status: 'downloading',
            progress: 0,
            date: downloadDate,
            uri: localUri,
            subtitleUri: localSubtitleUri,
        };

        if (existing) {
            // Retry logic: update existing entry
            this.downloads = this.downloads.map(d => d.id === item.id ? newDownload : d);
        } else {
            this.downloads.push(newDownload);
        }

        this.notifyListeners();
        this.persist();

        AnalyticsService.logEvent('download_start', {
            content_id: item.id,
            title: item.title,
            media_type: item.type,
        });

        // Start Expo Download
        const resumable = FileSystem.createDownloadResumable(
            item.remoteUrl,
            localUri,
            {},
            (progress) => {
                const total = progress.totalBytesExpectedToWrite;
                const written = progress.totalBytesWritten;
                const percent = total > 0 ? (written / total) : 0;

                // Calculate speed
                const now = Date.now();
                const lastTime = this.lastProgressTime[item.id] || now;
                const lastWritten = this.lastBytesWritten[item.id] || written;
                let speedStr = this.downloads.find(d => d.id === item.id)?.downloadSpeed || '';

                if (now - lastTime >= 1000) {
                    const bytesPerSec = (written - lastWritten) / ((now - lastTime) / 1000);
                    speedStr = this.formatBytes(bytesPerSec) + '/s';
                    this.lastProgressTime[item.id] = now;
                    this.lastBytesWritten[item.id] = written;
                } else if (!this.lastProgressTime[item.id]) {
                    this.lastProgressTime[item.id] = now;
                    this.lastBytesWritten[item.id] = written;
                }

                this.updateProgress(item.id, Math.max(0, percent), speedStr);
            }
        );

        this.downloadResumables[item.id] = resumable;

        try {
            // Simultaneously download the subtitle file if available
            let subtitleResultUri: string | undefined = undefined;
            if (item.subtitleUrl && localSubtitleUri) {
                try {
                    const subResumable = FileSystem.createDownloadResumable(item.subtitleUrl, localSubtitleUri, {});
                    const subResult = await subResumable.downloadAsync();
                    if (subResult && subResult.uri) {
                        subtitleResultUri = subResult.uri;
                    }
                } catch (e) {
                    console.warn('Subtitle download failed, continuing with video only', e);
                }
            }

            const result = await resumable.downloadAsync();
            if (result && result.uri) {
                this.completeDownload(item.id, result.uri, subtitleResultUri);
                AnalyticsService.logEvent('download_complete', {
                    content_id: item.id,
                    title: item.title,
                    media_type: item.type,
                });
            }
        } catch (e) {
            console.error('Download failed:', e);
            this.failDownload(item.id);
        }
    }

    public async pauseDownload(id: string) {
        const resumable = this.downloadResumables[id];
        if (resumable) {
            try {
                await resumable.pauseAsync();
                const resumeData = JSON.stringify(resumable.savable());
                this.updateStatus(id, 'paused', resumeData);
            } catch (e) {
                console.error('Pause failed:', e);
            }
        }
    }

    public async resumeDownload(id: string) {
        const item = this.downloads.find(d => d.id === id);
        if (!item || (item.status !== 'paused' && item.status !== 'failed')) return;

        // Update status to downloading
        this.downloads = this.downloads.map(d =>
            d.id === id ? { ...d, status: 'downloading' as const } : d
        );
        this.notifyListeners();
        this.persist();

        // Check if we have resume data and partial file exists
        let resumable: any = null;

        if (item.resumeData) {
            try {
                const savedData = JSON.parse(item.resumeData);
                // Check if partial file exists
                const fileInfo = await FileSystem.getInfoAsync(item.uri);

                if (fileInfo.exists) {
                    // Create resumable from saved data
                    resumable = new (FileSystem as any).DownloadResumable(
                        savedData.url,
                        savedData.fileUri,
                        savedData.options || {},
                        (progress: any) => {
                            const total = progress.totalBytesExpectedToWrite;
                            const written = progress.totalBytesWritten;
                            const percent = total > 0 ? (written / total) : 0;

                            // Calculate speed
                            const now = Date.now();
                            const lastTime = this.lastProgressTime[id] || now;
                            const lastWritten = this.lastBytesWritten[id] || written;
                            let speedStr = this.downloads.find(d => d.id === id)?.downloadSpeed || '';

                            if (now - lastTime >= 1000) {
                                const bytesPerSec = (written - lastWritten) / ((now - lastTime) / 1000);
                                speedStr = this.formatBytes(bytesPerSec) + '/s';
                                this.lastProgressTime[id] = now;
                                this.lastBytesWritten[id] = written;
                            } else if (!this.lastProgressTime[id]) {
                                this.lastProgressTime[id] = now;
                                this.lastBytesWritten[id] = written;
                            }

                            this.updateProgress(id, Math.max(0, percent), speedStr);
                        },
                        savedData.resumeData
                    );
                }
            } catch (e) {
                console.log('Could not restore resumable, will restart:', e);
            }
        }

        // If no resumable, create a new one (restart download)
        if (!resumable) {
            resumable = FileSystem.createDownloadResumable(
                item.remoteUrl,
                item.uri,
                {},
                (progress) => {
                    const total = progress.totalBytesExpectedToWrite;
                    const written = progress.totalBytesWritten;
                    const percent = total > 0 ? (written / total) : 0;

                    // Calculate speed
                    const now = Date.now();
                    const lastTime = this.lastProgressTime[id] || now;
                    const lastWritten = this.lastBytesWritten[id] || written;
                    let speedStr = this.downloads.find(d => d.id === id)?.downloadSpeed || '';

                    if (now - lastTime >= 1000) {
                        const bytesPerSec = (written - lastWritten) / ((now - lastTime) / 1000);
                        speedStr = this.formatBytes(bytesPerSec) + '/s';
                        this.lastProgressTime[id] = now;
                        this.lastBytesWritten[id] = written;
                    } else if (!this.lastProgressTime[id]) {
                        this.lastProgressTime[id] = now;
                        this.lastBytesWritten[id] = written;
                    }

                    this.updateProgress(id, Math.max(0, percent), speedStr);
                }
            );
        }

        this.downloadResumables[id] = resumable;

        try {
            const result = await resumable.resumeAsync();
            if (result && result.uri) {
                this.completeDownload(id, result.uri);
            } else {
                // If resume fails, try download fresh
                const freshResult = await resumable.downloadAsync();
                if (freshResult && freshResult.uri) {
                    this.completeDownload(id, freshResult.uri);
                }
            }
        } catch (e) {
            console.error('Resume/Download failed:', e);
            this.failDownload(id);
        }
    }

    public async deleteDownload(id: string) {
        const item = this.downloads.find(d => d.id === id);
        if (item) {
            // 1. Remove files
            try {
                await FileSystem.deleteAsync(item.uri, { idempotent: true });
                if (item.subtitleUri) {
                    await FileSystem.deleteAsync(item.subtitleUri, { idempotent: true });
                }
            } catch (e) {
                console.warn('File delete failed (might verify existence)', e);
            }

            // 2. Stop active download
            const resumable = this.downloadResumables[id];
            if (resumable) {
                try { await resumable.cancelAsync(); } catch { }
                delete this.downloadResumables[id];
            }

            // 3. Update state
            this.downloads = this.downloads.filter(d => d.id !== id);
            this.notifyListeners();
            this.persist();
        }
    }

    public async clearAll() {
        try {
            await FileSystem.deleteAsync(DOWNLOAD_DIR, { idempotent: true });
            await FileSystem.makeDirectoryAsync(DOWNLOAD_DIR, { intermediates: true });
            this.downloads = [];
            this.notifyListeners();
            this.persist();
        } catch (e) { console.error(e); }
    }

    // --- Helpers ---

    private formatBytes(bytes: number, decimals = 1) {
        if (!+bytes) return '0 B';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
    }

    private lastPersistTime: number = 0;
    private progressUpdateCount: number = 0;

    private updateProgress(id: string, progress: number, downloadSpeed?: string) {
        this.downloads = this.downloads.map(d =>
            d.id === id ? { ...d, progress: progress * 100, downloadSpeed: downloadSpeed || d.downloadSpeed } : d
        );
        this.notifyListeners();

        // Persist progress periodically (every 10 updates or every 5 seconds)
        this.progressUpdateCount++;
        const now = Date.now();
        if (this.progressUpdateCount >= 10 || now - this.lastPersistTime > 5000) {
            this.persist();
            this.lastPersistTime = now;
            this.progressUpdateCount = 0;
        }
    }

    private completeDownload(id: string, uri: string, subtitleUri?: string) {
        this.downloads = this.downloads.map(d =>
            d.id === id ? { ...d, status: 'completed', progress: 100, uri, ...(subtitleUri ? { subtitleUri } : {}) } : d
        );
        delete this.downloadResumables[id];
        this.persist();
        this.notifyListeners();
    }

    private failDownload(id: string) {
        this.downloads = this.downloads.map(d =>
            d.id === id ? { ...d, status: 'failed', progress: 0 } : d
        );
        delete this.downloadResumables[id];
        this.persist();
        this.notifyListeners();
    }

    private updateStatus(id: string, status: DownloadItem['status'], resumeData?: string) {
        this.downloads = this.downloads.map(d =>
            d.id === id ? { ...d, status, resumeData } : d
        );
        this.persist();
        this.notifyListeners();
    }

    private notifyListeners() {
        this.listeners.forEach(l => l(this.downloads));
    }

    private async persist() {
        try {
            await AsyncStorage.setItem(DOWNLOADS_KEY, JSON.stringify(this.downloads));
        } catch (e) {
            console.error('Failed to persist downloads', e);
        }
    }
}

export const downloadManager = new DownloadManager();

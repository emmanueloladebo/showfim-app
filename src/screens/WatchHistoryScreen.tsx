import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Dimensions, ActivityIndicator, BackHandler, Alert } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAllPlaybackProgress, savePlaybackProgress, clearAllPlaybackProgress } from '../utils/streamUtils';
import { getMovieDetails, getTVDetails, getPosterUrl } from '../services/tmdb';

const { width } = Dimensions.get('window');

interface WatchHistoryScreenProps {
  onBack: () => void;
  onMoviePress?: (movieId: number) => void;
  onTvPress?: (tvId: number) => void;
  // If there's custom content navigation
  onCustomContentPress?: (customId: string) => void;
}

export default function WatchHistoryScreen({ onBack, onMoviePress, onTvPress, onCustomContentPress }: WatchHistoryScreenProps) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const gridItemWidth = (width - 48 - 24) / 3;

  // Handle hardware back button
  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => backHandler.remove();
  }, [onBack]);

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      const data = await getAllPlaybackProgress();
      
      // Fetch missing metadata for older items that were saved without title/poster
      let needsRefresh = false;
      const enrichedData = await Promise.all(data.map(async (item) => {
        if (!item.title || !item.posterUrl) {
          try {
            if (item.contentId.startsWith('movie-')) {
              const id = parseInt(item.contentId.split('-')[1], 10);
              const movie = await getMovieDetails(id);
              item.title = movie.title;
              item.posterUrl = getPosterUrl(movie.poster_path);
            } else if (item.contentId.startsWith('tv-')) {
              const id = parseInt(item.contentId.split('-')[1], 10);
              const tv = await getTVDetails(id);
              item.title = tv.name;
              item.posterUrl = getPosterUrl(tv.poster_path);
            }
            // Save the newly fetched metadata back to storage so we don't fetch it next time
            if (item.title && item.posterUrl) {
              await savePlaybackProgress(item.contentId, item.time, item.duration, item.title, item.posterUrl);
            }
            needsRefresh = true;
          } catch (e) {
            console.warn('Failed to fetch missing metadata for', item.contentId);
          }
        }
        return item;
      }));

      // If we fetched new metadata, fetch again from storage to get updated dates or just use enrichedData
      // enrichedData already has the updated title and posterUrl.
      setHistory(enrichedData);
      setLoading(false);
    };
    fetchHistory();
  }, []);

  const handleClearHistory = () => {
    if (history.length === 0) return;
    
    Alert.alert(
      'Clear Watch History',
      'Are you sure you want to clear all your watch history? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Clear', 
          style: 'destructive',
          onPress: async () => {
            await clearAllPlaybackProgress();
            setHistory([]);
          }
        }
      ]
    );
  };

  const handleItemPress = (item: any) => {
    if (item.contentId.startsWith('movie-')) {
      const id = parseInt(item.contentId.split('-')[1], 10);
      onMoviePress?.(id);
    } else if (item.contentId.startsWith('tv-')) {
      const id = parseInt(item.contentId.split('-')[1], 10);
      onTvPress?.(id);
    } else if (item.contentId.startsWith('custom-')) {
      // e.g. custom-1234
      const id = item.contentId.split('-').slice(1).join('-');
      onCustomContentPress?.(id);
    }
  };

  const formatLastWatched = (timestamp: number) => {
    if (!timestamp) return 'Unknown';
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return 'Unknown';
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Sticky Header */}
      <View style={styles.header}>
        <SafeAreaView edges={['top']} style={styles.headerContent}>
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <MaterialIcons name="arrow-back" size={24} color="#d1d5db" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Watch History</Text>
          {history.length > 0 ? (
            <TouchableOpacity style={styles.clearButton} onPress={handleClearHistory}>
              <MaterialIcons name="delete-outline" size={24} color="#ef4444" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </SafeAreaView>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#9727e7" />
        </View>
      ) : history.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="history" size={64} color="#374151" />
          <Text style={styles.emptyTitle}>Your history is empty</Text>
          <Text style={styles.emptySubtitle}>Start watching movies and TV shows to see them here.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <Text style={styles.itemCount}>
              {history.length} Item{history.length !== 1 ? 's' : ''}
            </Text>
          </View>

          <View style={styles.grid}>
            {history.map(item => {
              const progressPercent = item.duration > 0 ? Math.min((item.time / item.duration) * 100, 100) : 0;
              const isTv = item.contentId.startsWith('tv-');
              let episodeText = '';
              if (isTv) {
                  const parts = item.contentId.split('-');
                  if (parts.length >= 4) {
                      episodeText = `S${parts[2]} E${parts[3]}`;
                  }
              }

              return (
                <TouchableOpacity
                  key={item.contentId}
                  style={[styles.gridItem, { width: gridItemWidth }]}
                  onPress={() => handleItemPress(item)}
                  activeOpacity={0.8}
                >
                  {item.posterUrl ? (
                    <Image
                      source={{ uri: item.posterUrl }}
                      style={styles.poster}
                    />
                  ) : (
                    <View style={[styles.poster, styles.placeholderPoster]}>
                      <MaterialIcons name="local-movies" size={32} color="#4b5563" />
                      <Text style={styles.placeholderTitle} numberOfLines={2}>
                        {item.title || 'Unknown Title'}
                      </Text>
                    </View>
                  )}
                  
                  <View style={styles.overlay} />
                  
                  {/* Progress Bar */}
                  <View style={styles.progressContainer}>
                    <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
                  </View>

                  <View style={styles.itemInfo}>
                    <Text style={styles.lastWatchedText}>
                      {formatLastWatched(item.updatedAt)}
                    </Text>
                  </View>

                  <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText}>
                      {isTv ? (episodeText ? episodeText : 'TV') : 'MOVIE'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1121',
  },
  header: {
    backgroundColor: 'rgba(26, 17, 33, 0.95)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: 'white',
    letterSpacing: -0.5,
    fontFamily: 'Manrope_800ExtraBold',
  },
  backButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  clearButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 8,
  },
  emptySubtitle: {
    color: '#9ca3af',
    fontSize: 14,
    textAlign: 'center',
  },
  scrollContent: {
    padding: 24,
    paddingTop: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  itemCount: {
    fontSize: 14,
    fontWeight: '500',
    color: '#9ca3af',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridItem: {
    aspectRatio: 2 / 3,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#2d2434',
    marginBottom: 4,
    shadowColor: 'black',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  poster: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  placeholderPoster: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  placeholderTitle: {
    color: '#9ca3af',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    fontWeight: 'bold',
  },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '50%',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  progressContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#9727e7',
  },
  typeBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(151, 39, 231, 0.8)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  typeBadgeText: {
    color: 'white',
    fontSize: 8,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  itemInfo: {
    position: 'absolute',
    bottom: 8,
    left: 6,
    right: 6,
  },
  lastWatchedText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 10,
    fontWeight: '600',
  },
});

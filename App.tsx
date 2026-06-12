import { useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, ActivityIndicator, BackHandler } from 'react-native';
import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './src/providers/AuthProvider';
import SplashScreen from './src/screens/SplashScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import AuthScreen from './src/screens/AuthScreen';
import DownloadsScreen from './src/screens/DownloadsScreen';
import HomeScreen from './src/screens/HomeScreen';
import SearchScreen from './src/screens/SearchScreen';
import MovieDetailsScreen from './src/screens/MovieDetailsScreen';
import TvDetailsScreen from './src/screens/TvDetailsScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import ActorDetailScreen from './src/screens/ActorDetailScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import WatchlistScreen from './src/screens/WatchlistScreen';
import WatchHistoryScreen from './src/screens/WatchHistoryScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AccountDetailsScreen from './src/screens/AccountDetailsScreen';
import EarnPointsScreen from './src/screens/EarnPointsScreen';
import RedeemPointsScreen from './src/screens/RedeemPointsScreen';
import PremiumScreen from './src/screens/PremiumScreen';
import HelpSupportScreen from './src/screens/HelpSupportScreen';
import ShuffleLoadingScreen from './src/screens/ShuffleLoadingScreen';
import SecurityScreen from './src/screens/SecurityScreen';
import CustomMovieDetailsScreen from './src/screens/CustomMovieDetailsScreen';
import SeeAllScreen, { SeeAllSection } from './src/screens/SeeAllScreen';
import ShowfimPlayer from './src/components/player/ShowfimPlayer';
import AnalyticsService from './src/services/AnalyticsService';
import { DownloadItem } from './src/services/DownloadManager';
import { BottomNavigation } from './src/components/BottomNavigation';
import { Caption } from './src/utils/streamUtils';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync, scheduleRecommendationNotifications } from './src/services/NotificationService';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold
} from '@expo-google-fonts/manrope';

type Tab = 'home' | 'search' | 'downloads' | 'profile';

function MainLayout() {
  const { user, loading, signOut } = useAuth();
  const [isSplashVisible, setIsSplashVisible] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  const [selectedTvId, setSelectedTvId] = useState<number | null>(null);
  const [selectedCustomMovieId, setSelectedCustomMovieId] = useState<number | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showWatchlist, setShowWatchlist] = useState(false);
  const [showWatchHistory, setShowWatchHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAccountDetails, setShowAccountDetails] = useState(false);
  const [showEarnPoints, setShowEarnPoints] = useState(false);
  const [showRedeemPoints, setShowRedeemPoints] = useState(false);
  const [showPremium, setShowPremium] = useState(false);
  const [showHelpSupport, setShowHelpSupport] = useState(false);
  const [showShuffle, setShowShuffle] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [selectedActor, setSelectedActor] = useState<any>(null);
  const [playingDownload, setPlayingDownload] = useState<DownloadItem | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [seeAllSection, setSeeAllSection] = useState<{ section: SeeAllSection; title: string } | null>(null);
  const [seeAllItems, setSeeAllItems] = useState<any[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  // Hardware back button support for Android
  useEffect(() => {
    const onBackPress = () => {
      if (selectedCustomMovieId) { setSelectedCustomMovieId(null); return true; }
      if (selectedMovieId) { setSelectedMovieId(null); return true; }
      if (selectedTvId) { setSelectedTvId(null); return true; }
      if (selectedActor) { setSelectedActor(null); return true; }
      if (seeAllSection) { setSeeAllSection(null); return true; }
      if (showWatchlist) { setShowWatchlist(false); return true; }
      if (showWatchHistory) { setShowWatchHistory(false); return true; }
      return false;
    };
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [selectedCustomMovieId, selectedMovieId, selectedTvId, selectedActor]);

  // Push Notifications Setup
  useEffect(() => {
    let notificationListener: Notifications.Subscription;
    let responseListener: Notifications.Subscription;

    registerForPushNotificationsAsync().then(granted => {
      if (granted) {
        scheduleRecommendationNotifications();
      }
    });

    notificationListener = Notifications.addNotificationReceivedListener(notification => {
      setUnreadNotifCount(prev => prev + 1);
    });

    responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data?.actionId) {
        if (data.actionKind === 'movie') {
          setSelectedMovieId(Number(data.actionId));
        } else if (data.actionKind === 'tv') {
          setSelectedTvId(Number(data.actionId));
        }
      } else {
        setShowNotifications(true);
      }
    });

    return () => {
      if (notificationListener) notificationListener.remove();
      if (responseListener) responseListener.remove();
    };
  }, []);

  // Google Analytics Screen Tracking
  useEffect(() => {
    let screenName = 'Unknown';
    if (!fontsLoaded || isSplashVisible) screenName = 'Splash';
    else if (!user && showOnboarding) screenName = 'Onboarding';
    else if (!user && !isGuest && !showOnboarding) screenName = 'Auth';
    else if (showAuth) screenName = 'Auth';
    else if (showNotifications) screenName = 'Notifications';
    else if (seeAllSection) screenName = `SeeAll_${seeAllSection.section}`;
    else if (showWatchlist) screenName = 'Watchlist';
    else if (showWatchHistory) screenName = 'WatchHistory';
    else if (showSettings) screenName = 'Settings';
    else if (showSecurity) screenName = 'Security';
    else if (showAccountDetails) screenName = 'AccountDetails';
    else if (showEarnPoints) screenName = 'EarnPoints';
    else if (showRedeemPoints) screenName = 'RedeemPoints';
    else if (showPremium) screenName = 'Premium';
    else if (showHelpSupport) screenName = 'HelpSupport';
    else if (showShuffle) screenName = 'Shuffle';
    else if (selectedMovieId) screenName = 'MovieDetails';
    else if (selectedTvId) screenName = 'TvDetails';
    else if (selectedCustomMovieId) screenName = 'CustomMovieDetails';
    else if (selectedActor) screenName = 'ActorDetails';
    else if (playingDownload) screenName = 'DownloadPlayer';
    else screenName = `MainTab_${activeTab}`;

    AnalyticsService.logScreenView(screenName);
  }, [
    fontsLoaded, isSplashVisible, user, showOnboarding, isGuest, showAuth,
    showNotifications, seeAllSection, showWatchlist, showWatchHistory,
    showSettings, showSecurity, showAccountDetails, showEarnPoints,
    showRedeemPoints, showPremium, showHelpSupport, showShuffle,
    selectedMovieId, selectedTvId, selectedCustomMovieId, selectedActor,
    playingDownload, activeTab
  ]);

  useEffect(() => {
    if (fontsLoaded) {
      const timer = setTimeout(() => {
        setIsSplashVisible(false);
        AnalyticsService.logEvent('app_open');
        if (!user) {
          setShowOnboarding(true);
        }
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [fontsLoaded, user]);

  if (!fontsLoaded || isSplashVisible) {
    return <SplashScreen />;
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  // 1. Show Onboarding first (only if not logged in)
  if (!user && showOnboarding) {
    return <OnboardingScreen onComplete={() => setShowOnboarding(false)} />;
  }

  // 2. Show Auth Screen next (only if not logged in and not already skipped)
  if (!user && !isGuest && !showOnboarding) {
    return <AuthScreen onSkip={() => setIsGuest(true)} />;
  }

  // Show auth screen when triggered from guest profile
  if (showAuth) {
    return <AuthScreen onSkip={() => setShowAuth(false)} initialMode={authMode} />;
  }

  // 3. Main App (Authenticated OR Guest)
  // We only block specific overlays if needed, otherwise allow access

  if (showNotifications) {
    // Maybe block notifications for guest? For now allow or let screen handle empty state
    return (
      <NotificationsScreen
        onBack={() => setShowNotifications(false)}
        onMoviePress={(movieId) => { setShowNotifications(false); setSelectedMovieId(movieId); }}
        onTvPress={(tvId) => { setShowNotifications(false); setSelectedTvId(tvId); }}
      />
    );
  }

  if (seeAllSection) {
    return (
      <SeeAllScreen
        section={seeAllSection.section}
        title={seeAllSection.title}
        items={seeAllItems}
        onBack={() => setSeeAllSection(null)}
        onMoviePress={(id) => { setSeeAllSection(null); setSelectedMovieId(id); }}
        onTvPress={(id) => { setSeeAllSection(null); setSelectedTvId(id); }}
        onCustomMoviePress={(id) => { setSeeAllSection(null); setSelectedCustomMovieId(id); }}
      />
    );
  }

  if (showWatchlist) {
    return (
      <WatchlistScreen
        onBack={() => setShowWatchlist(false)}
        onMoviePress={(movieId) => {
          setShowWatchlist(false);
          setSelectedMovieId(movieId);
        }}
        onTvPress={(tvId) => {
          setShowWatchlist(false);
          setSelectedTvId(tvId);
        }}
      />
    );
  }

  if (showWatchHistory) {
    return (
      <WatchHistoryScreen
        onBack={() => setShowWatchHistory(false)}
        onMoviePress={(id) => { setShowWatchHistory(false); setSelectedMovieId(id); }}
        onTvPress={(id) => { setShowWatchHistory(false); setSelectedTvId(id); }}
        onCustomContentPress={(id) => { setShowWatchHistory(false); setSelectedCustomMovieId(id); }}
      />
    );
  }

  if (showSettings) {
    return (
      <SettingsScreen
        onBack={() => setShowSettings(false)}
        onAccountDetailsPress={() => setShowAccountDetails(true)}
        onLogout={async () => {
          await signOut();
          setShowSettings(false);
        }}
      />
    );
  }

  if (showSecurity) {
    return <SecurityScreen onBack={() => setShowSecurity(false)} />;
  }

  if (showAccountDetails) {
    return (
      <AccountDetailsScreen
        onBack={() => setShowAccountDetails(false)}
        onSecurityPress={() => setShowSecurity(true)}
      />
    );
  }

  if (showEarnPoints) {
    return (
      <EarnPointsScreen
        onClose={() => setShowEarnPoints(false)}
        onRedeemPress={() => setShowRedeemPoints(true)}
      />
    );
  }

  if (showRedeemPoints) {
    return <RedeemPointsScreen onBack={() => setShowRedeemPoints(false)} />;
  }

  if (showPremium) {
    return <PremiumScreen onClose={() => setShowPremium(false)} />;
  }

  if (showHelpSupport) {
    return <HelpSupportScreen onBack={() => setShowHelpSupport(false)} />;
  }

  if (showShuffle) {
    return (
      <ShuffleLoadingScreen
        onClose={() => setShowShuffle(false)}
        onMovieSelect={(movieId) => {
          setShowShuffle(false);
          setSelectedMovieId(movieId);
        }}
        onTvSelect={(tvId) => {
          setShowShuffle(false);
          setSelectedTvId(tvId);
        }}
      />
    );
  }

  if (selectedActor) {
    return (
      <ActorDetailScreen
        actor={selectedActor}
        onBack={() => setSelectedActor(null)}
        onMoviePress={(movieId) => {
          setSelectedActor(null);
          setSelectedMovieId(movieId);
        }}
        onTvPress={(tvId) => {
          setSelectedActor(null);
          setSelectedTvId(tvId);
        }}
      />
    );
  }

  if (selectedMovieId) {
    return (
      <MovieDetailsScreen
        movieId={selectedMovieId}
        onBack={() => setSelectedMovieId(null)}
        onActorPress={(actorId) => {
          setSelectedMovieId(null);
          setSelectedActor({ id: actorId });
        }}
        onMoviePress={(movieId) => setSelectedMovieId(movieId)}
      />
    );
  }

  if (selectedTvId) {
    return (
      <TvDetailsScreen
        tvId={selectedTvId}
        onBack={() => setSelectedTvId(null)}
        onActorPress={(actorId) => {
          setSelectedTvId(null);
          setSelectedActor({ id: actorId });
        }}
      />
    );

  }

  if (selectedCustomMovieId) {
    return (
      <CustomMovieDetailsScreen
        movieId={selectedCustomMovieId}
        onBack={() => setSelectedCustomMovieId(null)}
      />
    );
  }

  if (playingDownload) {
    // Convert DownloadItem to StreamSource
    const source = {
      name: playingDownload.quality,
      id: playingDownload.id,
      quality: playingDownload.quality,
      url: playingDownload.uri,
      type: 'mp4',
      resolution: parseInt(playingDownload.quality.replace('p', '')) || 720,
      size: playingDownload.size,
    };

    const localSubtitles: Caption[] = [];
    if (playingDownload.subtitleUri) {
      localSubtitles.push({
        url: playingDownload.subtitleUri,
        lan: 'en',
        lanName: 'English',
      });
    }

    return (
      <View style={StyleSheet.absoluteFillObject}>
        <ShowfimPlayer
          sources={[source]}
          subtitles={localSubtitles}
          title={playingDownload.title}
          contentId={playingDownload.contentId}
          poster={playingDownload.posterUrl}
          autoPlay={true}
          onClose={() => setPlayingDownload(null)}
        />
      </View>
    );
  }

  return (
    <View style={styles.appContainer}>
      {activeTab === 'home' && (
        <HomeScreen
          onMoviePress={(movieId) => setSelectedMovieId(movieId)}
          onTvPress={(tvId) => setSelectedTvId(tvId)}
          onCustomMoviePress={(customId) => setSelectedCustomMovieId(customId)}
          onNotificationPress={() => { setShowNotifications(true); setUnreadNotifCount(0); }}
          onSeeAll={(section, title, items) => { setSeeAllSection({ section: section as SeeAllSection, title }); setSeeAllItems(items); }}
          unreadNotificationCount={unreadNotifCount}
        />
      )}
      {activeTab === 'search' && (
        <SearchScreen
          onMoviePress={(movieId) => setSelectedMovieId(movieId)}
          onTvPress={(tvId) => setSelectedTvId(tvId)}
          onActorPress={(actorId) => setSelectedActor({ id: actorId })}
          onCustomMoviePress={(customId) => setSelectedCustomMovieId(customId)}
        />
      )}
      {activeTab === 'downloads' && (
        <DownloadsScreen
          onPlay={(item) => setPlayingDownload(item)}
        />
      )}
      {activeTab === 'profile' && (
        <ProfileScreen
          onWatchlistPress={() => setShowWatchlist(true)}
          onWatchHistoryPress={() => setShowWatchHistory(true)}
          onSettingsPress={() => setShowSettings(true)}
          onAccountDetailsPress={() => setShowAccountDetails(true)}
          onEarnPointsPress={() => setShowEarnPoints(true)}
          onRedeemPoints={() => setShowRedeemPoints(true)}
          onPremiumPress={() => setShowPremium(true)}
          onHelpSupportPress={() => setShowHelpSupport(true)}
          onSignInPress={() => {
            setAuthMode('signin');
            setShowAuth(true);
          }}
          onSignUpPress={() => {
            setAuthMode('signup');
            setShowAuth(true);
          }}
        />
      )}

      <BottomNavigation
        activeTab={activeTab}
        onTabPress={setActiveTab}
        onShufflePress={() => setShowShuffle(true)}
      />
    </View>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1121',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appContainer: {
    flex: 1,
    backgroundColor: '#1a1121',
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: 'white',
  },
});




import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { getTrendingMovies, getTrendingTV } from './tmdb';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const PREDEFINED_MESSAGES = [
  "🍿 Grab your popcorn! '{title}' is trending right now!",
  "Don't know what to watch? Check out '{title}'!",
  "New recommendation for you: '{title}' is highly rated!",
  "Unwind with '{title}', currently trending!",
  "🎬 Movie night idea: How about '{title}'?",
  "📺 Your next binge-watch: '{title}'!",
  "We thought you might like '{title}'. Start watching now!"
];

export async function registerForPushNotificationsAsync() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#9727e7',
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.log('Failed to get push token for push notification!');
      return false;
    }
    return true;
  } else {
    console.log('Must use physical device for Push Notifications');
    return false;
  }
}

export async function scheduleRecommendationNotifications() {
  // Clear existing scheduled notifications to avoid duplicates
  await Notifications.cancelAllScheduledNotificationsAsync();
  // Clear already delivered notifications so old buggy ones disappear from the tray
  await Notifications.dismissAllNotificationsAsync();

  try {
    const [movies, tv] = await Promise.all([
      getTrendingMovies('week'),
      getTrendingTV('week')
    ]);

    const combined = [
      ...movies.map(m => ({ ...m, media_type: 'movie' })), 
      ...tv.map(t => ({ ...t, media_type: 'tv' }))
    ];
    
    // Pick 8 random items (covers 24 hours at 1 per 3 hours)
    const shuffled = combined.sort(() => 0.5 - Math.random());
    const selected = shuffled.slice(0, 8);

    // Schedule them every 3 hours
    for (let i = 0; i < selected.length; i++) {
      const item = selected[i];
      const title = item.media_type === 'movie' ? (item as any).title : (item as any).name;
      const messageTemplate = PREDEFINED_MESSAGES[Math.floor(Math.random() * PREDEFINED_MESSAGES.length)];
      const body = messageTemplate.replace('{title}', title);

      const secondsFromNow = (i + 1) * 3 * 60 * 60; // (i + 1) * 3 hours in seconds

      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Showfim Recommendations 🍿",
          body,
          data: {
            actionId: item.id,
            actionKind: item.media_type,
            posterPath: item.poster_path,
            title,
            description: body,
          },
        },
        trigger: {
          type: 'timeInterval',
          seconds: secondsFromNow,
          repeats: false,
          channelId: 'default',
        } as any,
      });
    }
    console.log("Successfully scheduled 8 recommendation notifications spaced every 3 hours.");
  } catch (error) {
    console.error("Failed to schedule notifications:", error);
  }
}

export async function scheduleTestNotification() {
    try {
        const movies = await getTrendingMovies('week');
        if (movies.length > 0) {
            const item = movies[Math.floor(Math.random() * movies.length)];
            const messageTemplate = PREDEFINED_MESSAGES[Math.floor(Math.random() * PREDEFINED_MESSAGES.length)];
            const body = messageTemplate.replace('{title}', item.title);

            await Notifications.scheduleNotificationAsync({
                content: {
                  title: "Showfim Recommendations 🍿",
                  body,
                  data: {
                    actionId: item.id,
                    actionKind: 'movie',
                    posterPath: item.poster_path,
                    title: item.title,
                    description: body,
                  },
                },
                trigger: { seconds: 5 } as any, // TypeScript might complain without 'as any' for simple object
            });
            console.log("Test notification scheduled for 5 seconds from now.");
        }
    } catch (e) {
        console.error("Failed to schedule test notification", e);
    }
}

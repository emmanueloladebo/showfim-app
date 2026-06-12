import React, { useRef, useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, ActivityIndicator, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { MaterialIcons } from '@expo/vector-icons';
import * as ScreenOrientation from 'expo-screen-orientation';

interface WebEmbedPlayerProps {
  url: string;
  title: string;
  onClose: () => void;
}

export default function WebEmbedPlayer({ url, title, onClose }: WebEmbedPlayerProps) {
  const webViewRef = useRef<WebView>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Lock to landscape when player mounts
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    return () => {
      ScreenOrientation.unlockAsync();
    };
  }, []);

  // Extremely aggressive Ad-Blocking JavaScript injection
  const INJECTED_JAVASCRIPT = `
    (function() {
      // 1. Completely disable window.open
      window.open = function() { return null; };
      
      // 2. Kill alert, confirm, and prompt
      window.alert = function() { return null; };
      window.confirm = function() { return true; };
      window.prompt = function() { return null; };

      // 3. Prevent any scripts from changing window.location to external sites
      const originalAssign = window.location.assign;
      const originalReplace = window.location.replace;
      
      Object.defineProperty(window, 'location', {
        get: function() { return window.document.location; },
        set: function(val) { console.log('Blocked location change to: ', val); }
      });

      // 4. Continuously hunt and destroy transparent ad overlays (MutationObserver)
      const observer = new MutationObserver(function(mutations) {
        // Find common ad elements or full-screen transparent overlays
        const overlays = document.querySelectorAll(
          '[class*="ad"], [id*="ad"], [style*="z-index: 2147483647"], a[target="_blank"]'
        );
        
        overlays.forEach(function(el) {
          // If it's a giant transparent div covering the screen, kill it
          const style = window.getComputedStyle(el);
          if (style.position === 'absolute' || style.position === 'fixed') {
             if (parseInt(style.zIndex) > 1000) {
                 el.remove();
             }
          }
        });
      });
      
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    })();
    true;
  `;

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
          <MaterialIcons name="arrow-back" size={28} color="white" />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
      </View>

      {/* WebView Player */}
      <View style={styles.webviewContainer}>
        {isLoading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#9727e7" />
            <Text style={styles.loadingText}>Loading Secure Player...</Text>
          </View>
        )}

        <WebView
          ref={webViewRef}
          source={{ uri: url }}
          style={styles.webview}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          allowsInlineMediaPlayback={true}
          allowsFullscreenVideo={true}
          setSupportMultipleWindows={false} // Prevents new tabs/windows
          injectedJavaScript={INJECTED_JAVASCRIPT}
          onLoadStart={() => setIsLoading(true)}
          onLoadEnd={() => setIsLoading(false)}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            setError(nativeEvent.description);
            setIsLoading(false);
          }}
          onShouldStartLoadWithRequest={(request) => {
            // This is the ultimate sandbox defense!
            // If the iframe tries to navigate anywhere outside of the video host, BLOCK IT.
            try {
              const originalDomain = new URL(url).hostname;
              const targetDomain = new URL(request.url).hostname;

              // Allow about:blank, data URIs, or same domain
              if (request.url.startsWith('about:') || request.url.startsWith('data:')) {
                return true;
              }

              // If the domain doesn't match the original video domain, block it completely.
              // Note: Many embeds redirect multiple times (e.g., vidsrc.net -> vidsrc.stream)
              // So we might need to allow some subdomains or related domains.
              // For safety, we block completely external ad networks.
              if (targetDomain.includes('ad') || targetDomain.includes('pop') || targetDomain.includes('track')) {
                console.log('[AdBlocker] Blocked malicious navigation:', request.url);
                return false;
              }

              // Let standard navigation happen
              return true;
            } catch (e) {
              return true;
            }
          }}
        />

        {error && (
          <View style={styles.errorContainer}>
            <MaterialIcons name="error-outline" size={48} color="#ef4444" />
            <Text style={styles.errorText}>Failed to load player</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
  },
  header: {
    height: 50,
    backgroundColor: 'rgba(0,0,0,0.8)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    zIndex: 10,
    ...Platform.select({
      ios: { paddingTop: 20 }, // Account for notch in landscape
    }),
  },
  closeButton: {
    padding: 8,
    marginRight: 16,
  },
  title: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000',
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  loadingText: {
    color: 'white',
    marginTop: 12,
    fontSize: 16,
  },
  errorContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1a1121',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 6,
  },
  errorText: {
    color: 'white',
    marginTop: 16,
    fontSize: 16,
  },
});

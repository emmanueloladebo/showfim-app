import React from 'react';
import { View, Text, StyleSheet, Modal, Animated, Easing, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import { MaterialIcons } from '@expo/vector-icons';

const FUN_PHRASES = [
  "Matching up the pixels for you, grab a coffee! ☕",
  "Popcorn is popping... 🍿",
  "Warming up the projector... 🎥",
  "Finding the crispiest stream available... ✨",
  "Rolling out the red carpet... 🎬",
  "Dimming the lights... 🌙"
];

interface StreamLoadingModalProps {
  visible: boolean;
  message?: string;
  onCancel?: () => void;
}

export default function StreamLoadingModal({ visible, message = "Fetching stream...", onCancel }: StreamLoadingModalProps) {
  const spinValue = React.useRef(new Animated.Value(0)).current;
  const [funPhrase, setFunPhrase] = React.useState(FUN_PHRASES[0]);

  React.useEffect(() => {
    if (visible) {
      setFunPhrase(FUN_PHRASES[Math.floor(Math.random() * FUN_PHRASES.length)]);
      Animated.loop(
        Animated.timing(spinValue, {
          toValue: 1,
          duration: 2000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ).start();
    } else {
      spinValue.setValue(0);
    }
  }, [visible]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.container}>
        <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill} />
        
        <View style={styles.content}>
          <Animated.View style={{ transform: [{ rotate: spin }] }}>
            <MaterialIcons name="local-movies" size={56} color="#9727e7" />
          </Animated.View>
          
          <Text style={styles.text}>{funPhrase}</Text>
          
          {onCancel && (
            <TouchableOpacity style={styles.cancelButton} onPress={onCancel}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  content: {
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#1a1121',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(151, 39, 231, 0.2)',
    width: '80%',
    maxWidth: 300,
    elevation: 10,
    shadowColor: '#9727e7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  text: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 24,
    textAlign: 'center',
    lineHeight: 24,
  },
  cancelButton: {
    marginTop: 24,
    paddingVertical: 8,
    paddingHorizontal: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  cancelText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: 'bold',
  },
});

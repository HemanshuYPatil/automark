import * as Font from 'expo-font';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync();

export function useLoadFonts() {
  const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        await Font.loadAsync({
          'IBM-Bold': require('../assets/fonts/IBMPlexSerif-Bold.ttf'),
          'IBM-SemiBold': require('../assets/fonts/IBMPlexSerif-SemiBold.ttf'),
          'IBM-Medium': require('../assets/fonts/IBMPlexSerif-Medium.ttf'),
          'IBM-Regular': require('../assets/fonts/IBMPlexSerif-Regular.ttf'),
        });
        setFontsLoaded(true);
        await SplashScreen.hideAsync();
      } catch (err) {
        console.warn('Error loading fonts', err);
      }
    }
    load();
  }, []);

  return fontsLoaded;
}

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';

// Store
import { store, persistor } from '@/store';

// Providers
import { ThemeProvider } from '@/hooks/useTheme';
import { WebSocketProvider } from '@/services/websocket';

// Navigation
import RootNavigator from '@/navigation/RootNavigator';

// Components
import { FullScreenLoader } from '@/components/base';

// Error Boundary
import ErrorBoundary from '@/components/ErrorBoundary';

export default function App() {
  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <Provider store={store}>
          <PersistGate loading={<FullScreenLoader text="Loading..." />} persistor={persistor}>
            <ThemeProvider>
              <WebSocketProvider autoConnect={true} reconnectOnForeground={true}>
                <ErrorBoundary>
                  <RootNavigator />
                  <StatusBar style="auto" />
                </ErrorBoundary>
              </WebSocketProvider>
            </ThemeProvider>
          </PersistGate>
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
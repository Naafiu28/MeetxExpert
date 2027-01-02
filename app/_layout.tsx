import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';
import AuthProvider2 from './lib/AuthProvider';
import { NotificationProvider } from './lib/NotificationProvider';
import { LanguageProvider } from './lib/LanguageContext';
import { ThemeProvider, useAppTheme } from './lib/ThemeContext';

export const ThemeCtx = React.createContext({ dark: false, toggle: () => {} });

function RootNavigator() {
  const { isDarkMode, toggleTheme } = useAppTheme();

  return (
    <ThemeCtx.Provider value={{ dark: isDarkMode, toggle: toggleTheme }}>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={isDarkMode ? '#121212' : '#ffffff'}
      />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(drawer)" />
        <Stack.Screen name="ai-chat" />
        <Stack.Screen name="CreateEvent" options={{ headerShown: true, title: 'Create Event' }} />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="report" />
        <Stack.Screen name="verificationExpert" />
        <Stack.Screen name="admin-requests" />
        <Stack.Screen name="admin-complain" />
        <Stack.Screen name="event/[id]" />
        <Stack.Screen name="payment/index" />
        <Stack.Screen name="reviews/[id]" />
      </Stack>
    </ThemeCtx.Provider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider2>
      <NotificationProvider>
        <LanguageProvider>
          <ThemeProvider>
            <RootNavigator />
          </ThemeProvider>
        </LanguageProvider>
      </NotificationProvider>
    </AuthProvider2>
  );
}

import React, { useEffect } from 'react';
import { router, Stack } from 'expo-router';
import { useAuth } from '../lib/AuthProvider';

export default function AuthLayout() {
  const { session, loading, onboarded } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (session) {
      if (!onboarded) {
        router.replace('/(auth)/onBoarding');
      } else {
        router.replace('/(drawer)/(tabs)/home');
      }
    }
  }, [loading, session, onboarded]);

  if (loading) return null;

  return <Stack screenOptions={{ headerShown: false }} />;
}

import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from './lib/AuthProvider';

export default function Index() {
  const { session, loading, onboarded } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator size="large" color="#2196F3" />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (!onboarded) {
    return <Redirect href="/(auth)/onBoarding" />;
  }

  return <Redirect href="/(drawer)/(tabs)/home" />;
}

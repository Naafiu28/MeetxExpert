import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { DrawerContentScrollView, DrawerItem } from '@react-navigation/drawer';
import { List, Switch, Divider, Text, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/superbase';
import { useAppTheme } from '../lib/ThemeContext';
import { useLanguage } from '../lib/LanguageContext';

const ADMIN_EMAIL = (process.env.EXPO_PUBLIC_ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();

export default function CustomDrawerContent(props: any) {
  const { isDarkMode, toggleTheme } = useAppTheme();
  const theme = useTheme();
  const [isAdmin, setIsAdmin] = useState(false);
  const { language, toggleLanguage, t } = useLanguage();

  useEffect(() => {
    let mounted = true;
    const checkUserRole = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted || !user) {
        if (mounted) setIsAdmin(false);
        return;
      }

      if (user.email?.toLowerCase() === ADMIN_EMAIL) {
        setIsAdmin(true);
        return;
      }

      const { data: profile } = await supabase
        .from('users')
        .select('is_admin')
        .eq('id', user.id)
        .maybeSingle();

      if (mounted) {
        setIsAdmin(Boolean(profile?.is_admin));
      }
    };
    checkUserRole();
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        Alert.alert('Error', error.message);
        return;
      }
      Alert.alert(t('logoutSuccess'));
      router.replace('/(auth)/login');
    } catch (error: any) {
      Alert.alert('Error', error?.message ?? 'Failed to log out.');
    }
  };

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <View
        style={[
          styles.header,
          { backgroundColor: isDarkMode ? '#1E1E1E' : '#f4f4f4' },
        ]}
      >
        <Text variant="titleMedium" style={{ fontWeight: 'bold' }}>
          {t('settings')}
        </Text>
      </View>

      <List.Section>
        <List.Item
          title={t('darkTheme')}
          left={(p) => <List.Icon {...p} icon="theme-light-dark" />}
          right={() => <Switch value={isDarkMode} onValueChange={toggleTheme} />}
          onPress={toggleTheme}
        />
        <Divider />

        <List.Item
          title={t('language')}
          description={language === 'en' ? 'English' : 'বাংলা'}
          left={(p) => <List.Icon {...p} icon="translate" />}
          right={() => (
            <Switch value={language === 'bn'} onValueChange={toggleLanguage} color="green" />
          )}
          onPress={toggleLanguage}
        />
        <Divider />

        {isAdmin && (
          <>
            <DrawerItem
              label={t('verificationRequests')}
              icon={({ size }) => (
                <Ionicons name="shield-checkmark-outline" size={size} color="#2196F3" />
              )}
              onPress={() => router.push('/admin-requests')}
            />
            <DrawerItem
              label={t('complaints')}
              icon={({ size }) => (
                <Ionicons name="alert-circle-outline" size={size} color="#E53935" />
              )}
              onPress={() => router.push('/admin-complain')}
            />
            <Divider />
          </>
        )}

        <DrawerItem
          label={t('logout')}
          icon={({ color, size }) => (
            <Ionicons name="log-out-outline" size={size} color={color} />
          )}
          onPress={handleLogout}
        />
      </List.Section>
    </DrawerContentScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: 0, flexGrow: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 18 },
});

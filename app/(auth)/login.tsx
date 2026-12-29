import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Keyboard,
  TouchableWithoutFeedback,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Image,
} from 'react-native';
import { TextInput, Button, Paragraph } from 'react-native-paper';
import { router } from 'expo-router';
import { supabase } from '../lib/superbase';

const logo = require('../../assets/images/meetexpertlogo.png');

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      Alert.alert('Missing Fields', 'Please enter both email and password.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;

      if (data.user) {
        await supabase.from('users').upsert(
          {
            id: data.user.id,
            first_name: 'Unknown',
            last_name: 'Unknown',
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );

        const { data: profile } = await supabase
          .from('users')
          .select('has_onboarded')
          .eq('id', data.user.id)
          .maybeSingle();

        if (profile?.has_onboarded) {
          router.replace('/(drawer)/(tabs)/home');
        } else {
          router.replace('/(auth)/onBoarding');
        }
      }
    } catch (err: any) {
      const message = String(err?.message ?? 'Something went wrong. Please try again.');

      if (message.includes('Invalid login credentials')) {
        setErrorMsg('Incorrect email or password.');
        Alert.alert(
          'Login Failed',
          'The email or password you entered is incorrect. Please try again.'
        );
      } else if (message.includes('Network request failed') || message.includes('connection')) {
        setErrorMsg('Could not connect to the server.');
        Alert.alert(
          'Connection Error',
          'Could not connect to the server. Please check your internet connection.'
        );
      } else if (message.includes('Email not confirmed')) {
        setErrorMsg('Please verify your email before logging in.');
        Alert.alert(
          'Verification Needed',
          'Please check your email and verify your account before logging in.'
        );
      } else {
        setErrorMsg(message);
        Alert.alert('Error', message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#fff' }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.container}>
          <Image source={logo} style={styles.logo} resizeMode="contain" />

          <TextInput
            label="Email"
            value={email}
            onChangeText={setEmail}
            style={[styles.input, styles.shadow]}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextInput
            label="Password"
            value={password}
            onChangeText={setPassword}
            style={[styles.input, styles.shadow]}
            secureTextEntry
            autoCapitalize="none"
          />
          <Button
            mode="contained"
            onPress={handleLogin}
            loading={loading}
            disabled={loading}
            style={[styles.button, styles.shadow]}
            contentStyle={{ height: 46 }}
          >
            Log In
          </Button>
          {errorMsg && <Paragraph style={styles.error}>{errorMsg}</Paragraph>}
          <TouchableOpacity onPress={() => router.push('/(auth)/signup')} style={styles.link}>
            <Text style={styles.linkText}>Don&apos;t have an account? Sign Up</Text>
          </TouchableOpacity>
        </View>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  input: {
    width: '100%',
    marginBottom: 16,
    backgroundColor: '#d3e4f7ff',
  },
  button: {
    width: '100%',
    marginBottom: 16,
    backgroundColor: '#4195f5ff',
    borderRadius: 8,
  },
  shadow: {
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  error: {
    color: '#D32F2F',
    textAlign: 'center',
    marginBottom: 10,
  },
  link: {
    marginTop: 12,
  },
  linkText: {
    color: '#1E90FF',
    fontWeight: '600',
  },
  logo: {
    height: 110,
    width: 110,
    marginBottom: 48,
  },
});

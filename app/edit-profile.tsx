import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { TextInput, Button, ActivityIndicator, useTheme, Text, Appbar } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from './lib/supabase';
import { useAuth } from './lib/AuthProvider';

export default function EditProfileScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const theme = useTheme();

  const [loading, setLoading] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [occupation, setOccupation] = useState('');
  const [company, setCompany] = useState('');
  const [bio, setBio] = useState('');
  const [availability, setAvailability] = useState('');
  const [location, setLocation] = useState('');

  useEffect(() => {
    if (session?.user) fetchProfile();
  }, [session?.user?.id]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', session?.user?.id)
        .single();

      if (error) throw error;

      if (data) {
        setFirstName(data.first_name || '');
        setLastName(data.last_name || '');
        setOccupation(data.occupation || '');
        setCompany(data.company_name || '');
        setBio(data.bio || '');
        setAvailability(data.availability || '');
        setLocation(data.location || '');
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      Alert.alert('Error', 'Could not load profile data.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async () => {
    if (!firstName.trim() || !lastName.trim()) {
      Alert.alert('Missing Fields', 'First name and last name are required.');
      return;
    }

    try {
      setLoading(true);
      const updates = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        occupation: occupation.trim() || null,
        company_name: company.trim() || null,
        bio: bio.trim() || null,
        availability: availability.trim() || null,
        location: location.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', session?.user?.id);

      if (error) throw error;

      Alert.alert('Success', 'Profile updated successfully!', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error?.message ?? 'Could not update profile.');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !firstName) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'white' }} edges={['bottom', 'left', 'right']}>
      <Appbar.Header style={{ backgroundColor: 'white' }}>
        <Appbar.BackAction onPress={() => router.back()} />
        <Appbar.Content title="Edit Profile" />
      </Appbar.Header>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, backgroundColor: 'white' }}
      >
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.inputContainer}>
            <TextInput
              label="First Name"
              value={firstName}
              onChangeText={setFirstName}
              mode="outlined"
              style={styles.input}
            />
            <TextInput
              label="Last Name"
              value={lastName}
              onChangeText={setLastName}
              mode="outlined"
              style={styles.input}
            />
            <TextInput
              label="Occupation / Job Title"
              value={occupation}
              onChangeText={setOccupation}
              mode="outlined"
              style={styles.input}
              placeholder="e.g. Software Engineer"
            />
            <TextInput
              label="Company / Institution"
              value={company}
              onChangeText={setCompany}
              mode="outlined"
              style={styles.input}
            />
            <TextInput
              label="Location"
              value={location}
              onChangeText={setLocation}
              mode="outlined"
              style={styles.input}
              left={<TextInput.Icon icon="map-marker" />}
            />

            <View style={styles.availabilitySection}>
              <Text
                variant="titleMedium"
                style={{ fontWeight: 'bold', marginBottom: 5, color: theme.colors.primary }}
              >
                Availability
              </Text>
              <TextInput
                label="Preferred Available Time"
                value={availability}
                onChangeText={setAvailability}
                mode="outlined"
                placeholder="e.g. Mon-Fri, 9 PM - 11 PM"
                style={styles.input}
                left={<TextInput.Icon icon="clock-outline" />}
              />
              <Text style={styles.helperText}>
                Mention the time when you are usually free for consultations.
              </Text>
            </View>

            <TextInput
              label="Bio"
              value={bio}
              onChangeText={setBio}
              mode="outlined"
              multiline
              numberOfLines={4}
              style={[styles.input, { height: 100 }]}
            />
          </View>

          <Button
            mode="contained"
            onPress={handleUpdate}
            loading={loading}
            disabled={loading}
            style={styles.saveButton}
            contentStyle={{ height: 50 }}
          >
            Save Changes
          </Button>

          <Button
            mode="text"
            onPress={() => router.back()}
            style={{ marginTop: 10 }}
            disabled={loading}
          >
            Cancel
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 40 },
  inputContainer: { marginBottom: 20 },
  input: { marginBottom: 15, backgroundColor: 'white' },
  availabilitySection: {
    marginTop: 10,
    marginBottom: 15,
    padding: 15,
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  helperText: { fontSize: 12, color: 'gray', marginTop: 5, fontStyle: 'italic' },
  saveButton: { borderRadius: 30, marginTop: 10 },
});

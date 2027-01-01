import DateTimePicker from '@react-native-community/datetimepicker';
import { Picker } from '@react-native-picker/picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Image,
  Alert,
  KeyboardAvoidingView,
  Keyboard,
  TouchableWithoutFeedback,
  Platform,
} from 'react-native';
import Onboarding from 'react-native-onboarding-swiper';
import LottieView from 'lottie-react-native';
import { supabase } from '../lib/superbase';
import { useAuth } from '../lib/AuthProvid';

const uniq = (arr: string[]) => Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)));

async function uploadProfileImage(userId: string, uri: string | null): Promise<string | null> {
  if (!uri) return null;
  const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
  const normalizedExt = ext === 'png' ? 'png' : 'jpg';
  const contentType = normalizedExt === 'png' ? 'image/png' : 'image/jpeg';
  const filePath = `${userId}.${normalizedExt}`;

  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();

  const { data, error } = await supabase.storage
    .from('profiles')
    .upload(filePath, arrayBuffer, { upsert: true, contentType });

  if (error) throw error;

  const { data: pub } = supabase.storage.from('profiles').getPublicUrl(data.path);
  return pub.publicUrl ?? null;
}

async function upsertVocabAndLink(
  table: 'skills' | 'interests',
  linkTable: 'user_skills' | 'user_interests',
  userId: string,
  names: string[]
) {
  const items = uniq(names).map((name) => ({ name }));
  if (!items.length) return;
  const { data: rows, error } = await supabase
    .from(table)
    .upsert(items, { onConflict: 'name', ignoreDuplicates: true })
    .select('id,name');
  if (error) throw error;

  const linkRows = (rows || []).map((r: any) =>
    linkTable === 'user_skills'
      ? { user_id: userId, skill_id: r.id }
      : { user_id: userId, interest_id: r.id }
  );
  if (linkRows.length) {
    const { error: linkErr } = await supabase.from(linkTable).upsert(linkRows, { ignoreDuplicates: true });
    if (linkErr) throw linkErr;
  }
}

export default function OnboardingSwiper() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState<Date | null>(null);
  const [showDate, setShowDate] = useState(false);
  const [company, setCompany] = useState('');
  const [occupation, setOccupation] = useState('');
  const [bio, setBio] = useState('');
  const [isExpert, setIsExpert] = useState(false);
  const [saving, setSaving] = useState(false);

  const [skillsInput, setSkillsInput] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [interestsInput, setInterestsInput] = useState('');
  const [interests, setInterests] = useState<string[]>([]);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const { setOnboarded } = useAuth();

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'We need access to your photos to set a profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    if (!result.canceled) setImageUri(result.assets[0].uri);
  };

  const addChips = (type: 'skill' | 'interest') => {
    const src = type === 'skill' ? skillsInput : interestsInput;
    const values = uniq(src.split(','));
    if (!values.length) return;
    if (type === 'skill') {
      setSkills((prev) => uniq([...prev, ...values]));
      setSkillsInput('');
    } else {
      setInterests((prev) => uniq([...prev, ...values]));
      setInterestsInput('');
    }
  };

  const removeChip = (type: 'skill' | 'interest', value: string) => {
    if (type === 'skill') setSkills((arr) => arr.filter((x) => x !== value));
    else setInterests((arr) => arr.filter((x) => x !== value));
  };

  const skipOnboarding = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user) {
        await supabase
          .from('users')
          .update({ has_onboarded: true })
          .eq('id', session.user.id);
      }
      setOnboarded(true);
      router.replace('/(drawer)/(tabs)/home');
    } catch {
      router.replace('/(drawer)/(tabs)/home');
    }
  };

  const finish = async () => {
    if (saving) return;
    if (!firstName.trim() || !lastName.trim()) {
      Alert.alert('Name Required', 'Please enter your first and last name before finishing.');
      return;
    }

    setSaving(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        router.replace('/(auth)/login');
        return;
      }
      const userId = session.user.id;

      const profileUrl = await uploadProfileImage(userId, imageUri);

      const payload: Record<string, any> = {
        id: userId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        company_name: company.trim() || null,
        occupation: occupation.trim() || null,
        bio: bio.trim() || null,
        profile_picture_url: profileUrl,
        is_expert: isExpert,
        expert_since: isExpert ? new Date().toISOString() : null,
        has_onboarded: true,
      };
      if (dob) payload.dob = dob.toISOString().slice(0, 10);

      const { error: upErr } = await supabase.from('users').upsert(payload, { onConflict: 'id' });
      if (upErr) throw upErr;

      if (skills.length) await upsertVocabAndLink('skills', 'user_skills', userId, skills);
      if (interests.length) {
        await upsertVocabAndLink('interests', 'user_interests', userId, interests);
      }

      setOnboarded(true);
      router.replace('/(drawer)/(tabs)/home');
    } catch (e: any) {
      Alert.alert('Onboarding failed', e?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Onboarding
      showDone
      showSkip
      onSkip={skipOnboarding}
      onDone={finish}
      skipToPage={9}
      bottomBarColor="#ffffff"
      imageContainerStyles={{ paddingBottom: 0 }}
      pages={[
        {
          backgroundColor: '#ffffff',
          image: (
            <View style={{ marginTop: 120 }}>
              <LottieView
                source={require('../../assets/animation/Welcome.json')}
                autoPlay
                loop
                style={styles.lottieHero}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.centerCol}>
                  <Text style={styles.qTitle}>What is your name?</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="First name"
                    value={firstName}
                    onChangeText={setFirstName}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Last name"
                    value={lastName}
                    onChangeText={setLastName}
                  />
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#a5cca8ff',
          image: (
            <View style={{ marginTop: 80 }}>
              <LottieView
                source={require('../../assets/animation/Working People.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <Text style={styles.qTitle}>Your occupation</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Product Designer, Doctor, Engineer"
                    value={occupation}
                    onChangeText={setOccupation}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Company name"
                    value={company}
                    onChangeText={setCompany}
                  />
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#decee4ff',
          image: (
            <View style={{ marginTop: 80 }}>
              <LottieView
                source={require('../../assets/animation/Laptop.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <Text style={styles.qTitle}>Your main field</Text>
                  <Picker
                    selectedValue={occupation}
                    onValueChange={(v) => setOccupation(String(v))}
                    style={styles.picker}
                  >
                    <Picker.Item label="Select a field (optional)" value="" />
                    <Picker.Item label="Programming" value="Programming" />
                    <Picker.Item label="Design" value="Design" />
                    <Picker.Item label="Marketing" value="Marketing" />
                    <Picker.Item label="Data Analysis" value="Data Analysis" />
                    <Picker.Item label="Product" value="Product" />
                    <Picker.Item label="Research" value="Research" />
                  </Picker>
                  <Text style={styles.hint}>
                    You can type a custom occupation on the previous step.
                  </Text>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#a3bafaff',
          image: (
            <View style={{ marginTop: 80 }}>
              <LottieView
                source={require('../../assets/animation/searching for profile.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.centerCol}>
                  <Text style={styles.qTitle}>Bio (optional)</Text>
                  <TextInput
                    style={[styles.input, { height: 100, textAlignVertical: 'top' }]}
                    placeholder="Tell us a bit about yourself"
                    value={bio}
                    onChangeText={setBio}
                    multiline
                  />
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#c8d2ffff',
          image: (
            <View style={{ marginTop: 60 }}>
              <LottieView
                source={require('../../assets/animation/Design.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <Text style={styles.qTitle}>Add skills</Text>
                  <Text style={{ fontSize: 14, textAlign: 'center' }}>(comma separated)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="React, Node, UI/UX, Fitness trainer"
                    value={skillsInput}
                    onChangeText={setSkillsInput}
                    onSubmitEditing={() => addChips('skill')}
                  />
                  <TouchableOpacity style={styles.addBtn} onPress={() => addChips('skill')}>
                    <Text style={styles.addBtnText}>Add</Text>
                  </TouchableOpacity>
                  <View style={styles.pillsWrap}>
                    {skills.map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={styles.pill}
                        onPress={() => removeChip('skill', s)}
                      >
                        <Text>{s} ✕</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#ffe9e9ff',
          image: (
            <View style={{ marginTop: 60 }}>
              <LottieView
                source={require('../../assets/animation/Teamwork productivy.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <Text style={styles.qTitle}>Interested fields</Text>
                  <Text style={{ fontSize: 14, textAlign: 'center' }}>(comma separated)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="FinTech, Health, Education"
                    value={interestsInput}
                    onChangeText={setInterestsInput}
                    onSubmitEditing={() => addChips('interest')}
                  />
                  <TouchableOpacity style={styles.addBtn2} onPress={() => addChips('interest')}>
                    <Text style={styles.addBtnText}>Add</Text>
                  </TouchableOpacity>
                  <View style={styles.pillsWrap}>
                    {interests.map((s) => (
                      <TouchableOpacity
                        key={s}
                        style={styles.pill}
                        onPress={() => removeChip('interest', s)}
                      >
                        <Text>{s} ✕</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#fff',
          title: 'Birthday',
          image: (
            <View style={{ marginTop: 60 }}>
              <LottieView
                source={require('../../assets/animation/Confetti.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <TouchableOpacity onPress={() => setShowDate(true)}>
                    <Text style={styles.dateBtn}>Pick your birthdate</Text>
                  </TouchableOpacity>
                  {showDate && (
                    <DateTimePicker
                      style={{ alignSelf: 'center' }}
                      value={dob || new Date('2000-01-01')}
                      mode="date"
                      display="default"
                      maximumDate={new Date()}
                      onChange={(_event, selectedDate) => {
                        setShowDate(false);
                        if (selectedDate) setDob(selectedDate);
                      }}
                    />
                  )}
                  <Text style={styles.hint}>Selected: {dob ? dob.toDateString() : '—'}</Text>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#f8d7f6ff',
          image: (
            <View style={{ marginTop: 60 }}>
              <LottieView
                source={require('../../assets/animation/Image Not Preview.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={[styles.stepCol, { alignItems: 'center' }]}>
                  {imageUri ? <Image source={{ uri: imageUri }} style={styles.avatar} /> : null}
                  <TouchableOpacity onPress={pickImage}>
                    <Text style={styles.dateBtn}>Choose image</Text>
                  </TouchableOpacity>
                  <Text style={styles.hint}>Tap to pick from gallery</Text>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#ccfcccff',
          image: (
            <View style={{ marginTop: 80 }}>
              <LottieView
                source={require('../../assets/animation/Question.json')}
                autoPlay
                loop
                style={styles.lottieSmall}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <Text style={styles.qTitle}>Are you an expert?</Text>
                  <View style={styles.radioGroup}>
                    <TouchableOpacity onPress={() => setIsExpert(true)}>
                      <Text style={isExpert ? styles.radioSelected : styles.radio}>● Yes</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setIsExpert(false)}>
                      <Text style={!isExpert ? styles.radioSelected : styles.radio}>● No</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.hint}>You can switch this later in Profile.</Text>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
        {
          backgroundColor: '#ffffff',
          image: (
            <View style={{ marginTop: 60 }}>
              <LottieView
                source={require('../../assets/animation/Loading 40 _ Paperplane.json')}
                autoPlay
                loop
                style={styles.lottieMed}
              />
            </View>
          ),
          subtitle: (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={styles.stepCol}>
                  <Text style={styles.qTitle}>Review &amp; Finish</Text>
                  <Text style={styles.review}>
                    Name: {firstName} {lastName}
                  </Text>
                  <Text style={styles.review}>Occupation: {occupation || '—'}</Text>
                  <Text style={styles.review}>Company: {company || '—'}</Text>
                  <Text style={styles.review}>Expert: {isExpert ? 'Yes' : 'No'}</Text>
                  <TouchableOpacity
                    style={[styles.finishbutton, saving && { opacity: 0.6 }]}
                    onPress={finish}
                    disabled={saving}
                  >
                    <Text style={styles.addBtnText}>
                      {saving ? 'Saving...' : 'Finish onboarding'}
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.hintSmall}>You can always edit these later.</Text>
                </View>
              </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
          ),
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  centerCol: { width: 320, gap: 10, marginTop: 12 },
  stepCol: { width: 320, gap: 10, marginTop: 8 },
  qTitle: { fontSize: 24, fontWeight: '700', textAlign: 'center', color: '#1F2937' },
  input: {
    borderWidth: 1,
    borderColor: '#66b3fa',
    padding: 10,
    borderRadius: 8,
    width: '100%',
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  radioGroup: {
    flexDirection: 'row',
    gap: 24,
    marginTop: 10,
    alignSelf: 'center',
  },
  radio: { fontSize: 18, color: '#555' },
  radioSelected: { fontSize: 18, color: '#007BFF', fontWeight: 'bold' },
  picker: { width: '100%', backgroundColor: '#ffffff9a', borderRadius: 8 },
  dateBtn: { fontSize: 18, color: '#007BFF', marginVertical: 10, textAlign: 'center', fontWeight: '600' },
  hint: { fontSize: 12, color: '#555', fontWeight: '600', marginTop: 4, textAlign: 'center' },
  hintSmall: { fontSize: 11, color: '#888', marginTop: 8, alignSelf: 'center' },
  pillsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%', justifyContent: 'center' },
  pill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#fff',
  },
  addBtn: {
    backgroundColor: '#7a6bffff',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    elevation: 2,
    height: 40,
    width: 100,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  addBtn2: {
    backgroundColor: '#ff3737ff',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    elevation: 2,
    height: 40,
    width: 100,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  finishbutton: {
    backgroundColor: '#111',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    elevation: 2,
    height: 42,
    width: 180,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 12,
  },
  addBtnText: { fontWeight: 'bold', color: '#ffffff' },
  avatar: { width: 100, height: 100, borderRadius: 50, marginVertical: 10 },
  review: { fontSize: 14, marginTop: 4, color: '#333' },
  lottieHero: { height: 220, width: 280 },
  lottieMed: { height: 240, width: 260 },
  lottieSmall: { height: 200, width: 220 },
});

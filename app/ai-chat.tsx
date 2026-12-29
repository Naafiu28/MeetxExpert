import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  StatusBar,
  ListRenderItem,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '';
const MODEL_NAME = 'gemini-2.5-flash';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: { text: string }[];
}

export default function AIChatScreen() {
  const router = useRouter();
  const [input, setInput] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      sender: 'ai',
      text: 'Hello! Share your career or learning question with me, and I will help guide you.',
    },
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const flatListRef = useRef<FlatList<Message>>(null);

  const getHistoryForGemini = (currentMessages: Message[]): GeminiContent[] =>
    currentMessages.map((msg) => ({
      role: msg.sender === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }],
    }));

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const userMsg: Message = { id: Date.now().toString(), sender: 'user', text: trimmed };
    const newMessages = [...messages, userMsg];

    setMessages(newMessages);
    setInput('');
    setIsLoading(true);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);

    if (!GEMINI_API_KEY) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'ai',
          text: 'Gemini API key is not configured. Copy .env.example to .env and set EXPO_PUBLIC_GEMINI_API_KEY to enable Meet AI.',
        },
      ]);
      setIsLoading(false);
      return;
    }

    try {
      const apiHistory = getHistoryForGemini(newMessages.slice(1));

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: {
              parts: {
                text: [
                  'You are Meet AI, a helpful career mentoring assistant inside the Meet Expert app.',
                  '1. Provide clear, structured, practical career guidance using readable formatting.',
                  '2. If the user asks for code or technical study advice, explain the concepts clearly.',
                  '3. Be friendly, empathetic, and professional.',
                  '4. Focus on career development, skills, interviews, and mentorship; politely redirect off-topic requests back to career guidance.',
                ].join('\n'),
              },
            },
            contents: apiHistory,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2048,
            },
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || data?.error) {
        throw new Error(data?.error?.message || `HTTP ${response.status}`);
      }

      const aiResponseText =
        data?.candidates?.[0]?.content?.parts?.[0]?.text || 'I could not generate a response.';

      setMessages((prev) => [
        ...prev,
        { id: (Date.now() + 1).toString(), sender: 'ai', text: aiResponseText },
      ]);
    } catch (error: any) {
      const message = String(error?.message ?? 'Something went wrong.');
      const friendly =
        message.includes('not found') || message.includes('404')
          ? `Model '${MODEL_NAME}' was not found. Check your Gemini API key access in Google AI Studio.`
          : `Error: ${message}`;

      setMessages((prev) => [
        ...prev,
        { id: (Date.now() + 1).toString(), sender: 'ai', text: friendly },
      ]);
    } finally {
      setIsLoading(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const renderItem: ListRenderItem<Message> = ({ item }) => {
    const isUser = item.sender === 'user';
    return (
      <View style={[styles.messageRow, isUser ? styles.rowReverse : styles.rowStart]}>
        <View style={[styles.avatar, isUser ? styles.userAvatar : styles.botAvatar]}>
          {isUser ? (
            <Ionicons name="person" size={18} color="#FFF" />
          ) : (
            <MaterialCommunityIcons name="robot" size={18} color="#FFF" />
          )}
        </View>
        <View style={[styles.bubble, isUser ? styles.userBubble : styles.botBubble]}>
          <Text style={[styles.messageText, isUser ? styles.textWhite : styles.textDark]}>
            {item.text}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerIconContainer}>
          <MaterialCommunityIcons name="robot-excited" size={22} color="#FFF" />
        </View>
        <View>
          <Text style={styles.headerTitle}>Meet AI</Text>
          <Text style={styles.headerSubtitle}>Career Assistant • Powered by Gemini</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.chatList}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={
            isLoading ? (
              <View style={{ padding: 10, marginLeft: 40 }}>
                <Text style={{ color: '#666', fontSize: 12, fontStyle: 'italic' }}>
                  Meet AI is thinking...
                </Text>
                <ActivityIndicator
                  size="small"
                  color="#0f9d58"
                  style={{ marginTop: 5, alignSelf: 'flex-start' }}
                />
              </View>
            ) : null
          }
        />

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Ask about careers, skills, or interviews..."
            placeholderTextColor="#888"
            multiline
            editable={!isLoading}
          />
          <TouchableOpacity
            onPress={handleSend}
            disabled={!input.trim() || isLoading}
            style={[
              styles.sendButton,
              (!input.trim() || isLoading) && styles.sendButtonDisabled,
            ]}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Ionicons name="send" size={20} color="#FFF" />
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.disclaimer}>AI can make mistakes. Verify important information.</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  keyboardView: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    elevation: 2,
  },
  backBtn: { padding: 4, marginRight: 6 },
  headerIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0f9d58',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
  headerSubtitle: { fontSize: 12, color: '#6B7280' },
  chatList: { padding: 16, paddingBottom: 20 },
  messageRow: { flexDirection: 'row', marginBottom: 16, alignItems: 'flex-end', maxWidth: '100%' },
  rowReverse: { flexDirection: 'row-reverse' },
  rowStart: { flexDirection: 'row' },
  avatar: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  userAvatar: { backgroundColor: '#374151', marginLeft: 8 },
  botAvatar: { backgroundColor: '#0f9d58', marginRight: 8 },
  bubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, maxWidth: '75%' },
  userBubble: { backgroundColor: '#1F2937', borderTopRightRadius: 4 },
  botBubble: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderTopLeftRadius: 4,
  },
  messageText: { fontSize: 15, lineHeight: 22 },
  textWhite: { color: '#FFF' },
  textDark: { color: '#1F2937' },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  input: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 15,
    color: '#1F2937',
    marginRight: 10,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0f9d58',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: { backgroundColor: '#CBD5E1' },
  disclaimer: {
    textAlign: 'center',
    fontSize: 10,
    color: '#9CA3AF',
    paddingBottom: 8,
    backgroundColor: '#FFF',
  },
});

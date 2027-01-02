import React, { useCallback, useEffect, useRef, useState, useLayoutEffect } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Card,
  Avatar,
  ActivityIndicator,
  Searchbar,
  Button,
  FAB,
  IconButton,
  useTheme,
  Badge,
} from 'react-native-paper';
import { useNavigation, DrawerActions } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { supabase } from '../../lib/supabase';
import WalletChip from '../../../component/Walletchip';
import { useAuth } from '../../lib/AuthProvider';
import { useNotifications } from '../../lib/NotificationProvider';
import { useLanguage } from '../../lib/LanguageContext';

export type UserListItem = {
  id: string;
  first_name: string;
  last_name: string;
  profile_picture_url: string | null;
  occupation: string | null;
  is_expert: boolean;
  rating?: number | null;
  rank?: string | null;
};

export type EventItem = {
  id: string;
  creator_id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_at: string;
  end_at: string | null;
  cover_url: string | null;
  created_at: string;
};

const PAGE_SIZE = 20;

export default function HomeScreen() {
  const navigation = useNavigation();
  const { session } = useAuth();
  const theme = useTheme();
  const { t } = useLanguage();
  const { unreadCount } = useNotifications();

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const [items, setItems] = useState<UserListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [myAvatar, setMyAvatar] = useState<string | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState<boolean>(false);
  const eventsLoadingRef = useRef<boolean>(false);
  const [eventsPage, setEventsPage] = useState<number>(0);
  const [eventsHasMore, setEventsHasMore] = useState<boolean>(true);

  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    supabase
      .from('users')
      .select('profile_picture_url')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.profile_picture_url) {
          setMyAvatar(data.profile_picture_url);
        }
      });
  }, [session?.user?.id]);

  const fetchExperts = useCallback(
    async (searchText: string) => {
      try {
        setLoading(true);
        let q = supabase
          .from('users')
          .select('id, first_name, last_name, profile_picture_url, occupation, is_expert, rating, rank')
          .eq('is_expert', true)
          .order('created_at', { ascending: false })
          .limit(10);

        const trimmed = searchText.trim();
        if (trimmed.length > 0) {
          q = q.or(`first_name.ilike.%${trimmed}%,last_name.ilike.%${trimmed}%,occupation.ilike.%${trimmed}%`);
        }

        const { data, error } = await q;
        if (error) throw error;
        setItems((data ?? []) as UserListItem[]);
      } catch (e) {
        console.warn('fetch experts error', e);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const fetchEventsPage = useCallback(
    async (pageIndex: number, searchText: string, replace = false) => {
      if (eventsLoadingRef.current && !replace) return;
      try {
        eventsLoadingRef.current = true;
        setEventsLoading(true);

        const from = pageIndex * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        let q = supabase
          .from('events')
          .select('*', { count: 'exact' })
          .order('start_at', { ascending: true })
          .range(from, to);

        const trimmed = searchText.trim();
        if (trimmed.length > 0) {
          q = q.or(`title.ilike.%${trimmed}%,location.ilike.%${trimmed}%`);
        }

        const { data, error } = await q;
        if (error) throw error;

        const rows = (data ?? []) as EventItem[];
        setEventsHasMore(rows.length === PAGE_SIZE);
        setEventsPage(pageIndex);
        setEvents((prev) => (replace ? rows : [...prev, ...rows]));
      } catch (e) {
        console.warn('fetch events error', e);
      } finally {
        eventsLoadingRef.current = false;
        setEventsLoading(false);
      }
    },
    []
  );

  // Debounced search & initial load
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchExperts(query);
      fetchEventsPage(0, query, true);
    }, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [query, fetchExperts, fetchEventsPage]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchExperts(query), fetchEventsPage(0, query, true)]);
    setRefreshing(false);
  }, [query, fetchExperts, fetchEventsPage]);

  const onEndReached = useCallback(() => {
    if (eventsLoadingRef.current || !eventsHasMore) return;
    fetchEventsPage(eventsPage + 1, query, false);
  }, [eventsHasMore, eventsPage, query, fetchEventsPage]);

  const renderExpertItem = useCallback(
    ({ item }: { item: UserListItem }) => {
      const name = `${item.first_name} ${item.last_name}`.trim() || 'Expert';
      const avatar = item.profile_picture_url || 'https://via.placeholder.com/150';
      const ratingText = item.rating ? item.rating.toFixed(1) : '4.5';
      const rankText = item.rank || 'Gold';

      return (
        <TouchableOpacity
          onPress={() =>
            router.push({ pathname: '/(drawer)/(tabs)/user/[id]', params: { id: item.id } })
          }
          style={{ marginRight: 15 }}
        >
          <Card style={styles.cardHorizontal}>
            <View style={styles.cardContent}>
              <Avatar.Image size={80} source={{ uri: avatar }} style={{ marginBottom: 10 }} />
              <Text style={styles.expertName} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.expertRole} numberOfLines={1}>
                {item.occupation || 'Expert'}
              </Text>
            </View>
            <View style={styles.cardFooter}>
              <View style={styles.footerItem}>
                <Avatar.Icon
                  size={20}
                  icon="star"
                  color="orange"
                  style={{ backgroundColor: 'transparent' }}
                />
                <Text style={styles.footerText}>{ratingText}</Text>
              </View>
              <View style={styles.footerItem}>
                <Avatar.Icon
                  size={20}
                  icon="trophy"
                  color="#DAA520"
                  style={{ backgroundColor: 'transparent' }}
                />
                <Text style={[styles.footerText, { color: '#555' }]}>{rankText}</Text>
              </View>
            </View>
          </Card>
        </TouchableOpacity>
      );
    },
    []
  );

  const renderEventItem = useCallback(
    ({ item, index }: { item: EventItem; index: number }) => {
      const start = new Date(item.start_at);
      const dateText = start.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
      const timeText = start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const isEven = index % 2 === 0;
      const gradientColors = (
        isEven ? ['#ac72df', '#4A00E0'] : ['#fc4a1a', '#f7b733']
      ) as [string, string];

      return (
        <Card style={styles.eventCard} onPress={() => router.push(`/event/${item.id}`)}>
          <View style={styles.cardWrapper}>
            <LinearGradient
              colors={gradientColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.gradientBg}
            >
              <View style={styles.eventCardInner}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.eventTitle} numberOfLines={2}>
                    {item.title || t('noTitle')}
                  </Text>
                  <Text style={styles.eventSubtitle}>
                    {dateText} • {timeText}
                  </Text>
                  <View style={styles.locationRow}>
                    <Text style={styles.eventLocation} numberOfLines={1}>
                      {item.location || t('online')}
                    </Text>
                  </View>
                </View>

                <View pointerEvents="none">
                  <Button
                    mode="contained"
                    buttonColor="rgba(255,255,255,0.2)"
                    compact
                    labelStyle={{ fontSize: 11, fontWeight: 'bold', color: 'white' }}
                  >
                    {t('join')}
                  </Button>
                </View>
              </View>
            </LinearGradient>
          </View>
        </Card>
      );
    },
    [t]
  );

  const ListHeader = (
    <View>
      <View style={styles.headerContainer}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => navigation.dispatch(DrawerActions.openDrawer())}>
            <IconButton icon="menu" size={28} iconColor="#333" style={{ margin: 0 }} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('home')}</Text>
        </View>

        <View style={styles.headerRight}>
          <WalletChip />

          <View style={styles.iconButton}>
            <IconButton
              icon="bell-outline"
              size={24}
              iconColor="#333"
              onPress={() => router.push('/notifications')}
            />
            {unreadCount > 0 && (
              <Badge
                size={16}
                style={{ position: 'absolute', top: 5, right: 5, backgroundColor: 'red' }}
              >
                {unreadCount}
              </Badge>
            )}
          </View>

          <TouchableOpacity onPress={() => router.push('/(drawer)/(tabs)/profile')}>
            <Avatar.Image
              size={34}
              source={{
                uri:
                  myAvatar ||
                  session?.user?.user_metadata?.avatar_url ||
                  'https://i.pravatar.cc/150?img=12',
              }}
            />
          </TouchableOpacity>
        </View>
      </View>

      <Searchbar
        placeholder={t('searchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        style={styles.search}
        inputStyle={{ minHeight: 0 }}
      />

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('expertsForYou')}</Text>
      </View>

      <FlatList
        data={items}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        renderItem={renderExpertItem}
        contentContainerStyle={styles.horizontalListContent}
        ListEmptyComponent={
          !loading ? (
            <Text style={styles.emptyText}>{t('noExperts')}</Text>
          ) : (
            <ActivityIndicator style={{ marginHorizontal: 16 }} />
          )
        }
      />

      <View style={[styles.sectionHeader, { marginTop: 20 }]}>
        <Text style={styles.sectionTitle}>{t('upcomingEvents')}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={events}
        keyExtractor={(item) => item.id}
        renderItem={renderEventItem}
        ListHeaderComponent={ListHeader}
        contentContainerStyle={styles.mainScrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          !eventsLoading ? <Text style={[styles.emptyText, { marginHorizontal: 16 }]}>{t('noEvents')}</Text> : null
        }
        ListFooterComponent={
          eventsLoading ? <ActivityIndicator style={{ margin: 20 }} /> : <View style={{ height: 140 }} />
        }
      />
      <FAB
        icon="robot"
        label={t('meetAi')}
        style={styles.aiFab}
        color="white"
        onPress={() => router.push('/ai-chat')}
      />
      <FAB
        icon="plus"
        style={[styles.fab, { backgroundColor: theme.colors.primary }]}
        color={theme.colors.onPrimary}
        onPress={() => router.push('/CreateEvent')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'white',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
  },
  iconButton: {
    position: 'relative',
    marginRight: 5,
  },
  search: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#f0f0f0',
    elevation: 0,
    height: 45,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  horizontalListContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  mainScrollContent: {
    paddingBottom: 20,
  },
  emptyText: {
    color: '#888',
    fontSize: 14,
    paddingVertical: 12,
  },
  cardHorizontal: {
    backgroundColor: '#e2dddd',
    width: 160,
    height: 210,
    borderRadius: 16,
    overflow: 'hidden',
    flexDirection: 'column',
    justifyContent: 'space-between',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 20,
    paddingHorizontal: 8,
    width: '100%',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#bee3fd',
    paddingVertical: 8,
    paddingHorizontal: 10,
    height: 40,
    width: '100%',
    marginTop: 12,
  },
  expertName: { fontSize: 15, fontWeight: 'bold', color: '#000', marginTop: 8, textAlign: 'center' },
  expertRole: { fontSize: 12, color: '#666', marginTop: 2, textAlign: 'center' },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footerText: { fontSize: 12, fontWeight: 'bold', color: '#444' },
  eventCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    elevation: 4,
    minHeight: 100,
    backgroundColor: 'white',
  },
  gradientBg: {
    width: '100%',
    paddingVertical: 5,
    justifyContent: 'center',
  },
  cardWrapper: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  eventCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  eventTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 6,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  eventSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 6,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  eventLocation: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
  },
  aiFab: {
    position: 'absolute',
    margin: 16,
    right: 0,
    bottom: 72,
    backgroundColor: '#254612',
  },
  fab: {
    position: 'absolute',
    margin: 16,
    right: 0,
    bottom: 0,
    borderRadius: 50,
  },
});

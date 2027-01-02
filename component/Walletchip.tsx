import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Icon } from 'react-native-paper';
import { router } from 'expo-router';
import { useAuth } from '../app/lib/AuthProvider';
import { supabase } from '../app/lib/supabase';

export default function WalletChip() {
  const { session } = useAuth();
  const [coins, setCoins] = useState<number>(0);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setCoins(0);
      return;
    }

    const fetchCoins = async () => {
      const { data } = await supabase
        .from('users')
        .select('coins')
        .eq('id', userId)
        .maybeSingle();

      if (data) setCoins(data.coins ?? 0);
    };

    fetchCoins();

    const subscription = supabase
      .channel(`wallet-${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'users', filter: `id=eq.${userId}` },
        (payload) => {
          if (payload.new && typeof payload.new.coins === 'number') {
            setCoins(payload.new.coins);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [session?.user?.id]);

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.75}
      onPress={() => router.push('/payment')}
    >
      <Icon source="database" size={16} color="#F57F17" />
      <Text style={styles.amount}>{coins}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8E1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFD700',
    marginRight: 8,
    elevation: 1,
  },
  amount: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#F57F17',
    marginLeft: 6,
  },
});

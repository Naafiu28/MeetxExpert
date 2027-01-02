import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Text, Button, Card, RadioButton, Icon, IconButton } from 'react-native-paper';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/AuthProvider';

// Shown while the real list loads from the database. add_coins() works from its own
// copy, so nothing here can talk the server into a bigger top-up.
type CoinPackage = { id: string; coins: number; price: number; label: string };

const FALLBACK_PACKAGES: CoinPackage[] = [
  { id: 'starter', coins: 100, price: 1.99, label: 'Starter' },
  { id: 'popular', coins: 500, price: 4.99, label: 'Popular' },
  { id: 'pro', coins: 1000, price: 8.99, label: 'Pro' },
];

export default function PaymentScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [packages, setPackages] = useState<CoinPackage[]>(FALLBACK_PACKAGES);
  const [selectedId, setSelectedId] = useState('popular');
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [balance, setBalance] = useState(0);
  const [processing, setProcessing] = useState(false);

  const selectedPkg = packages.find((p) => p.id === selectedId) ?? packages[0];
  const subtotal = selectedPkg.price;
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;

  useEffect(() => {
    supabase
      .from('coin_packages')
      .select('id, coins, price_usd, label')
      .order('coins')
      .then(({ data }) => {
        if (data?.length) {
          setPackages(data.map((row: any) => ({ id: row.id, coins: row.coins, price: Number(row.price_usd), label: row.label })));
        }
      });
  }, []);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    supabase
      .from('users')
      .select('coins')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data && typeof data.coins === 'number') setBalance(data.coins);
      });
  }, [session?.user?.id]);

  const handleConfirmPayment = async () => {
    if (!session?.user?.id) {
      Alert.alert('Sign In Required', 'Please sign in to top up your wallet.');
      return;
    }

    setProcessing(true);
    try {
      // The app never writes the balance. add_coins() looks the package up in the
      // database, adds that many coins to whoever is signed in, and returns the new
      // total. There is no money in this yet: a real payment provider has to call it.
      const { data: newBalance, error } = await supabase.rpc('add_coins', { package: selectedPkg.id });

      if (error) throw error;
      if (typeof newBalance === 'number') setBalance(newBalance);
      Alert.alert(
        'Top-up complete',
        `${selectedPkg.coins} coins added. No payment was taken — ${paymentMethod.toUpperCase()} is not wired up yet.`
      );
    } catch (e: any) {
      Alert.alert('Payment Error', e?.message ?? 'Could not complete payment.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F5F5F5' }}>
      <View style={styles.header}>
        <IconButton icon="arrow-left" size={24} onPress={() => router.back()} />
        <Text style={styles.headerTitle}>Secure Payment</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Card style={styles.balanceCard}>
          <Card.Content style={{ alignItems: 'center' }}>
            <Text style={{ color: '#E3F2FD', fontSize: 14 }}>Current Balance</Text>
            <Text style={{ color: 'white', fontSize: 32, fontWeight: 'bold', marginVertical: 5 }}>
              {balance} Coins
            </Text>
            <View style={styles.badge}>
              <Text style={{ color: '#004D40', fontSize: 10, fontWeight: 'bold' }}>ACTIVE</Text>
            </View>
          </Card.Content>
        </Card>

        <Text style={styles.sectionTitle}>Select Package</Text>
        <View style={styles.packagesGrid}>
          {packages.map((pkg) => (
            <TouchableOpacity
              key={pkg.id}
              style={[styles.pkgCard, selectedId === pkg.id && styles.selectedPkg]}
              onPress={() => setSelectedId(pkg.id)}
            >
              {pkg.id === 'popular' && (
                <View style={styles.popularTag}>
                  <Text style={styles.popularText}>BEST</Text>
                </View>
              )}
              <Text
                style={[styles.coinsText, selectedId === pkg.id && { color: '#1565C0' }]}
              >
                {pkg.coins}
              </Text>
              <Text style={{ fontSize: 12, color: 'gray' }}>Coins</Text>
              <Text style={styles.priceText}>${pkg.price.toFixed(2)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Payment Method</Text>
        <Card style={styles.methodCard}>
          <RadioButton.Group onValueChange={setPaymentMethod} value={paymentMethod}>
            <TouchableOpacity style={styles.methodRow} onPress={() => setPaymentMethod('card')}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon source="credit-card" size={24} color="#1565C0" />
                <Text style={{ marginLeft: 15, fontWeight: '600' }}>Credit/Debit Card</Text>
              </View>
              <RadioButton value="card" color="#1565C0" />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.methodRow} onPress={() => setPaymentMethod('bkash')}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon source="cellphone" size={24} color="#E91E63" />
                <Text style={{ marginLeft: 15, fontWeight: '600' }}>bKash / Mobile Wallet</Text>
              </View>
              <RadioButton value="bkash" color="#E91E63" />
            </TouchableOpacity>
          </RadioButton.Group>
        </Card>

        <View style={styles.summaryContainer}>
          <View style={styles.summaryRow}>
            <Text style={{ color: 'gray' }}>Subtotal ({selectedPkg.coins} Coins)</Text>
            <Text style={{ fontWeight: 'bold' }}>${subtotal.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={{ color: 'gray' }}>Tax (5%)</Text>
            <Text style={{ fontWeight: 'bold' }}>${tax.toFixed(2)}</Text>
          </View>
          <View
            style={[
              styles.summaryRow,
              { marginTop: 10, borderTopWidth: 1, borderColor: '#eee', paddingTop: 10 },
            ]}
          >
            <Text style={{ fontSize: 16, fontWeight: 'bold' }}>Total</Text>
            <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#1565C0' }}>
              ${total.toFixed(2)}
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          mode="contained"
          loading={processing}
          disabled={processing}
          contentStyle={{ height: 50 }}
          style={{ borderRadius: 25, backgroundColor: '#1565C0' }}
          onPress={handleConfirmPayment}
        >
          Confirm Payment (${total.toFixed(2)})
        </Button>
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 10, alignItems: 'center' }}>
          <Icon source="lock" size={14} color="gray" />
          <Text style={{ color: 'gray', fontSize: 12, marginLeft: 5 }}>
            Sandbox Payment Flow (Demo)
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    backgroundColor: '#fff',
    height: 56,
    elevation: 2,
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  balanceCard: { backgroundColor: '#1565C0', borderRadius: 16, marginBottom: 25, elevation: 4 },
  badge: { backgroundColor: '#A5D6A7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 12, color: '#333' },
  packagesGrid: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 25 },
  pkgCard: {
    width: '31%',
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#eee',
    elevation: 1,
  },
  selectedPkg: { borderColor: '#1565C0', backgroundColor: '#E3F2FD', borderWidth: 2 },
  popularTag: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFC107',
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  popularText: { fontSize: 8, fontWeight: 'bold', color: 'black' },
  coinsText: { fontSize: 20, fontWeight: 'bold', color: '#333', marginTop: 5 },
  priceText: { marginTop: 5, fontWeight: 'bold', color: '#4CAF50' },
  methodCard: { backgroundColor: 'white', borderRadius: 12, marginBottom: 25, padding: 5 },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
  },
  divider: { height: 1, backgroundColor: '#f0f0f0', marginHorizontal: 15 },
  summaryContainer: { marginBottom: 20 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  footer: { padding: 20, backgroundColor: 'white', borderTopWidth: 1, borderColor: '#eee' },
});

// One service for sale on an influencer's public profile.
import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Image } from 'react-native';
import { router } from 'expo-router';
import { ShoppingCart, Check } from 'lucide-react-native';
import { useCart } from '../context/CartContext';
import { useTheme } from '../theme/ThemeContext';
import { Radius, Space, FontSize } from '../lib/theme';
import { isPurchasable, type SellerAnnonce } from '../lib/annonces';

import { tr } from '../i18n/tr';
import { euros } from '../lib/money';

export function ServiceForSale({ annonce, canBuy }: { annonce: SellerAnnonce; canBuy: boolean }) {
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();
  const [adding, setAdding] = useState(false);
  const inCart = isInCart(annonce.id);

  const onPress = async () => {
    if (inCart) { router.push('/screens/cart'); return; }
    setAdding(true);
    const added = await addToCart(annonce.id, annonce.user_id);
    setAdding(false);
    if (!added) Alert.alert(tr('Erreur'), tr('Impossible d’ajouter ce service au panier.'));
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {annonce.image_url ? <Image source={{ uri: annonce.image_url }} style={styles.image} resizeMode="cover" /> : null}
      <Text style={[styles.title, { color: theme.textPrimary }]}>{annonce.title}</Text>
      {annonce.description ? <Text style={[styles.desc, { color: theme.textSecondary }]} numberOfLines={3}>{annonce.description}</Text> : null}
      <View style={styles.row}>
        <Text style={[styles.price, { color: theme.textPrimary }]}>
          {annonce.price > 0 ? euros(annonce.price) : tr('Sur devis')}
        </Text>
        {canBuy && isPurchasable(annonce) && (
          <TouchableOpacity
            style={[styles.button, { backgroundColor: inCart ? theme.success : theme.accent }]}
            onPress={onPress}
            disabled={adding}
            activeOpacity={0.85}
          >
            {adding
              ? <ActivityIndicator size="small" color={theme.buttonText} />
              : inCart
                ? <Check size={15} color={theme.buttonText} strokeWidth={2.5} />
                : <ShoppingCart size={15} color={theme.buttonText} strokeWidth={2} />}
            <Text style={[styles.buttonText, { color: theme.buttonText }]}>
              {inCart ? tr('Voir le panier') : tr('Ajouter au panier')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Space.md, gap: Space.sm },
  image: { width: '100%', height: 140, borderRadius: Radius.sm },
  title: { fontSize: FontSize.md, fontWeight: '700' },
  desc: { fontSize: FontSize.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm },
  price: { fontSize: FontSize.lg, fontWeight: '800' },
  button: {
    flexDirection: 'row', alignItems: 'center', gap: Space.xs,
    borderRadius: Radius.sm, paddingHorizontal: Space.md, minHeight: 40,
  },
  buttonText: { fontSize: FontSize.sm, fontWeight: '700' },
});

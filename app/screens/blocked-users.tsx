import { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { supabase } from '../../src/lib/supabase';
import { setBlocked, useBlockedIds } from '../../src/lib/safety';
import { FontSize, Radius, Space } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import { Avatar } from '../../src/components/Avatar';
import { tr } from '../../src/i18n/tr';

interface Row { id: string; display_name: string; avatar_url: string | null }

export default function BlockedUsersScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const ids = useBlockedIds();
  const [people, setPeople] = useState<Row[]>([]);

  useEffect(() => {
    if (ids.size === 0) { setPeople([]); return; }
    supabase.from('profiles').select('id, display_name, avatar_url').in('id', [...ids])
      .then(({ data }) => setPeople((data ?? []) as Row[]));
  }, [ids]);

  const unblock = async (id: string) => {
    if (user && !(await setBlocked(user.id, id, false))) {
      Alert.alert(tr('Erreur'), tr('Une erreur est survenue. Réessayez.'));
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <BackHeader title={tr('Utilisateurs bloqués')} />
      <FlatList
        data={people}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={[styles.empty, { color: theme.textSecondary }]}>{tr('Vous n’avez bloqué personne.')}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Avatar uri={item.avatar_url} name={item.display_name} style={styles.avatar} />
            <Text style={[styles.name, { color: theme.textPrimary }]} numberOfLines={1}>{item.display_name}</Text>
            <TouchableOpacity onPress={() => unblock(item.id)}>
              <Text style={[styles.action, { color: theme.accent }]}>{tr('Débloquer')}</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: Space.md, gap: Space.sm },
  empty: { textAlign: 'center', marginTop: Space.lg, fontSize: FontSize.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderWidth: 1, borderRadius: Radius.md, padding: Space.md },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  name: { flex: 1, fontSize: FontSize.md, fontWeight: '600' },
  action: { fontSize: FontSize.sm, fontWeight: '700' },
});

// "Featured content" of a profile: the round thumbnails and the full-screen viewer,
// shared by the owner's profile and the public one.
import { Image, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Play, Trash2, X } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { VideoLightbox } from './VideoLightbox';
import { tr } from '../i18n/tr';

export interface Highlight { id: string; uri: string; type: 'image' | 'video'; label: string }

export function HighlightCircle({ item, onPress }: { item: Highlight; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity style={styles.itemWrap} onPress={onPress} activeOpacity={0.85}>
      <View style={[styles.ring, { borderColor: theme.accent }]}>
        {item.type === 'video'
          ? <View style={[styles.thumb, { backgroundColor: theme.textMuted }]} />
          : <Image source={{ uri: item.uri }} style={styles.thumb} resizeMode="cover" />}
        {item.type === 'video' && (
          <View style={styles.playOverlay}>
            <Play size={16} color="#fff" fill="#fff" strokeWidth={0} />
          </View>
        )}
      </View>
      <Text style={[styles.label, { color: theme.textPrimary }]} numberOfLines={1}>{item.label}</Text>
    </TouchableOpacity>
  );
}

/** `onDelete` is only given to the owner of the content */
export function HighlightViewer({ items, index, onClose, onDelete }: {
  items: Highlight[];
  index: number | null;
  onClose: () => void;
  onDelete?: (item: Highlight) => void;
}) {
  const item = index === null ? undefined : items[index];
  return (
    <Modal visible={!!item} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.bg}>
        <TouchableOpacity style={styles.close} onPress={onClose}>
          <X size={24} color="#fff" strokeWidth={2.5} />
        </TouchableOpacity>
        {item && (item.type === 'video'
          ? <VideoLightbox key={item.id} uri={item.uri} style={styles.media} />
          : <Image source={{ uri: item.uri }} style={styles.media} resizeMode="contain" />)}
        {item && onDelete && (
          <TouchableOpacity style={styles.delete} onPress={() => onDelete(item)} activeOpacity={0.8}>
            <Trash2 size={16} color="#fff" strokeWidth={2} />
            <Text style={styles.deleteText}>{tr('Supprimer')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  itemWrap: { alignItems: 'center', gap: 5 },
  ring: { width: 70, height: 70, borderRadius: 35, borderWidth: 2.5, overflow: 'hidden', position: 'relative' },
  thumb: { width: 62, height: 62, borderRadius: 31, margin: 2 },
  playOverlay: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  label: { fontSize: 11, textAlign: 'center', maxWidth: 70 },
  bg: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 50, right: 20, zIndex: 10, padding: 8 },
  media: { width: '100%', aspectRatio: 1 },
  delete: {
    position: 'absolute', bottom: 48, flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)',
  },
  deleteText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});

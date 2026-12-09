import { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { SERVICE_TYPES, ServiceType } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';
interface ChatMessage { id: string; role: 'user' | 'assistant'; content: string; }

const SUGGESTIONS = [
  tr('Quel prix pour une story sponsorisée avec 50K abonnés ?'),
  tr('Quels influenceurs pour ma campagne beauté ?'),
  tr('Comment améliorer mon taux d\'engagement ?'),
  tr('Quel ROI espérer pour un budget de 500€ ?'),
];

async function getPricingInsight(query: string) {
  const { data: services } = await supabase.from('influencer_services').select('type,price').eq('is_active', true).gt('price', 0);
  const byType: Record<string, number[]> = {};
  (services || []).forEach(s => { (byType[s.type] ??= []).push(s.price); });

  const defaults: Record<string, [number, number, number]> = {
    story: [5000, 15000, 40000], post: [8000, 25000, 80000], reel: [10000, 35000, 120000],
    video: [20000, 80000, 300000], live: [15000, 50000, 150000], mention: [3000, 8000, 25000],
    visit: [10000, 30000, 90000], review: [8000, 20000, 60000], podcast: [12000, 40000, 120000],
    collab: [15000, 60000, 200000],
  };

  const lines: string[] = [tr('**Prix du marché sur World Pub :**\n')];
  (Object.keys(SERVICE_TYPES) as ServiceType[]).forEach(type => {
    const prices = byType[type];
    const [dMin, dMed, dMax] = defaults[type];
    const min = prices?.length ? Math.min(...prices) : dMin;
    const med = prices?.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : dMed;
    const max = prices?.length ? Math.max(...prices) : dMax;
    const st = SERVICE_TYPES[type];
    lines.push(`${st.icon} **${st.label}** : ${shortEuros(min)} – ${shortEuros(med)} – ${shortEuros(max)} (min/moy/max)`);
  });
  lines.push('\n*Ces tarifs varient selon la niche, l\'engagement et la notoriété de l\'influenceur.*');
  return lines.join('\n');
}

async function getMatchingAdvice(query: string) {
  const { data: infs } = await supabase.from('profiles').select('display_name,niche,influencer_category,influencer_score,avg_engagement_rate').eq('role', 'influencer').eq('onboarding_completed', true).order('influencer_score', { ascending: false }).limit(5);
  if (!infs?.length) return tr('Aucun influenceur disponible pour le moment. Revenez plus tard !');

  const lines = [tr('**Top influenceurs recommandés :**\n')];
  infs.forEach((inf, i) => {
    lines.push(`${i + 1}. **${inf.display_name}** — ${inf.niche} — Score ${inf.influencer_score} — Engagement ${inf.avg_engagement_rate?.toFixed(1)}%`);
  });
  lines.push('\n*Pour un matching précis, créez une campagne et utilisez l\'outil Matching.*');
  return lines.join('\n');
}

async function askAssistant(history: ChatMessage[]): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke('ai-assistant', {
      body: { messages: history.map(({ role, content }) => ({ role, content })) },
    });
    if (error || typeof data?.answer !== 'string') return null;
    return data.answer;
  } catch {
    return null;
  }
}

async function localAnswer(q: string): Promise<string> {
  const lower = q.toLowerCase();
  if (lower.includes('prix') || lower.includes('tarif') || lower.includes('combien') || lower.includes('story') || lower.includes('post') || lower.includes('reel')) {
    return getPricingInsight(q);
  }
  if (lower.includes('influenceur') || lower.includes('matching') || lower.includes('trouv')) {
    return getMatchingAdvice(q);
  }
  if (lower.includes('roi') || lower.includes('retour')) {
    return tr('Pour calculer votre ROI :\n\n**ROI = (Revenus - Dépenses) / Dépenses × 100**\n\nOrdres de grandeur courants :\n• Campagne notoriété : 50–150 % de ROI\n• Campagne ventes : 80–300 % de ROI\n• UGC : 100–500 % de ROI\n\n*Utilisez l\'outil Prédictions pour une estimation sur votre campagne.*');
  }
  if (lower.includes('engagement')) {
    return tr('**Améliorer votre taux d\'engagement :**\n\n• Répondez aux commentaires dans les premières heures\n• Postez aux heures de pointe (18h–22h)\n• Utilisez des appels à l\'action clairs\n• Stories interactives (sondages, questions)\n• Collaborations croisées avec d\'autres créateurs');
  }
  return tr('Je peux vous aider sur les **prix du marché**, le **choix d\'influenceurs**, le **ROI** ou l\'**engagement**.\n\nPosez votre question plus précisément !');
}

export default function AIAssistantScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: '0', role: 'assistant', content: tr('Bonjour ! Je suis l\'assistant World Pub.\n\nJe peux vous aider sur :\n• 💰 Les prix du marché\n• 🎯 Trouver les bons influenceurs\n• 📊 Analyser vos campagnes\n\nQue souhaitez-vous savoir ?') },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<FlatList>(null);

  const send = async (text?: string) => {
    const q = (text || input).trim();
    if (!q) return;
    setInput('');
    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', content: q };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    // Real assistant (edge function ai-assistant, Claude). Falls back to the
    // built-in answers when it is unavailable (not configured, quota, offline).
    let response = await askAssistant([...messages.slice(1), userMsg]);
    if (!response) response = await localAnswer(q);

    const botMsg: ChatMessage = { id: (Date.now() + 1).toString(), role: 'assistant', content: response };
    setMessages(prev => [...prev, botMsg]);
    setLoading(false);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);


  };

  const renderText = (content: string) => {
    return content.split('\n').map((line, i) => {
      const parts = line.split(/\*\*(.*?)\*\*/g);
      return (
        <Text key={i} style={[styles.msgLine, { color: theme.textPrimary }]}>
          {parts.map((part, j) => j % 2 === 1 ? <Text key={j} style={styles.bold}>{part}</Text> : part)}
          {i < content.split('\n').length - 1 ? '\n' : ''}
        </Text>
      );
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Assistant IA')} />

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={m => m.id}
        contentContainerStyle={styles.msgList}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={loading ? (
          <View style={[styles.bubble, styles.bubbleAI, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ActivityIndicator size="small" color={theme.accent} />
          </View>
        ) : null}
        renderItem={({ item: msg }) => (
          <View style={[
            styles.bubble,
            msg.role === 'user'
              ? [styles.bubbleUser, { backgroundColor: theme.accent }]
              : [styles.bubbleAI, { backgroundColor: theme.surface, borderColor: theme.border }],
          ]}>
            {msg.role === 'assistant' ? (
              <View>{renderText(msg.content)}</View>
            ) : (
              <Text style={[styles.userText, { color: theme.buttonText }]}>{msg.content}</Text>
            )}
          </View>
        )}
      />

      {messages.length <= 1 && (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map(s => (
            <TouchableOpacity key={s} style={[styles.suggestion, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => send(s)}>
              <Text style={[styles.suggestionText, { color: theme.textSecondary }]}>{s}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.surfaceSecondary }]}>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surfaceSecondary, color: theme.textPrimary, borderColor: theme.border }]}
            value={input}
            onChangeText={setInput}
            placeholder={tr('Posez votre question...')}
            placeholderTextColor={theme.textMuted}
            multiline
          />
          <TouchableOpacity style={[styles.sendBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }, (!input.trim() || loading) && { opacity: 0.4 }]} onPress={() => send()} disabled={!input.trim() || loading}>
            <Text style={[styles.sendIcon, { color: theme.buttonText }]}>↑</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  msgList: { padding: 16, gap: 10 },
  bubble: { maxWidth: '85%', borderRadius: 18, padding: 14 },
  bubbleUser: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleAI: { alignSelf: 'flex-start', borderBottomLeftRadius: 4, borderWidth: 1 },
  msgLine: { fontSize: 14, lineHeight: 20 },
  bold: { fontWeight: '700' },
  userText: { fontSize: 15, lineHeight: 20 },
  suggestions: { padding: 12, gap: 8 },
  suggestion: { borderRadius: Radius.md, padding: 12, borderWidth: 1, minHeight: 48, justifyContent: 'center' },
  suggestionText: { fontSize: 13, lineHeight: 18 },
  inputRow: { flexDirection: 'row', gap: 10, padding: 12, paddingBottom: 20, borderTopWidth: 1, alignItems: 'flex-end' },
  input: { flex: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, maxHeight: 100, borderWidth: 1 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 4 },
  sendIcon: { fontSize: 18, fontWeight: '700' },
});

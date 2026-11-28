import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../src/context/AuthContext';

export default function Index() {
  const { user, profile, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/auth/landing');
    } else if (!profile?.onboarding_completed) {
      router.replace('/auth/onboarding');
    } else {
      router.replace('/(tabs)');
    }
  }, [user, profile, loading]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}>
      <ActivityIndicator size="large" color="#0ea5e9" />
    </View>
  );
}

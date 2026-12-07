import React, { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../state/AuthContext';
import AuthNavigator from './AuthNavigator';
import AppStack from './AppStack';
import { ScreenShell, ScreenState } from '../components/UI';
import { SplashIntro } from '../components/SplashIntro';

export default function RootNavigator() {
  const { ready, user, startupError, retryStartup } = useAuth();
  const [splashDone, setSplashDone] = useState(false);

  if (!splashDone) {
    return <SplashIntro ready={ready} onFinish={() => setSplashDone(true)} />;
  }
  if (startupError) {
    return (
      <ScreenShell>
        <ScreenState
          tone="danger"
          title="Layanan belum dapat dihubungi"
          message={startupError}
          action="Coba lagi"
          onPress={retryStartup}
        />
      </ScreenShell>
    );
  }
  return (
    <NavigationContainer key={user ? 'signed-in' : 'signed-out'}>
      {user ? <AppStack /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

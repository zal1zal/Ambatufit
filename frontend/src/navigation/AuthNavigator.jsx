import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ROUTES } from './routeNames';
import { LoginScreen, WelcomeScreen } from '../screens/AppScreens';
const Stack = createNativeStackNavigator();
export default function AuthNavigator() {
  return (
    <Stack.Navigator initialRouteName={ROUTES.Welcome} screenOptions={{ headerShown: false }}>
      <Stack.Screen name={ROUTES.Welcome} component={WelcomeScreen} />
      <Stack.Screen name={ROUTES.Login} component={LoginScreen} />
    </Stack.Navigator>
  );
}

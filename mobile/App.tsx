import React from "react";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text } from "react-native";

import { colors } from "./src/theme";
import { LiveOpsScreen } from "./src/screens/LiveOpsScreen";
import { ReportScreen } from "./src/screens/ReportScreen";
import { HotspotsScreen } from "./src/screens/HotspotsScreen";
import { IncidentScreen } from "./src/screens/IncidentScreen";

export type RootStackParamList = {
  Tabs: undefined;
  Incident: { id: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

function icon(emoji: string) {
  return ({ focused }: { focused: boolean }) => (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text },
        tabBarActiveTintColor: colors.primary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}
    >
      <Tab.Screen
        name="Live Ops"
        component={LiveOpsScreen}
        options={{ tabBarIcon: icon("📡") }}
      />
      <Tab.Screen
        name="Report SOS"
        component={ReportScreen}
        options={{ tabBarIcon: icon("🚨") }}
      />
      <Tab.Screen
        name="Hotspots"
        component={HotspotsScreen}
        options={{ tabBarIcon: icon("🔥") }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="dark" />
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTitleStyle: { color: colors.text },
          headerTintColor: colors.primary,
        }}
      >
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen
          name="Incident"
          component={IncidentScreen}
          options={{ title: "Incident" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

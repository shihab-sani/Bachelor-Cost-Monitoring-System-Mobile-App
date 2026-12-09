import React from 'react';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { colors, font } from '@/theme';
import { useAuth } from '@/store/auth';

import LoginScreen from '../screens/LoginScreen';
import DashboardScreen from '../screens/DashboardScreen';
import MealsScreen from '../screens/MealsScreen';
import BazarScreen from '../screens/BazarScreen';
import SummaryScreen from '../screens/SummaryScreen';
import ChatListScreen from '../screens/ChatListScreen';
import ChatScreen from '../screens/ChatScreen';
import SettingsScreen from '../screens/SettingsScreen';
import HistoryScreen from '../screens/HistoryScreen';
import UtilitiesScreen from '../screens/UtilitiesScreen';
import UsersScreen from '../screens/UsersScreen';

export type RootStack = {
    Login: undefined;
    Tabs: undefined;
    Chat: { conversationId: string; name: string };
    History: undefined;
    Utilities: undefined;
    Users: undefined;
};

export type TabsParam = {
    Home: undefined;
    Meals: undefined;
    Bazar: undefined;
    Summary: undefined;
    Chat: undefined;
    More: undefined;
};

const Stack = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator<TabsParam>();

const navTheme = {
    ...DarkTheme,
    colors: {
        ...DarkTheme.colors,
        background: colors.bg,
        card: colors.card,
        border: colors.border,
        text: colors.text,
        primary: colors.primary,
    },
};

const TabsNav: React.FC = () => (
    <Tab.Navigator
        screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.textDim,
            tabBarStyle: {
                backgroundColor: colors.card,
                borderTopColor: colors.border,
                height: 72,
                paddingBottom: 14,
                paddingTop: 10,
            },
            tabBarLabelStyle: { fontSize: font.size.xs, fontWeight: '600' },
            tabBarIcon: ({ color, size, focused }) => {
                const map: Record<string, keyof typeof Ionicons.glyphMap> = {
                    Home: focused ? 'home' : 'home-outline',
                    Meals: focused ? 'restaurant' : 'restaurant-outline',
                    Bazar: focused ? 'cart' : 'cart-outline',
                    Summary: focused ? 'bar-chart' : 'bar-chart-outline',
                    Chat: focused ? 'chatbubbles' : 'chatbubbles-outline',
                    More: focused ? 'ellipsis-horizontal-circle' : 'ellipsis-horizontal-circle-outline',
                };
                return <Ionicons name={map[route.name]} size={size} color={color} />;
            },
        })}
    >
        <Tab.Screen name="Home" component={DashboardScreen} />
        <Tab.Screen name="Meals" component={MealsScreen} />
        <Tab.Screen name="Bazar" component={BazarScreen} />
        <Tab.Screen name="Summary" component={SummaryScreen} />
        <Tab.Screen name="Chat" component={ChatListScreen} />
        <Tab.Screen name="More" component={SettingsScreen} />
    </Tab.Navigator>
);

const RootNavigator: React.FC = () => {
    const { user } = useAuth();
    return (
        <NavigationContainer theme={navTheme}>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
                {!user ? (
                    <Stack.Screen name="Login" component={LoginScreen} />
                ) : (
                    <>
                        <Stack.Screen name="Tabs" component={TabsNav} />
                        <Stack.Screen name="Chat" component={ChatScreen} />
                        <Stack.Screen name="History" component={HistoryScreen} />
                        <Stack.Screen name="Utilities" component={UtilitiesScreen} />
                        <Stack.Screen name="Users" component={UsersScreen} />
                    </>
                )}
            </Stack.Navigator>
        </NavigationContainer>
    );
};

export default RootNavigator;

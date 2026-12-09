import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from '@/api/endpoints';

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,  // Kept for backwards compatibility
        shouldShowBanner: true, // <-- ADDED (replaces shouldShowAlert in SDK 51+)
        shouldShowList: true,   // <-- ADDED (replaces shouldShowAlert in SDK 51+)
        shouldPlaySound: true,
        shouldSetBadge: false,
    }),
});

export async function setupNotifications() {
    try {
        if (!Device.isDevice) {
            console.log('Push notifications require a physical device.');
            return;
        }

        const { status: existing } = await Notifications.getPermissionsAsync();
        let finalStatus = existing;
        if (existing !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }
        if (finalStatus !== 'granted') return;

        if (Platform.OS === 'android') {
            await Notifications.setNotificationChannelAsync('default', {
                name: 'Default',
                importance: Notifications.AndroidImportance.HIGH,
                vibrationPattern: [0, 250, 250, 250],
            });
        }

        const token = (await Notifications.getDevicePushTokenAsync()).data as string;
        await api.registerDeviceToken(token, Platform.OS as 'ios' | 'android');
    } catch (e) {
        console.error('Error setting up notifications:', e);
    }
}

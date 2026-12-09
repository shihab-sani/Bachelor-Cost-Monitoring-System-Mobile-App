import Constants from 'expo-constants';

// Toggle to hit a real Spring Boot backend.
// In demo mode the app runs entirely on in-memory mock data.
export const USE_MOCK = false;

export const API_BASE_URL = 'http://192.168.0.103:4000/api';

export const WS_BASE_URL ='ws://192.168.0.103:4000/ws';

export class DEMO_ADMIN {
    static email = 'admin@mess.app';
    static password = 'admin123';
}
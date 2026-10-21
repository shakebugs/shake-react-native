import { useEffect } from 'react';
import MainScreen from './ui/shake/MainScreen';
import DarkModeObserver from './DarkModeObserver';
import {
    PermissionsAndroid,
    Platform,
    StatusBar,
    StyleSheet,
    type Permission,
} from 'react-native';
import PushNotificationIOS from '@react-native-community/push-notification-ios';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { bgColor } from './utils/Colors';

const App = () => {
    useEffect(() => {
        requestNotificationPermission();
    }, []);

    return (
        <SafeAreaProvider>
            <DarkModeObserver>
                {Platform.OS === 'android' && (
                    <StatusBar barStyle="dark-content" />
                )}
                <SafeAreaView style={styles.container}>
                    <MainScreen />
                </SafeAreaView>
            </DarkModeObserver>
        </SafeAreaProvider>
    );
};

const requestNotificationPermission = () => {
    if (Platform.OS === 'android') {
        PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS as Permission
        );
    } else {
        PushNotificationIOS.requestPermissions();
    }
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: bgColor,
    },
});

export default App;

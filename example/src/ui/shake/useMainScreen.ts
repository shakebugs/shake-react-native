import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { NativeModules, Platform, type View } from 'react-native';
import Shake, {
    LogLevel,
    NetworkRequestBuilder,
    NotificationEventBuilder,
    ShakeAttachments,
    ShakeChatAction,
    ShakeEmail,
    ShakeFile,
    ShakeForm,
    ShakeHomeAction,
    ShakeInspectButton,
    ShakePicker,
    ShakePickerItem,
    ShakeReportConfiguration,
    ShakeScreen,
    ShakeSubmitAction,
    ShakeTextInput,
    ShakeTheme,
    ShakeTitle,
} from '@shakebugs/react-native-shake';
import RNFS from 'react-native-fs';
import PushNotification from 'react-native-push-notification';
//import FetchNetworkTester from "../network/FetchNetworkTester";
import AxiosNetworkTester from '../network/AxiosNetworkTester';
import { createTempFile } from '../../utils/Files';
import sampleImage from '../../assets/sampleImage';

const path = RNFS.DocumentDirectoryPath + '/file.txt';

const useMainScreen = () => {
    const [shakeInvokingEnabled, setShakeInvokingEnabled] = useState(false);
    const [buttonInvokingEnabled, setButtonInvokingEnabled] = useState(false);
    const [screenshotInvokingEnabled, setScreenshotInvokingEnabled] =
        useState(false);
    const [blackBoxEnabled, setBlackBoxEnabled] = useState(false);
    const [activityHistoryEnabled, setActivityHistoryEnabled] = useState(false);
    const [userFeedbackEnabled, setUserFeedbackEnabled] = useState(false);
    const [autoVideoRecordingEnabled, setAutoVideoRecordingEnabled] =
        useState(false);
    const [consoleLogsEnabled, setConsoleLogsEnabled] = useState(false);
    const [networkRequestsEnabled, setNetworkRequestsEnabled] = useState(false);
    const [sensitiveDataRedactionEnabled, setSensitiveDataRedactionEnabled] =
        useState(false);
    const [screenshotIncluded, setScreenshotIncluded] = useState(false);
    const [feedbackVideoIncluded, setFeedbackVideoIncluded] = useState(false);
    const [crashReportingEnabled, setCrashReportingEnabled] = useState(false);
    const [askForCrashDescription, setAskForCrashDescription] = useState(false);
    const [crashScreenshotIncluded, setCrashScreenshotIncluded] =
        useState(false);
    const [crashVideoIncluded, setCrashVideoIncluded] = useState(false);
    const [anrDetectionEnabled, setAnrDetectionEnabled] = useState(false);
    const [
        anrDetectionWithDebuggerEnabled,
        setAnrDetectionWithDebuggerEnabled,
    ] = useState(false);
    const [shortAnrThreshold, setShortAnrThreshold] = useState(false);
    const [crashOnRender, setCrashOnRender] = useState(false);

    const privateView = useRef<ComponentRef<typeof View>>(null);

    //const networkTester = useMemo(() => new FetchNetworkTester(), []);
    const networkTester = useMemo(() => new AxiosNetworkTester(), []);

    useEffect(() => {
        createTempFile(path);
        initialize();
    }, []);

    const initialize = () => {
        setBlackBoxEnabled(Shake.isEnableBlackBox());
        setActivityHistoryEnabled(Shake.isEnableActivityHistory());
        setButtonInvokingEnabled(Shake.isShowFloatingReportButton());
        setShakeInvokingEnabled(Shake.isInvokeShakeOnShakeDeviceEvent());
        setScreenshotInvokingEnabled(Shake.isInvokeShakeOnScreenshot());
        setAutoVideoRecordingEnabled(Shake.isAutoVideoRecording());
        setConsoleLogsEnabled(Shake.isConsoleLogsEnabled());
        setNetworkRequestsEnabled(Shake.isNetworkRequestsEnabled());
        setSensitiveDataRedactionEnabled(
            Shake.isSensitiveDataRedactionEnabled()
        );
        setScreenshotIncluded(Shake.isFeedbackScreenshotIncluded());
        setFeedbackVideoIncluded(Shake.isFeedbackVideoIncluded());
        setUserFeedbackEnabled(Shake.isUserFeedbackEnabled());
        setCrashReportingEnabled(Shake.isCrashReportingEnabled());
        setAskForCrashDescription(Shake.isAskForCrashDescription());
        setCrashScreenshotIncluded(Shake.isCrashScreenshotIncluded());
        setCrashVideoIncluded(Shake.isCrashVideoIncluded());
        setAnrDetectionEnabled(Shake.isAnrDetectionEnabled());
        setAnrDetectionWithDebuggerEnabled(
            Shake.isAnrDetectionWithDebuggerEnabled()
        );
        setShortAnrThreshold(Shake.getAnrThresholdMs() < 5000);
    };

    // Applies the flipped value to Shake and mirrors it in local state.
    const toggle =
        (
            value: boolean,
            setValue: (value: boolean) => void,
            apply: (value: boolean) => void
        ) =>
        () => {
            apply(!value);
            setValue(!value);
        };

    const showHome = () => {
        Shake.show(ShakeScreen.HOME);
    };

    const showNew = () => {
        Shake.show();
    };

    const setReportData = () => {
        Shake.setShakeReportData([
            ShakeFile.create(path),
            ShakeFile.create(path, 'customName'),
        ]);
    };

    const silentReport = () => {
        const configuration = new ShakeReportConfiguration();
        configuration.blackBoxData = true;
        configuration.activityHistoryData = true;
        configuration.video = true;
        configuration.screenshot = true;
        configuration.showReportSentMessage = false;

        Shake.silentReport(
            'Silent reports are working!',
            [ShakeFile.create(path), ShakeFile.create(path, 'customName')],
            configuration
        );
    };

    const addPrivateView = () => {
        Shake.addPrivateView(privateView.current);
    };

    const removePrivateView = () => {
        Shake.removePrivateView(privateView.current);
    };

    const clearPrivateViews = () => {
        Shake.clearPrivateViews();
    };

    const customLog = () => {
        Shake.log(LogLevel.INFO, 'This is Shake custom log.');
    };

    const addMetadata = () => {
        Shake.setMetadata('Test', 'Test metadata');
        Shake.clearMetadata();
        Shake.setMetadata('Shake', 'This is Shake metadata.');
    };

    const setCustomForm = () => {
        // const oldForm = Shake.getShakeForm();
        // oldForm.components = oldForm.components.filter(c => c.type !== 'inspect');

        const pickerItems: ShakePickerItem[] = [
            new ShakePickerItem('Mouse', 'Mouse', null, 'mouse'),
            new ShakePickerItem('Keyboard', 'Keyboard', null, 'keyboard'),
            new ShakePickerItem('Display', 'Display', null, 'display'),
        ];

        const shakeForm: ShakeForm = new ShakeForm([
            new ShakePicker('Category', 'Category', pickerItems),
            new ShakeTitle('Short title', 'Short title', '', true),
            new ShakeTextInput('Repro steps', 'Repro steps', ''),
            new ShakeEmail('Your email', 'Your email'),
            new ShakeInspectButton(),
            new ShakeAttachments(),
        ]);

        Shake.setShakeForm(shakeForm);
    };

    const setCustomTheme = () => {
        const shakeTheme = new ShakeTheme();
        shakeTheme.fontFamilyBold = 'Lexend-Bold';
        shakeTheme.fontFamilyMedium = 'Lexend-Regular';
        shakeTheme.backgroundColor = '#FFFFFF';
        shakeTheme.secondaryBackgroundColor = '#FFFFFF';
        shakeTheme.textColor = '#0e0e0e';
        shakeTheme.secondaryTextColor = '#3f3f3f';
        shakeTheme.accentColor = '#ff0000';
        shakeTheme.accentTextColor = '#ffffff';
        shakeTheme.outlineColor = '#464646';
        shakeTheme.borderRadius = 0;
        shakeTheme.elevation = 10;
        shakeTheme.shadowOffset = { width: 0.1, height: 0.1 };
        shakeTheme.shadowRadius = 3;
        shakeTheme.shadowOpacity = 0.5;

        Shake.setShakeTheme(shakeTheme);
    };

    const setCustomActions = () => {
        const actions = [
            new ShakeHomeAction(
                'A custom home action',
                'This is a test subtitle',
                sampleImage,
                () => {
                    console.log('Whoopppyy!');
                }
            ),
            new ShakeSubmitAction(),
            new ShakeChatAction(),
        ];

        Shake.setHomeActions(actions);
    };

    const setTags = () => {
        Shake.setTags(['test-tag']);
    };

    const setShakingThreshold = (threshold: number) => {
        Shake.setShakingThreshold(threshold);
    };

    const registerUser = () => {
        Shake.registerUser('john.smith@example.com');
    };

    const updateUserId = () => {
        Shake.updateUserId('will.smith@example.com');
    };

    const updateUserMetadata = () => {
        Shake.updateUserMetadata({
            fist_name: 'John',
            last_name: 'Smith',
        });
    };

    const unregisterUser = () => {
        Shake.unregisterUser();
    };

    const postNotification = () => {
        PushNotification.createChannel(
            {
                channelId: 'shake-rn',
                channelName: 'Shake RN',
            },
            () => {}
        );
        PushNotification.localNotification({
            channelId: 'shake-rn',
            title: 'This notification was generated by the app!',
            message: 'Notification message.',
        });
    };

    const setNotificationEventsFilter = () => {
        Shake.setNotificationEventsFilter(
            (
                notificationEvent: NotificationEventBuilder
            ): NotificationEventBuilder | null => {
                notificationEvent.setDescription('data_redacted');
                notificationEvent.setTitle('data_redacted');

                return notificationEvent;
            }
        );
    };

    const setNetworkRequestsFilter = () => {
        Shake.setNetworkRequestsFilter(
            (
                networkRequest: NetworkRequestBuilder
            ): NetworkRequestBuilder | null => {
                networkRequest.setResponseBody('data_redacted');
                networkRequest.setRequestBody('data_redacted');
                networkRequest.setDate(new Date());

                return networkRequest;
            }
        );
    };

    const showNotificationsSettings = () => {
        Shake.showNotificationsSettings();
    };

    const insertNotificationEvent = () => {
        const notificationEventBuilder = new NotificationEventBuilder()
            .setId('0')
            .setDescription('Description')
            .setTitle('Title');
        Shake.insertNotificationEvent(notificationEventBuilder);
    };

    const insertNetworkRequest = () => {
        const networkRequestBuilder = new NetworkRequestBuilder()
            .setMethod('POST')
            .setStatusCode('200')
            .setUrl('https://www.shakebugs.com')
            .setRequestBody('Request body')
            .setResponseBody('Response body')
            .setRequestHeaders({ testHeader1: 'value' })
            .setResponseHeaders({ testHeader2: 'value' })
            .setDuration(100)
            .setDate(new Date());
        Shake.insertNetworkRequest(networkRequestBuilder);
    };

    const sendGetNetworkRequest = () => {
        networkTester.sendGetRequest();
    };

    const sendPostNetworkRequest = () => {
        networkTester.sendPostRequest();
    };

    const sendErrorNetworkRequest = () => {
        networkTester.sendErrorRequest();
    };

    const sendTimeoutNetworkRequest = () => {
        networkTester.sendTimeoutRequest();
    };

    const sendPostFileNetworkRequest = () => {
        networkTester.postFileRequest();
    };

    const sendGetImageNetworkRequest = () => {
        networkTester.getImageRequest();
    };

    const handleError = () => {
        try {
            throw new Error('Handled test error');
        } catch (error) {
            Shake.handleError(error);
        }
    };

    const throwInEventHandler = () => {
        throw new Error('Fatal error in an event handler');
    };

    const throwWhileRendering = () => {
        setCrashOnRender(true);
    };

    // Blocks the JavaScript thread. React Native runs JavaScript on a thread of its own, so the
    // main thread keeps running, but taps are not handled. Shake watches the JavaScript thread
    // too and reports it as an ANR (app hang on iOS) once it is longer than the threshold. In a
    // debug build only with "ANR detection with debugger" on, since breakpoints pause it too.
    const blockJavaScript = (seconds: number) => {
        const end = Date.now() + seconds * 1000;
        while (Date.now() < end) {
            // Busy wait.
        }
    };

    // Blocks the main thread from native code, see ShakeExampleNative in the example app. Reported as
    // an ANR on Android and an app hang on iOS once it is longer than the threshold.
    const blockMainThread = (seconds: number) => {
        NativeModules.ShakeExampleNative?.blockMainThread(seconds);
    };

    // Native crashes, thrown by ShakeExampleNative in the example app outside the JavaScript code.
    const crashNativeOnMainThread = () => {
        NativeModules.ShakeExampleNative?.crashOnMainThread();
    };

    const crashNativeOnBackgroundThread = () => {
        NativeModules.ShakeExampleNative?.crashOnBackgroundThread();
    };

    // iOS only: the Android SDK does not report crashes of C or C++ code.
    const crashNativeWithSignal = () => {
        NativeModules.ShakeExampleNative?.crashWithSignal();
    };

    const rejectPromise = () => {
        // Not reported: React Native ignores unhandled promise rejections in a release build.
        Promise.reject(new Error('Unhandled promise rejection'));
    };

    return {
        privateView,
        crashOnRender,

        shakeInvokingEnabled,
        buttonInvokingEnabled,
        screenshotInvokingEnabled,
        blackBoxEnabled,
        activityHistoryEnabled,
        userFeedbackEnabled,
        autoVideoRecordingEnabled,
        consoleLogsEnabled,
        networkRequestsEnabled,
        sensitiveDataRedactionEnabled,
        screenshotIncluded,
        feedbackVideoIncluded,
        crashReportingEnabled,
        askForCrashDescription,
        crashScreenshotIncluded,
        crashVideoIncluded,
        anrDetectionEnabled,
        anrDetectionWithDebuggerEnabled,
        shortAnrThreshold,

        toggleShakeInvoking: toggle(
            shakeInvokingEnabled,
            setShakeInvokingEnabled,
            (value) => Shake.setInvokeShakeOnShakeDeviceEvent(value)
        ),
        toggleButtonInvoking: toggle(
            buttonInvokingEnabled,
            setButtonInvokingEnabled,
            (value) => Shake.setShowFloatingReportButton(value)
        ),
        toggleScreenshotInvoking: toggle(
            screenshotInvokingEnabled,
            setScreenshotInvokingEnabled,
            (value) => Shake.setInvokeShakeOnScreenshot(value)
        ),
        toggleBlackBox: toggle(blackBoxEnabled, setBlackBoxEnabled, (value) =>
            Shake.setEnableBlackBox(value)
        ),
        toggleActivityHistory: toggle(
            activityHistoryEnabled,
            setActivityHistoryEnabled,
            (value) => Shake.setEnableActivityHistory(value)
        ),
        toggleUserFeedback: toggle(
            userFeedbackEnabled,
            setUserFeedbackEnabled,
            (value) => Shake.setUserFeedbackEnabled(value)
        ),
        toggleAutoVideoRecording: toggle(
            autoVideoRecordingEnabled,
            setAutoVideoRecordingEnabled,
            (value) => Shake.setAutoVideoRecording(value)
        ),
        toggleConsoleLogs: toggle(
            consoleLogsEnabled,
            setConsoleLogsEnabled,
            (value) => Shake.setConsoleLogsEnabled(value)
        ),
        toggleNetworkRequests: toggle(
            networkRequestsEnabled,
            setNetworkRequestsEnabled,
            (value) => Shake.setNetworkRequestsEnabled(value)
        ),
        toggleSensitiveDataRedaction: toggle(
            sensitiveDataRedactionEnabled,
            setSensitiveDataRedactionEnabled,
            (value) => Shake.setSensitiveDataRedactionEnabled(value)
        ),
        toggleScreenshotIncluded: toggle(
            screenshotIncluded,
            setScreenshotIncluded,
            (value) => Shake.setFeedbackScreenshotIncluded(value)
        ),
        toggleFeedbackVideoIncluded: toggle(
            feedbackVideoIncluded,
            setFeedbackVideoIncluded,
            (value) => Shake.setFeedbackVideoIncluded(value)
        ),
        toggleCrashReporting: toggle(
            crashReportingEnabled,
            setCrashReportingEnabled,
            (value) => Shake.setCrashReportingEnabled(value)
        ),
        toggleAskForCrashDescription: toggle(
            askForCrashDescription,
            setAskForCrashDescription,
            (value) => Shake.setAskForCrashDescription(value)
        ),
        toggleCrashScreenshotIncluded: toggle(
            crashScreenshotIncluded,
            setCrashScreenshotIncluded,
            (value) => Shake.setCrashScreenshotIncluded(value)
        ),
        toggleCrashVideoIncluded: toggle(
            crashVideoIncluded,
            setCrashVideoIncluded,
            (value) => Shake.setCrashVideoIncluded(value)
        ),
        toggleAnrDetection: toggle(
            anrDetectionEnabled,
            setAnrDetectionEnabled,
            (value) => Shake.setAnrDetectionEnabled(value)
        ),
        toggleAnrDetectionWithDebugger: toggle(
            anrDetectionWithDebuggerEnabled,
            setAnrDetectionWithDebuggerEnabled,
            (value) => Shake.setAnrDetectionWithDebuggerEnabled(value)
        ),
        toggleShortAnrThreshold: toggle(
            shortAnrThreshold,
            setShortAnrThreshold,
            (value) => Shake.setAnrThresholdMs(value ? 2000 : 5000)
        ),

        showHome,
        showNew,
        setReportData,
        silentReport,
        customLog,
        addMetadata,
        setCustomForm,
        setCustomTheme,
        setCustomActions,
        setTags,
        setShakingThreshold,
        registerUser,
        updateUserId,
        updateUserMetadata,
        unregisterUser,
        handleError,
        throwInEventHandler,
        throwWhileRendering,
        rejectPromise,
        crashNativeOnMainThread,
        crashNativeOnBackgroundThread,
        crashNativeWithSignal,
        canCrashNativeWithSignal: Platform.OS === 'ios',
        blockMainThread,
        blockJavaScript,
        showNotificationsSettings,
        postNotification,
        insertNotificationEvent,
        setNotificationEventsFilter,
        addPrivateView,
        removePrivateView,
        clearPrivateViews,
        sendGetNetworkRequest,
        sendPostNetworkRequest,
        sendGetImageNetworkRequest,
        sendPostFileNetworkRequest,
        sendErrorNetworkRequest,
        sendTimeoutNetworkRequest,
        insertNetworkRequest,
        setNetworkRequestsFilter,
    };
};

export default useMainScreen;

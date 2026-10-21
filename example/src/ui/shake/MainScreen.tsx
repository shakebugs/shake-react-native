import { ScrollView, StyleSheet, View } from 'react-native';
import Button from '../core/Button';
import Title from '../core/Title';
import Option from '../core/Option';
import Link from '../core/Link';
import Version from '../core/Version';
import Private from '../core/Private';
import { bgColor } from '../../utils/Colors';
import useMainScreen from './useMainScreen';

const CrashOnRender = (): null => {
    throw new Error('Fatal error while rendering');
};

const MainScreen = () => {
    const screen = useMainScreen();

    return (
        <ScrollView>
            <View style={styles.container}>
                <Title style={styles.title} text="Actions" />
                <Button text="Show Home" onPress={screen.showHome} />
                <Button text="Show New" onPress={screen.showNew} />
                <Button text="Attach data" onPress={screen.setReportData} />
                <Button text="Silent report" onPress={screen.silentReport} />
                <Button text="Custom log" onPress={screen.customLog} />
                <Button text="Add metadata" onPress={screen.addMetadata} />
                <Button text="Set custom form" onPress={screen.setCustomForm} />
                <Button
                    text="Set custom theme"
                    onPress={screen.setCustomTheme}
                />
                <Button
                    text="Set custom actions"
                    onPress={screen.setCustomActions}
                />
                <Button text="Set tags" onPress={screen.setTags} />
                <Title style={styles.title} text="Invoking" />
                <Option
                    enabled={screen.shakeInvokingEnabled}
                    title="Shaking"
                    onValueChanged={screen.toggleShakeInvoking}
                />
                <Option
                    enabled={screen.buttonInvokingEnabled}
                    title="Button"
                    onValueChanged={screen.toggleButtonInvoking}
                />
                <Option
                    enabled={screen.screenshotInvokingEnabled}
                    title="Screenshot"
                    onValueChanged={screen.toggleScreenshotInvoking}
                />
                <Title style={styles.title} text="Shaking threshold" />
                <Button
                    text="100"
                    onPress={() => screen.setShakingThreshold(100)}
                />
                <Button
                    text="600"
                    onPress={() => screen.setShakingThreshold(600)}
                />
                <Button
                    text="900"
                    onPress={() => screen.setShakingThreshold(900)}
                />
                <Title style={styles.title} text="User" />
                <Button text="Register user" onPress={screen.registerUser} />
                <Button text="Update user id" onPress={screen.updateUserId} />
                <Button
                    text="Update user metadata"
                    onPress={screen.updateUserMetadata}
                />
                <Button
                    text="Unregister user"
                    onPress={screen.unregisterUser}
                />
                <Title style={styles.title} text="Options" />
                <Option
                    enabled={screen.userFeedbackEnabled}
                    title="User feedback enabled"
                    onValueChanged={screen.toggleUserFeedback}
                />
                <Option
                    enabled={screen.blackBoxEnabled}
                    title="Blackbox"
                    onValueChanged={screen.toggleBlackBox}
                />
                <Option
                    enabled={screen.activityHistoryEnabled}
                    title="Activity history"
                    onValueChanged={screen.toggleActivityHistory}
                />
                <Option
                    enabled={screen.networkRequestsEnabled}
                    title="Network requests"
                    onValueChanged={screen.toggleNetworkRequests}
                />
                <Option
                    enabled={screen.consoleLogsEnabled}
                    title="Console logs"
                    onValueChanged={screen.toggleConsoleLogs}
                />
                <Option
                    enabled={screen.autoVideoRecordingEnabled}
                    title="Screen recording"
                    onValueChanged={screen.toggleAutoVideoRecording}
                />
                <Option
                    enabled={screen.sensitiveDataRedactionEnabled}
                    title="Sensitive data redaction"
                    onValueChanged={screen.toggleSensitiveDataRedaction}
                />
                <Option
                    enabled={screen.screenshotIncluded}
                    title="Screenshot included"
                    onValueChanged={screen.toggleScreenshotIncluded}
                />
                <Title style={styles.title} text="Crash reporting" />
                <Option
                    enabled={screen.crashReportingEnabled}
                    title="Crash reporting enabled"
                    onValueChanged={screen.toggleCrashReporting}
                />
                <Option
                    enabled={screen.askForCrashDescription}
                    title="Ask for crash description"
                    onValueChanged={screen.toggleAskForCrashDescription}
                />
                <Button
                    text="Handle error (non fatal)"
                    onPress={screen.handleError}
                />
                <Button
                    text="Throw in event handler (fatal)"
                    onPress={screen.throwInEventHandler}
                />
                <Button
                    text="Throw while rendering (fatal)"
                    onPress={screen.throwWhileRendering}
                />
                <Button
                    text="Unhandled promise rejection (not reported)"
                    onPress={screen.rejectPromise}
                />
                {screen.crashOnRender && <CrashOnRender />}
                <Title style={styles.title} text="Notifications" />
                <Button
                    text="Show notification settings"
                    onPress={screen.showNotificationsSettings}
                />
                <Button
                    text="Post notification event"
                    onPress={screen.postNotification}
                />
                <Button
                    text="Insert notification event"
                    onPress={screen.insertNotificationEvent}
                />
                <Button
                    text="Set notification events filter"
                    onPress={screen.setNotificationEventsFilter}
                />
                <Title style={styles.title} text="Private view" />
                <Button
                    text="Add private view"
                    onPress={screen.addPrivateView}
                />
                <Button
                    text="Remove private view"
                    onPress={screen.removePrivateView}
                />
                <Button
                    text="Clear private views"
                    onPress={screen.clearPrivateViews}
                />
                <Private customRef={screen.privateView} />
                <Title style={styles.title} text="Network" />
                <Button
                    text="Send GET request"
                    onPress={screen.sendGetNetworkRequest}
                />
                <Button
                    text="Send POST request"
                    onPress={screen.sendPostNetworkRequest}
                />
                <Button
                    text="Send GET image request"
                    onPress={screen.sendGetImageNetworkRequest}
                />
                <Button
                    text="Send POST file request"
                    onPress={screen.sendPostFileNetworkRequest}
                />
                <Button
                    text="Send 404 request"
                    onPress={screen.sendErrorNetworkRequest}
                />
                <Button
                    text="Send timeout request"
                    onPress={screen.sendTimeoutNetworkRequest}
                />
                <Button
                    text="Insert network request"
                    onPress={screen.insertNetworkRequest}
                />
                <Button
                    text="Set network requests filter"
                    onPress={screen.setNetworkRequestsFilter}
                />
                <View style={styles.links}>
                    <Link
                        text="Dashboard"
                        link="https://app.staging5h4k3.com/"
                    />
                    <Link
                        text="Documentation"
                        link="https://www.staging5h4k3.com/docs"
                    />
                </View>
                <Version />
            </View>
        </ScrollView>
    );
};

export default MainScreen;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingHorizontal: 12,
        paddingBottom: 16,
        backgroundColor: bgColor,
    },

    title: {
        marginVertical: 16,
    },

    links: {
        marginBottom: 8,
        marginTop: 16,
    },
});

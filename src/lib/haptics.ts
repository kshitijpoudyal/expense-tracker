import * as Haptics from 'expo-haptics';

/** Phones without vibration, or with it turned off, reject or ignore these. Neither matters. */
const quietly = (run: () => Promise<void>) => {
  if (process.env.EXPO_OS === 'web') return;
  run().catch(() => {});
};

const android = process.env.EXPO_OS === 'android';

/** One step on a picker, chart or segmented control. */
export const tick = () => quietly(() => (android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick) : Haptics.selectionAsync()));

/** A switch turning on or off, or a sheet snapping back into place. */
export const bump = () => quietly(() => (android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)));

/** Something was saved. */
export const success = () => quietly(() => (android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)));

/** Something could not be saved. */
export const failure = () => quietly(() => (android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)));

import { useRef } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type View, type ViewProps } from 'react-native';

import { revealOffset } from '@/lib/reveal-offset';

/**
 * Ends its contents where the keyboard begins. Needed on Android as well: the app draws behind the system
 * bars there, so the window no longer shrinks for the keyboard. Browsers handle this themselves.
 */
export function KeyboardSpace(props: ViewProps) {
  return <KeyboardAvoidingView behavior="padding" {...props} />;
}

/** A scroll view that brings the field you are typing in into view when the keyboard takes part of its space. */
export function FormScroll(props: Omit<ScrollViewProps, 'onLayout' | 'onScroll'>) {
  const ref = useRef<ScrollView>(null);
  const contents = useRef<View>(null!);
  const scroll = useRef(0);

  const onLayout = (e: LayoutChangeEvent) => {
    if (process.env.EXPO_OS === 'web') return;
    const view = e.nativeEvent.layout.height;
    const inner = contents.current;
    const field = TextInput.State.currentlyFocusedInput();
    if (!inner || !field) return;
    // Measured now: the content may have changed size together with the view.
    inner.measure((_x, _y, _width, content) => {
      field.measureLayout(
        inner,
        (_left, top, _fieldWidth, height) => {
          const y = revealOffset({ top, height, scroll: scroll.current, view, content });
          if (y !== null) ref.current?.scrollTo({ y, animated: true });
        },
        // The focused field is on another screen.
        () => {},
      );
    });
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      {...props}
      ref={ref}
      innerViewRef={contents}
      scrollEventThrottle={16}
      onLayout={onLayout}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        scroll.current = e.nativeEvent.contentOffset.y;
      }}
    />
  );
}

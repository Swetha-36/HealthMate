
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
} from 'react-native';

import { isVisualDepthEnabled } from '../../constants/featureFlags';
import CustomInput from './CustomInput';
import { SPACING, RADIUS, useAppTheme, createThemedStyles } from '../../constants/theme';

export { CustomInput };

export default function InputField({
  label,
  required = false,
  value,
  onChangeText,
  placeholder,
  error,
  helperText,
  multiline = false,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  autoCorrect = true,
  secureTextEntry = false,
  editable = true,
  leftElement = null,
  rightElement = null,
  inputRef = null,
  returnKeyType,
  onSubmitEditing,
  autoComplete,
  textContentType,
  blurOnSubmit,
  style,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const depthEnabled = isVisualDepthEnabled();

  return (
    <View style={[styles.wrapper, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputContainer,
          depthEnabled && styles.inputRecessed,
          multiline && styles.multilineContainer,
          focused && styles.inputFocused,
          error && styles.inputError,
          !editable && styles.inputDisabled,
        ]}
      >
        {leftElement && (
          <View style={styles.leftWrap}>{leftElement}</View>
        )}

        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textMuted}
          selectionColor={COLORS.primary}
          cursorColor={COLORS.primary}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          secureTextEntry={secureTextEntry}
          editable={editable}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          autoComplete={autoComplete}
          textContentType={textContentType}
          blurOnSubmit={blurOnSubmit}
          textAlignVertical={multiline ? 'top' : 'center'}
          style={[
            styles.input,
            multiline && styles.multilineInput,
          ]}
        />

        {rightElement && (
          <View style={styles.rightWrap}>{rightElement}</View>
        )}
      </View>

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.lg,
  },
  label: {
    ...TYPOGRAPHY.label,
    marginBottom: 6,
  },
  required: {
    color: COLORS.danger,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.controlBorder,
    borderRadius: RADIUS.md,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
  },
  inputRecessed: {
    backgroundColor: COLORS.depthInputWell,
    borderTopWidth: 1.5,
  },
  inputFocused: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderFocus,
    borderWidth: 2,
  },
  multilineContainer: {
    minHeight: 92,
    alignItems: 'flex-start',
    paddingVertical: SPACING.sm,
  },
  inputError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.pinkLight,
  },
  inputDisabled: {
    backgroundColor: COLORS.disabledBg,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textPrimary,
    paddingVertical: 10,
  },
  multilineInput: {
    minHeight: 76,
    paddingTop: 4,
  },
  leftWrap: {
    marginRight: SPACING.sm,
  },
  rightWrap: {
    marginLeft: SPACING.sm,
  },
  errorText: {
    marginTop: 4,
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '500',
  },
  helperText: {
    marginTop: 4,
    fontSize: 12,
    color: COLORS.textMuted,
  },
}));

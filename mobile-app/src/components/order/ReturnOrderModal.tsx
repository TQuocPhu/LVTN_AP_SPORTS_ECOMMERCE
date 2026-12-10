import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Spacing, Typography } from '../../config/theme';
import { useTheme } from '../../context/ThemeContext';

interface ReturnOrderModalProps {
  visible: boolean;
  orderCode: string;
  reason: string;
  reasonError?: string | null;
  reasonPresets: string[];
  eligibilityNote?: string | null;
  submitting?: boolean;
  onChangeReason: (val: string) => void;
  onSelectPreset: (preset: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

/**
 * Pure UI Modal gửi yêu cầu Trả Hàng / Hoàn Tiền trong hạn 7 ngày trên Mobile App.
 * Hỗ trợ Dark/Light mode thông qua ThemeContext, không chứa state hay logic nghiệp vụ.
 */
export const ReturnOrderModal: React.FC<ReturnOrderModalProps> = ({
  visible,
  orderCode,
  reason,
  reasonError,
  reasonPresets,
  eligibilityNote,
  submitting = false,
  onChangeReason,
  onSelectPreset,
  onSubmit,
  onClose,
}) => {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerTitleWrap}>
              <Ionicons name="return-down-back" size={20} color="#d97706" />
              <Text style={[styles.headerTitle, { color: colors.text }]}>
                Yêu Cầu Trả Hàng
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} disabled={submitting} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={[styles.descText, { color: colors.textSecondary }]}>
              Gửi yêu cầu trả hàng / hoàn tiền cho đơn{' '}
              <Text style={{ fontWeight: '800', color: colors.text }}>#{orderCode}</Text>. Kho sẽ
              kiểm tra tình trạng sản phẩm khi nhận lại trước khi hoàn tiền.
            </Text>

            {eligibilityNote ? (
              <View style={[styles.windowBanner, { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]}>
                <Ionicons name="time-outline" size={16} color="#b45309" />
                <Text style={styles.windowText}>{eligibilityNote}</Text>
              </View>
            ) : null}

            {reasonPresets.length > 0 && (
              <View style={styles.presetSection}>
                <Text style={[styles.label, { color: colors.textMuted }]}>
                  Chọn nhanh lý do phổ biến:
                </Text>
                <View style={styles.presetWrap}>
                  {reasonPresets.map((preset) => {
                    const selected = reason === preset;
                    return (
                      <TouchableOpacity
                        key={preset}
                        onPress={() => onSelectPreset(preset)}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: selected ? '#d97706' : colors.surface2,
                            borderColor: selected ? '#d97706' : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            { color: selected ? '#ffffff' : colors.textSecondary },
                          ]}
                        >
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={styles.inputSection}>
              <Text style={[styles.label, { color: colors.text }]}>
                Lý do trả hàng <Text style={{ color: '#e11d48' }}>*</Text> (tối thiểu 5 ký tự)
              </Text>
              <TextInput
                value={reason}
                onChangeText={onChangeReason}
                placeholder="Nhập chi tiết tình trạng sản phẩm hoặc lý do đổi trả..."
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={500}
                numberOfLines={4}
                textAlignVertical="top"
                style={[
                  styles.textArea,
                  {
                    backgroundColor: colors.surface2,
                    borderColor: reasonError ? '#e11d48' : colors.border,
                    color: colors.text,
                  },
                ]}
              />
              {reasonError ? <Text style={styles.errorText}>{reasonError}</Text> : null}
            </View>
          </ScrollView>

          {/* Footer Buttons */}
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <TouchableOpacity
              onPress={onClose}
              disabled={submitting}
              style={[
                styles.cancelBtn,
                { backgroundColor: colors.surface2, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Bỏ qua</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onSubmit}
              disabled={submitting}
              style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.submitBtnText}>Gửi Yêu Cầu</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    borderBottomWidth: 1,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.black,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: Spacing.md,
    gap: Spacing.sm + 2,
  },
  descText: {
    fontSize: Typography.sizes.xs,
    lineHeight: 18,
  },
  windowBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  windowText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#92400e',
  },
  presetSection: {
    gap: 6,
  },
  label: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  inputSection: {
    gap: 6,
  },
  textArea: {
    minHeight: 90,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    fontSize: Typography.sizes.xs,
  },
  errorText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#e11d48',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
  },
  submitBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    backgroundColor: '#d97706',
    minWidth: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.black,
  },
});

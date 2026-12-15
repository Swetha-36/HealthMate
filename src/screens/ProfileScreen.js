import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Droplet,
  Edit3,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  Ruler,
  ShieldAlert,
  UserCheck,
  Weight,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { formatDisplayDate } from '../utils/dateUtils';
import ScreenHeader from '../components/common/ScreenHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Avatar from '../components/profile/Avatar';

function InfoRow({ icon, label, value }) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>{icon}</View>
      <View style={styles.infoContent}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value || 'Not provided'}</Text>
      </View>
    </View>
  );
}

export default function ProfileScreen({ navigation }) {
  const { profile } = useAppData();

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader
        title="Patient Profile"
        subtitle="Personal & medical identity"
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate('EditProfile')}
            style={styles.editIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Edit Profile"
          >
            <Edit3 size={18} color={COLORS.primary} />
            <Text style={styles.editIconText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity Summary */}
        <Card style={styles.heroCard}>
          <View style={styles.heroRow}>
            <Avatar uri={profile?.photoUri} name={profile?.fullName} size={76} />
            <View style={styles.heroMeta}>
              <Text style={TYPOGRAPHY.h2}>{profile?.fullName || 'Patient'}</Text>
              <Text style={styles.heroSub}>
                {profile?.age !== null && profile?.age !== undefined
                  ? `${profile.age} years`
                  : 'Age N/A'}{' '}
                • {profile?.gender || 'Gender N/A'}
              </Text>
              <View style={styles.bloodBadge}>
                <Droplet size={13} color={COLORS.danger} />
                <Text style={styles.bloodText}>
                  Blood Group: {profile?.bloodGroup || 'N/A'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.quickActionRow}>
            <Button
              title="Emergency Card"
              variant="secondary"
              size="sm"
              icon={<ShieldAlert size={16} color={COLORS.textInverse} />}
              onPress={() => navigation.navigate('EmergencyCard')}
              style={styles.halfBtn}
            />
            <Button
              title="Notifications"
              variant="outline"
              size="sm"
              icon={<Bell size={16} color={COLORS.primary} />}
              onPress={() => navigation.navigate('Notifications')}
              style={styles.halfBtn}
            />
          </View>
        </Card>

        {/* Body Measurements */}
        <Text style={styles.sectionTitle}>Physical & Demographics</Text>
        <Card style={styles.card}>
          <View style={styles.vitalsRow}>
            <View style={styles.vitalBox}>
              <Ruler size={18} color={COLORS.primary} />
              <Text style={styles.vitalValue}>
                {profile?.height ? `${profile.height} cm` : '—'}
              </Text>
              <Text style={styles.vitalLabel}>Height</Text>
            </View>
            <View style={styles.vitalDivider} />
            <View style={styles.vitalBox}>
              <Weight size={18} color={COLORS.secondaryDark} />
              <Text style={styles.vitalValue}>
                {profile?.weight ? `${profile.weight} kg` : '—'}
              </Text>
              <Text style={styles.vitalLabel}>Weight</Text>
            </View>
            <View style={styles.vitalDivider} />
            <View style={styles.vitalBox}>
              <Calendar size={18} color={COLORS.primary} />
              <Text style={styles.vitalValue}>
                {profile?.age !== null && profile?.age !== undefined
                  ? `${profile.age} yrs`
                  : '—'}
              </Text>
              <Text style={styles.vitalLabel}>Age</Text>
            </View>
          </View>

          <View style={styles.rowDivider} />
          <InfoRow
            icon={<Calendar size={17} color={COLORS.primary} />}
            label="Date of Birth"
            value={formatDisplayDate(profile?.dateOfBirth)}
          />
          <InfoRow
            icon={<Phone size={17} color={COLORS.primary} />}
            label="Phone Number"
            value={profile?.phone}
          />
          <InfoRow
            icon={<Mail size={17} color={COLORS.primary} />}
            label="Email Address"
            value={profile?.email}
          />
          <InfoRow
            icon={<MapPin size={17} color={COLORS.primary} />}
            label="Residential Address"
            value={profile?.address}
          />
        </Card>

        {/* Clinical Information */}
        <Text style={styles.sectionTitle}>Medical Background</Text>
        <Card style={styles.card}>
          <InfoRow
            icon={<AlertTriangle size={17} color={COLORS.warning} />}
            label="Known Allergies"
            value={profile?.allergies || 'No known allergies'}
          />
          <InfoRow
            icon={<HeartPulse size={17} color={COLORS.primary} />}
            label="Existing Medical Conditions"
            value={profile?.conditions || 'None recorded'}
          />
        </Card>

        {/* Emergency Contact */}
        <Text style={styles.sectionTitle}>Emergency Contact</Text>
        <Card style={styles.card}>
          <InfoRow
            icon={<UserCheck size={17} color={COLORS.danger} />}
            label="Emergency Contact Person"
            value={
              profile?.emergencyContactName
                ? `${profile.emergencyContactName}${
                    profile.emergencyContactRelation
                      ? ` (${profile.emergencyContactRelation})`
                      : ''
                  }`
                : null
            }
          />
          <InfoRow
            icon={<Phone size={17} color={COLORS.danger} />}
            label="Emergency Contact Phone"
            value={profile?.emergencyContactPhone}
          />
        </Card>

        <Button
          title="Edit Patient Profile"
          onPress={() => navigation.navigate('EditProfile')}
          style={styles.bottomEditBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  editIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    gap: 5,
  },
  editIconText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  heroCard: {
    marginBottom: SPACING.xl,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroMeta: {
    flex: 1,
    marginLeft: SPACING.lg,
  },
  heroSub: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  bloodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginTop: 8,
    gap: 5,
  },
  bloodText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  halfBtn: {
    flex: 1,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: SPACING.sm,
    marginLeft: 2,
  },
  card: {
    marginBottom: SPACING.xl,
  },
  vitalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
  vitalBox: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  vitalValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  vitalLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  vitalDivider: {
    width: 1,
    height: 40,
    backgroundColor: COLORS.borderLight,
  },
  rowDivider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.md,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  infoIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  bottomEditBtn: {
    marginTop: SPACING.xs,
  },
});

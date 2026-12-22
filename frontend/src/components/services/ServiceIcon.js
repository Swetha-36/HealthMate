import React from 'react';
import { Image } from 'react-native';
import {
  Activity,
  Ambulance,
  Bandage,
  Bed,
  Building2,
  Calendar,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  HeartHandshake,
  Home,
  HousePlus,
  Lock,
  MapPin,
  Microscope,
  Package,
  PhoneCall,
  Pill,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShoppingBag,
  Stethoscope,
  TestTube,
  Truck,
  Upload,
  UserCheck,
  Users,
  Video,
} from 'lucide-react-native';
import { STATIC_PORTRAIT } from '../medmini/MedminiSprite';

const ICON_MAP = {
  Activity,
  Ambulance,
  Bandage,
  Bed,
  Building2,
  Calendar,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  HeartHandshake,
  Home,
  HousePlus,
  Lock,
  MapPin,
  Microscope,
  Package,
  PhoneCall,
  Pill,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  ShoppingBag,
  Stethoscope,
  TestTube,
  Truck,
  Upload,
  UserCheck,
  Users,
  Video,
};

/**
 * Renders an existing Lucide icon or the real Medmini static portrait
 * for centralized service config items.
 */
export default function ServiceIcon({ name, size = 22, color, strokeWidth = 2 }) {
  if (name === 'MedminiAvatar') {
    const avatarSize = Math.round(size * 1.45);
    return (
      <Image
        source={STATIC_PORTRAIT}
        style={{ width: avatarSize, height: avatarSize }}
        resizeMode="contain"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      />
    );
  }

  const IconComponent = ICON_MAP[name] || Stethoscope;
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} />;
}
